import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

const workerPath = fileURLToPath(new URL('./local/whisper_worker.py', import.meta.url))
const maxBytes = 2 * 1024 * 1024

function localSpeech(python, model) {
  let worker
  let state = 'unavailable'
  let nextId = 0
  let request

  function stopWorker() {
    state = 'unavailable'
    worker?.kill()
    worker = undefined
    finishRequest({ error: 'Local Whisper is unavailable. Try again or type your question.', status: 503 })
  }

  function finishRequest(result) {
    if (!request) return
    clearTimeout(request.timeout)
    const resolve = request.resolve
    request = undefined
    resolve(result)
  }

  function startWorker() {
    if (!python || !model || !existsSync(python) || !existsSync(model)) return
    state = 'starting'
    const process = spawn(python, ['-u', workerPath, model], {
      env: { ...globalThis.process.env, HF_HUB_OFFLINE: '1', PYTHONDONTWRITEBYTECODE: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    worker = process
    const startup = setTimeout(() => { if (worker === process && state === 'starting') stopWorker() }, 25_000)
    startup.unref()
    createInterface({ input: process.stdout }).on('line', line => {
      if (process !== worker) return
      try {
        const message = JSON.parse(line)
        if (message.ready) {
          clearTimeout(startup)
          state = 'ready'
        } else if (message.id === request?.id) finishRequest(message)
      } catch {
        stopWorker()
      }
    })
    process.stderr.resume()
    const exited = () => {
      clearTimeout(startup)
      if (process === worker) stopWorker()
    }
    process.on('error', exited)
    process.on('exit', exited)
    process.stdin.on('error', exited)
  }

  const send = (res, status, body) => {
    if (res.destroyed) return
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }

  function configure(server) {
    startWorker()
    server.httpServer?.once('close', stopWorker)
    server.middlewares.use('/__stembridge/voice', async (req, res, next) => {
      const url = new URL(req.url, 'http://localhost')
      if (req.method === 'GET' && url.pathname === '/status') return send(res, 200, { state })
      if (req.method !== 'POST' || url.pathname !== '/transcribe') return next()
      if (req.headers.origin && ![`http://${req.headers.host}`, `https://${req.headers.host}`].includes(req.headers.origin)) {
        return send(res, 403, { error: 'Open KANYA_LAB directly to use local voice.' })
      }
      const language = url.searchParams.get('lang')
      if (!['en', 'kn', 'hi'].includes(language)) return send(res, 400, { error: 'Select a supported language.' })
      if (state !== 'ready') return send(res, 503, { error: 'Local Whisper is still loading or unavailable.' })
      if (request) return send(res, 429, { error: 'Another recording is being processed. Try again shortly.' })

      let size = 0
      const chunks = []
      try {
        for await (const chunk of req) {
          size += chunk.length
          if (size <= maxBytes) chunks.push(chunk)
        }
      } catch {
        return send(res, 400, { error: 'The recording was interrupted.' })
      }
      if (size > maxBytes) return send(res, 413, { error: 'The recording is too large.' })
      if (!size) return send(res, 422, { error: 'No audio was captured.' })
      if (request || !worker) return send(res, 429, { error: 'Local Whisper is busy. Try again shortly.' })
      const result = await new Promise(resolve => {
        const id = ++nextId
        const timeout = setTimeout(stopWorker, 30_000)
        request = { id, resolve, timeout }
        const audio = Buffer.concat(chunks).toString('base64')
        chunks.length = 0
        worker.stdin.write(JSON.stringify({ id, language, audio }) + '\n')
      })
      send(res, result.status ?? 200, result.error ? { error: result.error } : { text: result.text })
    })
  }

  return { name: 'stembridge-local-speech', configureServer: configure, configurePreviewServer: configure }
}

const rootDir = dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'STEMBRIDGE_WHISPER_')
  return {
    plugins: [localSpeech(env.STEMBRIDGE_WHISPER_PYTHON, env.STEMBRIDGE_WHISPER_MODEL)],
    build: {
      rollupOptions: {
        input: {
          main: resolve(rootDir, 'index.html'),
          lens: resolve(rootDir, 'lens.html'),
        },
      },
    },
  }
})
