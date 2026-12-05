import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { build, preview } from 'vite'

let workspace, server, browser, origin
let commandId = 0
const pending = new Map()

before(async () => {
  workspace = await mkdtemp(join(tmpdir(), 'kanya-browser-'))
  const outDir = join(workspace, 'dist')
  await build({ logLevel: 'error', build: { outDir } })
  server = await preview({ configFile: false, build: { outDir }, preview: { host: '127.0.0.1', port: 0 } })
  origin = `http://127.0.0.1:${server.httpServer.address().port}`
  const chrome = process.env.CHROME_BIN ?? (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome')
  browser = spawn(chrome, [
    '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--disable-background-networking',
    '--disable-renderer-backgrounding', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    `--user-data-dir=${join(workspace, 'profile')}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  await once(browser, 'spawn')
  let buffer = Buffer.alloc(0)
  browser.stdio[4].on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk])
    let end
    while ((end = buffer.indexOf(0)) !== -1) {
      const message = JSON.parse(buffer.subarray(0, end).toString())
      buffer = buffer.subarray(end + 1)
      pending.get(message.id)?.(message)
    }
  })
})

after(async () => {
  if (browser?.pid && browser.exitCode === null && browser.signalCode === null) {
    const stopped = once(browser, 'exit')
    browser.kill()
    await stopped
  }
  await server?.close()
  if (workspace) await rm(workspace, { recursive: true, force: true })
})

function send(method, params = {}, sessionId) {
  const id = ++commandId
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`Chrome timed out on ${method}`))
    }, 8000)
    pending.set(id, message => {
      clearTimeout(timeout)
      pending.delete(id)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result)
    })
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
}

async function openPage(t, path) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  t.after(() => send('Target.closeTarget', { targetId }))
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const command = (method, params) => send(method, params, sessionId)
  const evaluate = async expression => {
    const { result, exceptionDetails } = await command('Runtime.evaluate', {
      expression, awaitPromise: true, returnByValue: true,
    })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  const waitFor = async expression => {
    const deadline = Date.now() + 12000
    do {
      if (await evaluate(expression)) return
      await delay(50)
    } while (Date.now() < deadline)
    assert.fail(`Browser condition did not become true: ${expression}`)
  }
  const navigate = async (url, ready) => {
    const result = await command('Page.navigate', { url: origin + url })
    assert.equal(result.errorText, undefined)
    await waitFor(ready)
  }
  await navigate(path, path.startsWith('/lens.html') ? '!!document.querySelector("#save-obs-btn")' : '!!document.querySelector("#hero-heading")')
  return {
    command, evaluate, waitFor, navigate,
    click: selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`),
    text: selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent.trim()`),
  }
}

const addManualMeasurement = async page => {
  await page.click('#timer-toggle-btn')
  await delay(80)
  await page.click('#swing-plus-btn')
  await page.click('#timer-toggle-btn')
  await page.waitFor('!document.querySelector("#save-obs-btn").disabled')
}

const lensTrials = page => page.evaluate('JSON.parse(localStorage.getItem("kanya-lens-observations-v1") ?? "[]")')

test('Lens manual trials are reset on length and source changes', async t => {
  const page = await openPage(t, '/lens.html?mode=sim')
  await page.evaluate('localStorage.clear()')
  await addManualMeasurement(page)
  await page.click('[data-cm="50"]')
  assert.equal(await page.text('#swing-count-value'), '1')
  await page.click('#save-obs-btn')
  await page.click('[data-cm="100"]')
  assert.equal(await page.text('#compare-observed-val'), '—')
  assert.equal(await page.text('#timer-readout'), '00.00 s')
  await page.click('#save-obs-btn')
  await page.click('#complete-discovery-btn')
  assert.equal((await lensTrials(page)).length, 1)
  assert.equal(await page.evaluate('document.querySelector("#complete-discovery-btn").disabled'), true)

  await addManualMeasurement(page)
  await page.click('#mode-physical-btn')
  await page.waitFor('document.querySelector("#source-btn-label").textContent === "Live Cam"')
  assert.equal(await page.text('#swing-count-value'), '0')
  assert.equal(await page.evaluate('document.querySelector("#save-obs-btn").disabled'), true)
  await addManualMeasurement(page)
  await page.click('#save-obs-btn')
  await page.click('#mode-bench-btn')
  assert.equal(await page.text('#swing-count-value'), '0')
  assert.deepEqual((await lensTrials(page)).map(trial => [trial.lengthCm, trial.sourceMode, trial.timingMethod]), [
    [100, 'camera', 'manual'], [50, 'simulation', 'manual'],
  ])
})

test('Lens auto-tracking measures a fresh period after a typed length change', async t => {
  const page = await openPage(t, '/lens.html?mode=sim')
  await page.evaluate('localStorage.clear()')
  await page.waitFor('document.querySelector("#sim-canvas").width > 300')
  await page.click('#tab-auto-btn')
  await page.waitFor('!document.querySelector("#save-obs-btn").disabled')
  await page.click('#save-obs-btn')
  await page.evaluate(`(() => {
    const input = document.querySelector('#length-cm-input')
    input.value = '100'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  assert.equal(await page.text('#auto-cycles-val'), '0')
  assert.equal(await page.text('#auto-period-val'), '—')
  await page.click('#save-obs-btn')
  assert.equal((await lensTrials(page)).length, 1)
  await page.waitFor('!document.querySelector("#save-obs-btn").disabled')
  await page.click('#save-obs-btn')
  const [newTrial, oldTrial] = await lensTrials(page)
  assert.deepEqual([newTrial.lengthCm, newTrial.sourceMode, newTrial.timingMethod], [100, 'simulation', 'auto-track'])
  assert.ok(Math.abs(newTrial.observedPeriodSec - 2.006) < 0.15, JSON.stringify(newTrial))
  assert.ok(Math.abs(oldTrial.observedPeriodSec - 1.419) < 0.15, JSON.stringify(oldTrial))
  await page.click('#mode-physical-btn')
  await page.waitFor('document.querySelector("#source-btn-label").textContent === "Live Cam"')
  assert.equal(await page.text('#auto-period-val'), '—')
  assert.equal(await page.evaluate('document.querySelector("#save-obs-btn").disabled'), true)
  assert.equal((await lensTrials(page)).length, 2)
})
