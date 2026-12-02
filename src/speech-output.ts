import { languages } from './data'
import type { Language } from './data'

export const speechLocales = { en: 'en-IN', kn: 'kn-IN', hi: 'hi-IN' } as const
const spokenBrand = { en: 'Kanya Lab', kn: 'ಕನ್ಯಾ ಲ್ಯಾಬ್', hi: 'कन्या लैब' } as const

export function availableVoice(lang: Language) {
  try {
    const choices = window.speechSynthesis?.getVoices()
      .filter(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === lang) ?? []
    const locale = speechLocales[lang].toLowerCase()
    const matches = (voice: SpeechSynthesisVoice) => voice.lang.toLowerCase().replace('_', '-') === locale
    return choices.find(voice => voice.localService && matches(voice))
      ?? choices.find(voice => voice.localService)
      ?? choices.find(matches) ?? choices[0]
  } catch {
    return undefined
  }
}

type Playback = 'starting' | 'speaking' | 'done' | 'unavailable' | 'failed'

export function createSpeaker(report: (state: Playback, message: string) => void) {
  let active: SpeechSynthesisUtterance | undefined
  let startup: number | undefined

  function stop() {
    window.clearTimeout(startup)
    if (!active) return
    active = undefined
    try { window.speechSynthesis.cancel() } catch { /* Transcript stays available. */ }
  }

  function play(text: string, lang: Language) {
    stop()
    const name = languages[lang]
    const voice = availableVoice(lang)
    if (!voice || typeof SpeechSynthesisUtterance === 'undefined') {
      report('unavailable', `No ${name} playback voice is available. Read the response below.`)
      return
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text.replaceAll('KANYA_LAB', spokenBrand[lang]))
      utterance.voice = voice
      utterance.lang = voice.lang
      utterance.rate = 0.93
      active = utterance
      const complete = (state: 'done' | 'failed', message: string) => {
        if (active !== utterance) return
        window.clearTimeout(startup)
        active = undefined
        report(state, message)
      }
      utterance.onstart = () => {
        if (active !== utterance) return
        window.clearTimeout(startup)
        report('speaking', `Speaking in ${name}…`)
      }
      utterance.onend = () => complete('done', 'Tap the microphone for your next question.')
      utterance.onerror = () => complete('failed', 'Audio could not play. Read the response or try Replay.')
      report('starting', `Preparing ${name} audio…`)
      startup = window.setTimeout(() => {
        if (active !== utterance) return
        stop()
        report('failed', 'Audio did not start. Read the response or try Replay.')
      }, 3000)
      window.speechSynthesis.speak(utterance)
    } catch {
      stop()
      report('failed', 'Audio could not play. Read the response or try Replay.')
    }
  }

  return { play, stop }
}
