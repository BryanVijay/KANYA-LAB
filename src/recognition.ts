// The MediaRecorder path follows PrintBolo's bounded recording and track cleanup.
import type { Language } from './data'
import { speechLocales } from './speech-output'

export type RecognitionMode = 'checking' | 'local' | 'browser' | 'none'
export type InputState = 'permission' | 'recording' | 'processing'

type BrowserSpeech = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onstart: (() => void) | null
  onend: (() => void) | null
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  start(): void
  stop(): void
  abort(): void
}

const host = window as Window & {
  SpeechRecognition?: new () => BrowserSpeech
  webkitSpeechRecognition?: new () => BrowserSpeech
}
const browserSpeech = host.SpeechRecognition ?? host.webkitSpeechRecognition
export const hasBrowserRecognition = Boolean(browserSpeech)
const endpoint = `${import.meta.env.BASE_URL}__stembridge/voice`
const limitMs = 16_000
const maxBytes = 2 * 1024 * 1024

export async function detectRecognition(signal: AbortSignal): Promise<RecognitionMode> {
  if (typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined') {
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const response = await fetch(`${endpoint}/status`, { cache: 'no-store', signal })
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) break
        const { state } = await response.json()
        if (state === 'ready') return 'local'
        if (state !== 'starting') break
        await new Promise(resolve => window.setTimeout(resolve, 450))
        if (signal.aborted) return 'none'
      }
    } catch { /* Static hosts have no local speech endpoint. */ }
  }
  return browserSpeech ? 'browser' : 'none'
}

type Attempt = {
  controller: AbortController
  timer?: number
  stream?: MediaStream
  recorder?: MediaRecorder
  browser?: BrowserSpeech
  finishing: boolean
}

function micError(error: unknown): string {
  if (error instanceof DOMException && ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error.name)) {
    return 'Microphone access was denied. Allow it in browser settings or type your question.'
  }
  if (error instanceof DOMException && error.name === 'NotFoundError') return 'No microphone was found. You can type your question.'
  return 'The microphone could not start. Check your audio input or type your question.'
}

export function createRecognition(
  change: (state: InputState, message: string) => void,
  result: (text: string, lang: Language) => void,
  error: (message: string) => void,
) {
  let active: Attempt | undefined

  function cancel() {
    const attempt = active
    if (!attempt) return
    active = undefined
    window.clearTimeout(attempt.timer)
    attempt.controller.abort()
    attempt.stream?.getTracks().forEach(track => track.stop())
    if (attempt.recorder && attempt.recorder.state !== 'inactive') attempt.recorder.stop()
    try { attempt.browser?.abort() } catch { /* Recognition may already have ended. */ }
  }

  function stop() {
    const attempt = active
    if (!attempt || attempt.finishing) return
    attempt.finishing = true
    change('processing', 'Transcribing your question…')
    window.clearTimeout(attempt.timer)
    attempt.timer = window.setTimeout(() => fail(attempt, 'Transcription timed out. Try again or type your question.'), 34_000)
    if (attempt.recorder?.state === 'recording') attempt.recorder.stop()
    else if (attempt.browser) {
      try { attempt.browser.stop() } catch { fail(attempt, 'Speech recognition ended. Please try again.') }
    }
  }

  function fail(attempt: Attempt, message: string) {
    if (attempt !== active) return
    cancel()
    error(message)
  }

  function deliver(attempt: Attempt, text: string, lang: Language) {
    if (attempt !== active) return
    if (!text.trim()) return fail(attempt, 'No speech was recognized. Try again or type your question.')
    cancel()
    result(text.trim(), lang)
  }

  async function local(attempt: Attempt, lang: Language) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    if (attempt !== active) {
      stream.getTracks().forEach(track => track.stop())
      return
    }
    attempt.stream = stream
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type))
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    attempt.recorder = recorder
    const chunks: Blob[] = []
    let size = 0
    recorder.ondataavailable = event => {
      if (attempt !== active || !event.data.size) return
      size += event.data.size
      if (size > maxBytes) fail(attempt, 'That recording was too large. Try a shorter question.')
      else chunks.push(event.data)
    }
    recorder.onerror = () => fail(attempt, 'Recording stopped unexpectedly. Please try again.')
    recorder.onstop = async () => {
      stream.getTracks().forEach(track => track.stop())
      if (attempt !== active) return
      if (!size) return fail(attempt, 'No audio was captured. Please try again.')
      try {
        const response = await fetch(`${endpoint}/transcribe?lang=${lang}`, {
          method: 'POST',
          body: new Blob(chunks, { type: recorder.mimeType }),
          signal: attempt.controller.signal,
        })
        const outcome = await response.json()
        if (!response.ok) return fail(attempt, outcome.error ?? 'Local transcription is unavailable.')
        deliver(attempt, outcome.text, lang)
      } catch {
        fail(attempt, 'Local transcription is unavailable. You can still type your question.')
      }
    }
    recorder.start(250)
    change('recording', 'Recording… Speak now, then tap Finish.')
    attempt.timer = window.setTimeout(stop, limitMs)
  }

  function browser(attempt: Attempt, lang: Language) {
    if (!browserSpeech) return fail(attempt, 'This browser has no speech recognition. Type your question instead.')
    const recognition = new browserSpeech()
    attempt.browser = recognition
    recognition.lang = speechLocales[lang]
    recognition.continuous = false
    recognition.interimResults = false
    let transcript = ''
    recognition.onstart = () => {
      if (active !== attempt) return
      window.clearTimeout(attempt.timer)
      change('recording', 'Listening… Speak now, then tap Finish.')
      attempt.timer = window.setTimeout(stop, limitMs)
    }
    recognition.onresult = event => {
      transcript = Array.from(event.results).map(row => row[0]?.transcript ?? '').join(' ')
      if (active === attempt) change('processing', 'Finishing transcription…')
    }
    recognition.onend = () => deliver(attempt, transcript, lang)
    recognition.onerror = ({ error: reason }) => {
      const message = reason === 'not-allowed' || reason === 'service-not-allowed'
        ? 'Microphone access was denied by the browser. Allow it or type your question.'
        : reason === 'network' ? 'Browser speech recognition could not reach its service. Type your question.'
        : reason === 'language-not-supported' ? 'Browser speech recognition does not support this language here. You can type in it.'
        : 'No speech was recognized. Try again or type your question.'
      fail(attempt, message)
    }
    attempt.timer = window.setTimeout(() => fail(attempt, 'Browser recognition did not start. Try again or type your question.'), 12_000)
    recognition.start()
  }

  async function start(mode: RecognitionMode, lang: Language, waitForQuiet: boolean) {
    if (active || (mode !== 'local' && mode !== 'browser')) return
    const attempt: Attempt = { controller: new AbortController(), finishing: false }
    active = attempt
    change('permission', 'Opening microphone…')
    try {
      if (waitForQuiet) await new Promise(resolve => window.setTimeout(resolve, 220))
      if (attempt !== active) return
      if (mode === 'local') await local(attempt, lang)
      else browser(attempt, lang)
    } catch (failure) {
      fail(attempt, micError(failure))
    }
  }

  return { start, stop, cancel }
}
