import './voice-assistant.css'
import { languages } from './data'
import type { Language, Profile } from './data'
import { conversationContext, respond } from './conversation'
import { icon } from './icons'
import { createRecognition, detectRecognition, hasBrowserRecognition } from './recognition'
import type { RecognitionMode, InputState } from './recognition'
import { availableVoice, createSpeaker } from './speech-output'

const examples: Record<Language, string> = {
  en: 'What can I study after Class 10?',
  kn: 'ಹತ್ತನೇ ತರಗತಿಯ ನಂತರ ನಾನು ಏನು ಓದಬಹುದು?',
  hi: 'दसवीं के बाद मैं क्या पढ़ सकती हूँ?',
}

const voiceWelcome = {
  en: 'Welcome to KANYA_LAB. Ask me a question about science or STEM careers.',
  kn: 'KANYA_LABಗೆ ಸ್ವಾಗತ. ವಿಜ್ಞಾನ ಅಥವಾ STEM ವೃತ್ತಿಗಳ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಕೇಳಿ.',
  hi: 'KANYA_LAB में आपका स्वागत है। विज्ञान या STEM करियर के बारे में सवाल पूछें।',
} as const

export function voiceButton(label = 'Ask by voice') {
  return `<button type="button" class="button primary voice-entry" data-open-voice>${icon('mic', 19)} ${label}</button>`
}

export function assistantMarkup() {
  return `<dialog class="voice-dialog" id="voice-dialog" aria-labelledby="voice-heading">
      <div class="voice-header"><div><div class="section-label">Simulated conversational assistant</div><h2 id="voice-heading">Talk to KANYA_LAB</h2></div>
        <button type="button" class="voice-close" aria-label="Close voice assistant">${icon('close', 21)}</button></div>
      <div class="voice-config">
        <label>Language <span class="select-wrap"><select id="voice-language">
          <option value="en">English</option><option value="kn">ಕನ್ನಡ · Kannada</option><option value="hi">हिन्दी · Hindi</option>
        </select>${icon('chevron', 16)}</span></label>
        <div class="voice-capabilities"><p id="voice-input-source">Checking speech recognition…</p><p id="voice-output-source"></p>
          <button type="button" class="text-button voice-switch" id="voice-switch" hidden>Use browser recognition</button></div>
      </div>
      <div class="voice-history" id="voice-history" tabindex="0" aria-label="Voice conversation history">
        <div class="voice-intro"><p>Ask about study after Class 10, college costs, scholarships, or how a circuit works.</p>
          <button type="button" class="text-button voice-example"></button></div>
        <ol class="voice-log" role="log" aria-live="polite" aria-label="Conversation transcript"></ol>
      </div>
      <div class="voice-controls">
        <button type="button" class="button primary" id="ask-mic">${icon('mic', 20)} <span>Tap to speak</span></button>
        <button type="button" class="button secondary" id="ask-replay" disabled>${icon('speaker', 17)} Replay</button>
        <button type="button" class="text-button" id="ask-interrupt" hidden>Stop</button>
      </div>
      <p id="voice-state" role="status">Tap the microphone to ask a question.</p>
      <form class="voice-form">
        <label class="visually-hidden" for="voice-question">Type a question</label>
        <input id="voice-question" type="text" maxlength="350" autocomplete="off" placeholder="Or type your question">
        <button class="button secondary" type="submit">Ask</button>
      </form>
    </dialog>`
}

type Stage = 'idle' | InputState | 'speaking'

export function bindAssistant(dialog: HTMLDialogElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  const locale = find<HTMLSelectElement>('#voice-language')
  const speechState = find('#voice-state')
  const inputSource = find('#voice-input-source')
  const outputSource = find('#voice-output-source')
  const engineSwitch = find<HTMLButtonElement>('#voice-switch')
  const mic = find<HTMLButtonElement>('#ask-mic')
  const micLabel = find('#ask-mic span')
  const replay = find<HTMLButtonElement>('#ask-replay')
  const interrupt = find<HTMLButtonElement>('#ask-interrupt')
  const history = find('#voice-history')
  const log = find('.voice-log')
  const intro = find('.voice-intro')
  const example = find<HTMLButtonElement>('.voice-example')
  const input = find<HTMLInputElement>('#voice-question')
  const form = find<HTMLFormElement>('.voice-form')
  let mode: RecognitionMode = 'checking'
  let localAvailable = false
  let stage: Stage = 'idle'
  let context = conversationContext()
  let last: { text: string; lang: Language } | undefined
  let capabilityCheck: AbortController | undefined
  let source: 'phone' | 'smartphone' | undefined

  function update(next: Stage, message?: string) {
    stage = next
    dialog.dataset.voiceStage = next
    mic.disabled = mode === 'checking' || mode === 'none' || next === 'permission' || next === 'processing'
    micLabel.textContent = next === 'recording' ? 'Finish' : next === 'speaking' ? 'Interrupt and ask' : 'Tap to speak'
    replay.disabled = !last || (next !== 'idle' && next !== 'speaking')
    interrupt.hidden = next === 'idle'
    locale.disabled = next === 'recording' || next === 'permission' || next === 'processing'
    engineSwitch.disabled = locale.disabled
    if (message) speechState.textContent = message
  }

  const speaker = createSpeaker((state, message) => {
    update(state === 'starting' || state === 'speaking' ? 'speaking' : 'idle', message)
  })

  function addTurn(text: string, lang: Language, role: string, href?: string, label?: string) {
    const item = document.createElement('li')
    item.className = role === 'KANYA_LAB' ? 'voice-reply' : 'voice-learner'
    const sender = document.createElement('strong')
    sender.textContent = role
    const body = document.createElement('p')
    body.lang = lang
    body.textContent = text
    item.append(sender, body)
    if (href && label) {
      const link = document.createElement('a')
      link.textContent = label
      link.href = href
      if (href.startsWith('#')) link.addEventListener('click', () => dialog.close())
      else { link.target = '_blank'; link.rel = 'noopener' }
      item.append(link)
    }
    log.append(item)
  }

  function answer(text: string, lang: Language, recognized: boolean) {
    const question = text.trim().slice(0, 350)
    if (!question) return
    recognizer.cancel()
    speaker.stop()
    intro.hidden = true
    addTurn(question, lang, recognized ? 'Recognized speech' : 'You')
    const reply = respond(question, lang, context)
    context = reply.context
    if (reply.link === 'lab') addTurn(reply.text, lang, 'KANYA_LAB', '#lab', 'Try it in Pocket STEM Lab')
    else if (reply.link === 'scholarship') addTurn(reply.text, lang, 'KANYA_LAB', 'https://scholarships.gov.in/All-Scholarships', 'National Scholarship Portal')
    else addTurn(reply.text, lang, 'KANYA_LAB')
    history.scrollTop = history.scrollHeight
    last = { text: reply.text, lang }
    speaker.play(reply.text, lang)
  }

  const recognizer = createRecognition(update, (text, lang) => answer(text, lang, true), message => update('idle', message))

  function setMode(next: RecognitionMode) {
    mode = next
    inputSource.textContent = next === 'local' ? (
      locale.value === 'kn' ? 'Local Whisper · Kannada transcripts are phonetic' : 'Local Whisper · Audio processed on this computer'
    )
      : next === 'browser' ? 'Browser recognition · May use an online service'
        : next === 'checking' ? 'Checking speech recognition…' : 'Voice input unavailable · Type your question'
    engineSwitch.hidden = !localAvailable || !hasBrowserRecognition
    engineSwitch.textContent = next === 'local' ? 'Use browser recognition' : 'Use local Whisper'
    update(stage)
  }

  engineSwitch.addEventListener('click', () => {
    setMode(mode === 'local' ? 'browser' : 'local')
  })

  function updateLanguage() {
    const lang = locale.value as Language
    const voice = availableVoice(lang)
    example.lang = lang
    example.textContent = examples[lang]
    outputSource.textContent = voice ? `${languages[lang]} playback voice available` : `No ${languages[lang]} playback voice · transcript available`
  }

  locale.addEventListener('change', () => {
    speaker.stop()
    update('idle', 'Ask your next question in the selected language.')
    setMode(mode)
    updateLanguage()
  })

  mic.addEventListener('click', () => {
    if (stage === 'recording') { recognizer.stop(); return }
    const speaking = stage === 'speaking'
    speaker.stop()
    void recognizer.start(mode, locale.value as Language, speaking)
  })

  interrupt.addEventListener('click', () => {
    recognizer.cancel()
    speaker.stop()
    update('idle', 'Stopped. You can ask another question.')
    if (!mic.disabled) mic.focus()
  })

  replay.addEventListener('click', () => { if (last) speaker.play(last.text, last.lang) })

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (!input.value.trim()) { input.focus(); return }
    const question = input.value
    input.value = ''
    answer(question, locale.value as Language, false)
  })

  example.addEventListener('click', () => answer(examples[locale.value as Language], locale.value as Language, false))
  find('.voice-close').addEventListener('click', () => dialog.close())

  function cleanUp() {
    capabilityCheck?.abort()
    capabilityCheck = undefined
    recognizer.cancel()
    speaker.stop()
    window.speechSynthesis?.removeEventListener('voiceschanged', updateLanguage)
  }

  dialog.addEventListener('close', () => { if (!dialog.open) cleanUp() })
  dialog.addEventListener('cancel', cleanUp)

  return {
    open(lang: Language, nextSource: 'phone' | 'smartphone', profile?: Profile) {
      cleanUp()
      const firstInMode = source !== nextSource
      if (firstInMode) {
        source = nextSource
        context = conversationContext(profile)
        last = undefined
        log.replaceChildren()
        intro.hidden = false
        input.value = ''
      }
      locale.value = lang
      localAvailable = false
      setMode('checking')
      updateLanguage()
      update('idle', 'Tap the microphone to ask a question.')
      if (!dialog.open) dialog.showModal()
      if (firstInMode) speaker.play(voiceWelcome[lang], lang)
      window.speechSynthesis?.addEventListener('voiceschanged', updateLanguage)
      const check = new AbortController()
      capabilityCheck = check
      const timer = window.setTimeout(() => check.abort(), 3200)
      void detectRecognition(check.signal).then(found => {
        window.clearTimeout(timer)
        if (capabilityCheck !== check || !dialog.open) return
        localAvailable = found === 'local'
        setMode(found)
      })
    },
    close() {
      cleanUp()
      if (dialog.open) dialog.close()
    },
  }
}
