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
const runtimeErrors = new Map()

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
      if (message.method === 'Runtime.exceptionThrown') {
        const detail = message.params.exceptionDetails
        runtimeErrors.get(message.sessionId)?.push(detail.exception?.description ?? detail.text)
      }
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

async function openPage(t, path, browserContextId) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
  t.after(() => send('Target.closeTarget', { targetId }))
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const command = (method, params) => send(method, params, sessionId)
  const errors = []
  runtimeErrors.set(sessionId, errors)
  await command('Runtime.enable')
  t.after(() => {
    runtimeErrors.delete(sessionId)
    assert.deepEqual(errors, [], 'Uncaught browser exceptions')
  })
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
      try {
        if (await evaluate(expression)) return
      } catch (error) {
        if (!/context was destroyed|cannot find (?:default )?execution context/i.test(error.message)) throw error
      }
      await delay(50)
    } while (Date.now() < deadline)
    assert.fail(`Browser condition did not become true: ${expression}`)
  }
  const navigate = async (url, ready) => {
    const result = await command('Page.navigate', { url: origin + url })
    assert.equal(result.errorText, undefined)
    await waitFor(ready)
  }
  const ready = path.startsWith('/lens.html') ? '#save-obs-btn'
    : path === '/#twinlab' ? '#twin-task-heading' : '#hero-heading'
  await navigate(path, `!!document.querySelector(${JSON.stringify(ready)})`)
  return {
    evaluate, waitFor, navigate,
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
const setLensLength = (page, value) => page.evaluate(`(() => {
  const input = document.querySelector('#length-cm-input')
  input.value = ${JSON.stringify(String(value))}
  input.dispatchEvent(new Event('input', { bubbles: true }))
})()`)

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
  await setLensLength(page, 100)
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

async function twinForm(page, action, fields) {
  await page.evaluate(`(() => {
    const form = document.querySelector('form[data-action="${action}"]')
    for (const [name, value] of Object.entries(${JSON.stringify(fields)})) form.elements.namedItem(name).value = value
    form.requestSubmit()
  })()`)
}

const twinReady = '!!document.querySelector("#twin-task-heading")'
const twinAction = (page, action) => page.click(`.twin-task [data-action="${action}"]`)
const waitTwin = (page, selector) => page.waitFor(`!!document.querySelector(${JSON.stringify(selector)})`)

test('TwinLab migrates legacy data and atomically preserves concurrent investigations', async t => {
  const home = await openPage(t, '/')
  const createdAtMs = Date.now() - 1000
  const legacy = {
    version: 1,
    current: {
      id: 'pre-recovery-run', createdAtMs,
      actions: [
        { type: 'advance', atMs: createdAtMs },
        {
          type: 'record-prediction', id: 'pre-recovery-prediction', atMs: createdAtMs + 1,
          configuration: { length: { value: 60, unit: 'cm' } }, prediction: { periodSeconds: 1.7 },
        },
      ],
    },
    earlier: [],
  }
  await home.evaluate(`localStorage.setItem('kanya-lab-twinlab-v1', ${JSON.stringify(JSON.stringify(legacy))})`)
  const main = await openPage(t, '/#twinlab')
  assert.match(await main.text('#twin-journal'), /60 cm.*1\.7/)
  assert.match(await main.text('.twin-studio-foot'), /1\.554/)
  await twinAction(main, 'measure')
  await waitTwin(main, 'form[data-action="trial"]')
  const stale = await openPage(t, '/#twinlab')

  // An aborted write must keep the form and leave the database at the prior revision.
  await main.evaluate(`(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put
      const request = put.apply(this, args)
      this.transaction.abort()
      return request
    }
  })()`)
  await twinForm(main, 'trial', { elapsed: '16', count: '10' })
  await main.waitFor('document.querySelector("#twin-error").textContent.includes("could not save")')
  assert.equal(await main.evaluate('document.querySelector("input[name=elapsed]").value'), '16')
  await main.evaluate('document.querySelector("form[data-action=trial]").requestSubmit()')
  await waitTwin(main, '.twin-results')
  assert.match(await main.text('#twin-journal'), /16 s \/ 10/)

  // A second tab with the old revision keeps its unsaved form and cannot overwrite the trial.
  await twinForm(stale, 'trial', { elapsed: '19', count: '10' })
  await stale.waitFor('document.querySelector("#twin-error").textContent.includes("another tab")')
  assert.equal(await stale.evaluate('document.querySelector("input[name=elapsed]").value'), '19')
  await twinAction(main, 'repeat-trials')
  await waitTwin(main, 'form[data-action="trial"]')
  await twinForm(main, 'trial', { elapsed: '16.2', count: '10' })
  await waitTwin(main, '.twin-results')
  assert.match(await main.text('.twin-results'), /1\.61/)
  await twinAction(main, 'reflect')
  await waitTwin(main, 'form[data-action="reflection"]')
  await twinForm(main, 'reflection', { reflection: 'I timed ten complete cycles.' })
  await waitTwin(main, 'form[data-action="revision"]')
  await twinForm(main, 'revision', { prediction: '1.61' })
  await waitTwin(main, '[data-action="new"]')
  await main.click('[data-evidence]')
  assert.match(await main.evaluate('document.activeElement.id'), /^evidence-/)
  assert.equal(await main.evaluate('document.querySelectorAll("[data-evidence]").length'), 4)
  const other = await openPage(t, '/#twinlab')
  await waitTwin(other, '[data-action="new"]')

  await Promise.all([twinAction(main, 'new'), twinAction(other, 'new')])
  await Promise.all([waitTwin(main, 'form[data-action="prediction"]'), waitTwin(other, 'form[data-action="prediction"]')])
  await Promise.all([twinForm(main, 'prediction', { prediction: '3.111' }), twinForm(other, 'prediction', { prediction: '4.222' })])
  await Promise.all([waitTwin(main, '[data-action="measure"]'), waitTwin(other, '[data-action="measure"]')])

  for (const [page, value] of [[main, '3.111'], [other, '4.222']]) {
    await page.navigate('/?journal-check=1#twinlab', 'location.search === "?journal-check=1" && ' + twinReady)
    assert.match(await page.text('#twin-journal'), new RegExp(value.replace('.', '\\.')))
    const entries = await page.evaluate('document.querySelector(".twin-records").textContent')
    for (const expected of ['3.111', '4.222', '16 s / 10', '16.2 s / 10', 'I timed ten complete cycles.']) {
      assert.ok(entries.includes(expected), entries)
    }
    assert.ok(!entries.includes('19 s / 10'))
  }
  assert.equal(await main.evaluate('localStorage.getItem("kanya-lab-twinlab-v1")'), JSON.stringify(legacy))
})

test('Lens discovery connects four times the length to twice the theoretical period', async t => {
  const page = await openPage(t, '/lens.html?mode=sim')
  await setLensLength(page, 25)
  const shortPeriod = await page.text('#compare-theory-val')
  await page.click('[data-cm="100"]')
  const longPeriod = await page.text('#compare-theory-val')
  assert.deepEqual([shortPeriod, longPeriod], ['1.003 s', '2.006 s'])
  assert.equal(parseFloat(longPeriod) / parseFloat(shortPeriod), 2)
  await addManualMeasurement(page)
  await page.click('#complete-discovery-btn')
  assert.match(await page.text('#discovery-dialog-body'), /quadrupling L from 25 cm to 100 cm doubles the theoretical period in the small-angle model/)
})

test('Lens Privacy Mode hides the preview while the camera and hand model run', async t => {
  const page = await openPage(t, '/lens.html?privacy=1')
  await page.waitFor(`document.querySelector('#camera-video').currentTime > 0.1 &&
    document.querySelector('#hud-gesture-label').textContent === 'Show Hand'`)
  const preview = () => page.evaluate(`(() => {
    const video = document.querySelector('#camera-video')
    const viewport = document.querySelector('#lens-viewport')
    const cover = getComputedStyle(viewport, '::before')
    return {
      opacity: getComputedStyle(video).opacity,
      covered: cover.backgroundColor === 'rgb(7, 22, 18)' && cover.zIndex === '1',
      live: video.srcObject.getVideoTracks()[0].readyState,
      time: video.currentTime,
    }
  })()`)
  const privatePreview = await preview()
  assert.equal(privatePreview.opacity, '0')
  assert.equal(privatePreview.covered, true)
  assert.equal(privatePreview.live, 'live')
  assert.equal(await page.evaluate('document.querySelector("#gesture-toggle-btn").disabled'), true)
  await page.waitFor(`document.querySelector('#camera-video').currentTime > ${privatePreview.time + 0.1}`)
  await page.click('#privacy-toggle-btn')
  assert.equal((await preview()).opacity, '1')
  assert.equal(await page.evaluate('new URL(location.href).searchParams.get("privacy")'), null)
  await page.click('#privacy-toggle-btn')
  assert.equal((await preview()).opacity, '0')
  assert.equal(await page.evaluate('new URL(location.href).searchParams.get("privacy")'), '1')
  await page.click('#ar-release-btn')
  await page.waitFor('parseFloat(document.querySelector("#ar-elapsed-val").textContent) > 0.3')
  await page.waitFor('!document.querySelector("#save-obs-btn").disabled')
  await page.click('[data-cm="100"]')
  assert.equal(await page.text('#ar-swings-val'), '0')
  assert.equal(await page.evaluate('document.querySelector("#save-obs-btn").disabled'), true)
})

test('A fresh offline visit opens Lens from Home and honors Virtual Bench and Privacy options', async t => {
  const { browserContextId } = await send('Target.createBrowserContext')
  const page = await openPage(t, '/', browserContextId)
  t.after(() => send('Target.disposeBrowserContext', { browserContextId }))
  await page.waitFor('!!navigator.serviceWorker.controller')
  await server.close()
  server = undefined
  await assert.rejects(fetch(origin))

  await page.click('.hero-actions .lens-launch')
  await page.waitFor('location.pathname === "/lens.html" && !!document.querySelector("#lens-viewport")')
  assert.equal(await page.evaluate('!!document.querySelector("#hero-heading")'), false)
  await page.navigate('/lens.html?mode=sim&privacy=1', 'document.querySelector("#source-btn-label")?.textContent === "Virtual Bench"')
  assert.equal(await page.evaluate('document.querySelector("#privacy-toggle-btn").getAttribute("aria-pressed")'), 'true')
  assert.equal(await page.text('#compare-theory-val'), '1.419 s')
  await addManualMeasurement(page)
  await page.click('#save-obs-btn')
  assert.equal((await lensTrials(page))[0].sourceMode, 'simulation')
  await page.click('#exit-lens-btn')
  await page.waitFor('!!document.querySelector("#hero-heading")')
  assert.equal(await page.evaluate('!!document.querySelector(".hero-pendulum")'), true)
  await page.click('[data-nav="profile"]')
  await page.waitFor('document.querySelector(".student-card h2")?.textContent === "Asha"')
  await page.click('[data-nav="pods"]')
  await page.waitFor('!!document.querySelector("#pod-example .pod-bubble-mentor p")')
  const mentorText = await page.text('#pod-example .pod-bubble-mentor p')
  await page.evaluate(`(() => {
    const language = document.querySelector('#pod-language')
    language.value = 'hi'
    language.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  assert.notEqual(await page.text('#pod-example .pod-bubble-mentor p'), mentorText)
  assert.equal(await page.evaluate('!!document.querySelector("#pod-example audio")'), false)
  await page.evaluate(`(() => {
    document.querySelector('#pod-question').value = 'Prototype test question'
    document.querySelector('#pod-form').requestSubmit()
  })()`)
  await page.waitFor('document.querySelector("#pod-messages").textContent.includes("Prototype test question")')

  await page.click('[data-nav="twinlab"]')
  await page.waitFor(twinReady)
  await twinForm(page, 'prediction', { prediction: '1.8' })
  await waitTwin(page, '[data-action="measure"]')
  await page.navigate('/?offline-check=1#twinlab', 'location.search === "?offline-check=1" && ' + twinReady)
  assert.match(await page.text('#twin-journal'), /1\.8/)
})
