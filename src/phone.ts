import './phone.css'
import { icon } from './icons'
import { describe, newCall, pressKey, speechText } from './ivr'
import type { Message } from './ivr'
import { dialogue } from './ivr-copy'
import type { Language } from './data'
import { voiceButton } from './voice-assistant'
import { createSpeaker } from './speech-output'
import { createRecognition, detectRecognition } from './recognition'
import type { InputState, RecognitionMode } from './recognition'
import { saveMission, spokenOption } from './missions'

const keys = [
  ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
  ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
  ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'],
  ['*', ''], ['0', '+'], ['#', ''],
]

const stages = [
  ['phone', 'Ordinary telephone'],
  ['signal', 'Mobile voice network'],
  ['cloud', 'Cloud telephony and IVR'],
  ['globe', 'Indian-language speech recognition'],
  ['book', 'AI tutor with verified sources'],
  ['speaker', 'Text-to-speech'],
  ['phone', 'Spoken reply over the call'],
]

export function phonePage() {
  return `<div class="container inner-page phone-page">
    <div class="phone-heading">
      <div class="section-heading">
        <div class="section-label">${icon('phone', 17)} Basic Phone Mode</div>
        <h1 tabindex="-1">STEM over a phone call</h1>
      <p>Try a Daily STEM Lab mission, ask for career guidance, or get tutoring in Kannada, English or Hindi.</p>
      </div>
      <div class="phone-heading-actions">
        ${voiceButton()}
        <span class="phone-demo-label">Demo Mode · Browser simulation</span>
      </div>
    </div>
    <div class="phone-layout">
      <section class="handset-stage" aria-label="Interactive feature phone">
        <div class="handset">
          <div class="earpiece" aria-hidden="true"></div>
          <div class="handset-brand" aria-hidden="true">KANYA_LAB</div>
          <div class="lcd">
            <div class="lcd-status"><span>${icon('signal', 15)} <span id="lcd-connection">Disconnected</span></span><span id="call-duration" aria-label="Call duration">00:00</span></div>
            <div id="lcd-message"><strong>Ready to call</strong><span>Press the green Call button.</span></div>
          </div>
          <div class="handset-actions">
            <button type="button" id="dial-call" class="handset-button dial-call">${icon('phone', 17)} Call</button>
            <button type="button" id="dial-end" class="handset-button dial-end" disabled>${icon('hangup', 17)} End call</button>
          </div>
          <div class="dialpad" role="group" aria-label="Phone keypad">
            ${keys.map(([key, letters]) => `<button class="handset-button dial-key" type="button" data-key="${key}" aria-label="${key === '*' ? 'Star' : key === '#' ? 'Hash' : key}" disabled><strong>${key}</strong><small aria-hidden="true">${letters || '&nbsp;'}</small></button>`).join('')}
          </div>
          <div class="microphone" aria-hidden="true"></div>
        </div>
        <p>Use the buttons or your keyboard for the call menu.</p>
      </section>
      <section class="panel transcript-panel" aria-labelledby="transcript-heading">
        <div class="transcript-header">
          <span class="tile-icon mint">${icon('book', 22)}</span>
          <div><h2 id="transcript-heading">Call transcript</h2><p>See what the learner hears and which key they press.</p></div>
          <span class="phone-status" id="phone-status" role="status">Disconnected</span>
        </div>
        <div class="transcript-window" id="transcript-window" tabindex="0" aria-label="Conversation history">
          <div class="transcript-empty" id="transcript-empty"><span class="tile-icon mint">${icon('phone', 23)}</span><strong>Ready when you are</strong><p>Press <b>Call</b> to connect to the simulated KANYA_LAB service.</p></div>
          <ol id="transcript-log" role="log" aria-label="Call messages" aria-live="polite" aria-relevant="additions"></ol>
        </div>
        <div class="transcript-actions">
          <button type="button" class="button primary" id="mission-voice" hidden disabled>${icon('mic', 17)} <span>Speak your answer</span></button>
          <button type="button" class="button secondary" id="replay-message" disabled>${icon('speaker', 17)} Replay current message</button>
          <button type="button" class="text-button" id="repeat-demo">${icon('reset', 17)} Reset demo</button>
        </div>
        <p class="speech-status" id="speech-status" role="status">Audio uses the voices available in this browser.</p>
        <p class="speech-status mission-voice-status" id="mission-voice-status" role="status" hidden></p>
      </section>
    </div>

    <section class="phone-architecture" aria-labelledby="architecture-heading">
      <div class="architecture-heading">
        <div class="section-label">Proposed production architecture</div>
        <h2 id="architecture-heading">How it works</h2>
        <p>A learner would place a regular voice call. The gateway would accept keypad choices or speech and send the tutor’s spoken response back over the same call.</p>
      </div>
      <ol class="architecture-flow">
        ${stages.map(([symbol, title]) => `<li><span>${icon(symbol, 20)}</span><strong>${title}</strong></li>`).join('')}
      </ol>
      <p class="architecture-tech">A production service could use PSTN/SIP and DTMF through a provider such as Exotel, BHASHINI or AI4Bharat for language processing, and a language model that retrieves information from verified education and scholarship sources.</p>
      <p class="architecture-demo"><strong>In this demo</strong> The browser runs keypad menus and a simulated voice conversation with curated answers. Speech playback uses available voices.</p>
      <a class="text-button" href="#pods">Explore Didi-Pods mentorship by ordinary call</a>
    </section>
  </div>`
}

function messageMarkup(message: Message) {
  const choices = message.choices.map(choice => `<span><kbd>${choice.key}</kbd>${choice.label}</span>`).join('')
  const next = message.followUp === 'lab'
    ? '<a class="text-button transcript-link" href="#lab" lang="en">Try the circuit in Pocket STEM Lab</a>'
    : message.followUp === 'resources'
      ? '<div class="transcript-links" lang="en"><a href="https://scholarships.gov.in/All-Scholarships" target="_blank" rel="noopener">National Scholarship Portal</a><a href="https://nimi.gov.in/web/cts_admission.html" target="_blank" rel="noopener">Official ITI admissions by state</a></div>'
      : ''
  return `<li class="ivr-message"><div class="ivr-sender">KANYA_LAB</div><div lang="${message.lang}"><p>${message.text}</p>${choices ? `<div class="ivr-choices">${choices}</div>` : ''}${next}</div></li>`
}

export function bindPhone(root: HTMLElement, openVoice: (lang: Language) => void): () => void {
  const query = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const dialCall = query<HTMLButtonElement>('#dial-call')
  const dialEnd = query<HTMLButtonElement>('#dial-end')
  const replay = query<HTMLButtonElement>('#replay-message')
  const reset = query<HTMLButtonElement>('#repeat-demo')
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-key]')
  const duration = query('#call-duration')
  const lcd = query('#lcd-message')
  const badge = query('#phone-status')
  const connection = query('#lcd-connection')
  const empty = query('#transcript-empty')
  const log = query('#transcript-log')
  const history = query('#transcript-window')
  const speechStatus = query('#speech-status')
  const missionVoice = query<HTMLButtonElement>('#mission-voice')
  const missionVoiceLabel = query('#mission-voice span')
  const missionVoiceStatus = query('#mission-voice-status')
  const voiceCheck = new AbortController()
  let checkingVoice = false
  let recognitionMode: RecognitionMode = 'checking'
  let inputState: InputState | undefined
  const voiceLabels = {
    en: { speak: 'Speak your answer', finish: 'Finish answer', fallback: 'Use the keypad to answer.', retry: 'Try saying one option number, or use the keypad.' },
    hi: { speak: 'अपना जवाब बोलें', finish: 'जवाब पूरा करें', fallback: 'जवाब देने के लिए कीपैड का उपयोग करें।', retry: 'एक विकल्प का नंबर बोलें या कीपैड दबाएँ।' },
    kn: { speak: 'ನಿಮ್ಮ ಉತ್ತರ ಹೇಳಿ', finish: 'ಉತ್ತರ ಮುಗಿಸಿ', fallback: 'ಉತ್ತರಿಸಲು ಕೀಪ್ಯಾಡ್ ಬಳಸಿ.', retry: 'ಒಂದು ಆಯ್ಕೆಯ ಸಂಖ್ಯೆಯನ್ನು ಹೇಳಿ ಅಥವಾ ಕೀಪ್ಯಾಡ್ ಬಳಸಿ.' },
  } as const
  const speaker = createSpeaker((state, message) => {
    speechStatus.textContent = state === 'done' ? 'You can use the keypad to continue.' : message
  })
  query('[data-open-voice]').addEventListener('click', () => {
    stopMissionInput()
    speaker.stop()
    speechStatus.textContent = 'Use the keypad or replay this message when you return.'
    openVoice(session.lang)
  })
  let startTime: number | undefined
  let timer: number | undefined
  let session = newCall
  let latest: Message | undefined

  const recognizer = createRecognition((state, message) => {
    inputState = state
    updateMissionVoice(message)
  }, transcript => {
    inputState = undefined
    const option = spokenOption(transcript, session.mission)
    if (option) handleKey(option, transcript)
    else updateMissionVoice(voiceLabels[session.lang].retry)
  }, message => {
    inputState = undefined
    updateMissionVoice(message)
  })

  function updateMissionVoice(message = '') {
    const isQuestion = startTime !== undefined && session.step === 'missionQuestion'
    missionVoice.hidden = !isQuestion
    missionVoiceStatus.hidden = !isQuestion || (!message && recognitionMode !== 'none')
    missionVoice.disabled = recognitionMode === 'checking' || recognitionMode === 'none' || inputState === 'permission' || inputState === 'processing'
    const labels = voiceLabels[session.lang]
    missionVoice.lang = session.lang
    missionVoiceLabel.textContent = inputState === 'recording' ? labels.finish : labels.speak
    missionVoiceStatus.textContent = message || (recognitionMode === 'none' ? labels.fallback : '')
  }

  function stopMissionInput() {
    recognizer.cancel()
    inputState = undefined
    updateMissionVoice()
  }

  missionVoice.addEventListener('click', () => {
    if (inputState === 'recording') { recognizer.stop(); return }
    speaker.stop()
    void recognizer.start(recognitionMode, session.lang, true)
  })

  function prepareMissionVoice() {
    updateMissionVoice()
    if (session.step !== 'missionQuestion' || checkingVoice) return
    checkingVoice = true
    void detectRecognition(voiceCheck.signal).then(mode => {
      if (voiceCheck.signal.aborted) return
      recognitionMode = mode
      updateMissionVoice()
    })
  }

  function refreshClock() {
    if (startTime === undefined) return
    const seconds = Math.floor((performance.now() - startTime) / 1000)
    duration.textContent = [Math.floor(seconds / 60), seconds % 60].map(part => String(part).padStart(2, '0')).join(':')
  }

  function updateStatus(status: 'Disconnected' | 'Connected' | 'Call ended') {
    const connected = status === 'Connected'
    connection.textContent = status
    badge.textContent = status
    badge.classList.toggle('is-connected', connected)
    dialCall.disabled = connected
    dialEnd.disabled = !connected
    replay.disabled = !connected
    for (const button of buttons) button.disabled = !connected
  }

  function showMessage(message: Message) {
    latest = message
    lcd.lang = message.lang
    const choices = message.choices.map(choice => `<span><b>${choice.key}</b> ${choice.label}</span>`).join('')
    lcd.innerHTML = `<strong>${message.title}</strong><div class="lcd-choices">${choices}</div>`
    log.insertAdjacentHTML('beforeend', messageMarkup(message))
    history.scrollTop = history.scrollHeight
    prepareMissionVoice()
    speaker.play(speechText(message), message.lang)
  }

  function stopCall() {
    window.clearInterval(timer)
    timer = undefined
    startTime = undefined
    latest = undefined
    stopMissionInput()
    speaker.stop()
  }

  dialCall.addEventListener('click', () => {
    session = newCall
    log.replaceChildren()
    empty.hidden = true
    startTime = performance.now()
    refreshClock()
    timer = window.setInterval(refreshClock, 250)
    updateStatus('Connected')
    showMessage(describe(session))
    query<HTMLButtonElement>('[data-key="1"]').focus({ preventScroll: true })
  })

  dialEnd.addEventListener('click', () => {
    refreshClock()
    stopCall()
    updateStatus('Call ended')
    lcd.lang = 'en'
    lcd.innerHTML = '<strong>Call ended</strong><span>Press Call to start again.</span>'
    log.insertAdjacentHTML('beforeend', messageMarkup({ lang: session.lang, title: 'Call ended', text: dialogue[session.lang].end, choices: [] }))
    history.scrollTop = history.scrollHeight
    speechStatus.textContent = 'Audio uses the voices available in this browser.'
    dialCall.focus({ preventScroll: true })
  })

  reset.addEventListener('click', () => {
    stopCall()
    session = newCall
    updateStatus('Disconnected')
    log.replaceChildren()
    empty.hidden = false
    history.scrollTop = 0
    duration.textContent = '00:00'
    lcd.lang = 'en'
    lcd.innerHTML = '<strong>Ready to call</strong><span>Press the green Call button.</span>'
    speechStatus.textContent = 'Audio uses the voices available in this browser.'
    dialCall.focus({ preventScroll: true })
  })

  replay.addEventListener('click', () => {
    stopMissionInput()
    if (latest) speaker.play(speechText(latest), latest.lang)
  })

  function handleKey(key: string, spoken?: string) {
    if (startTime === undefined) return
    stopMissionInput()
    const turn = pressKey(session, key)
    if (spoken) {
      const entry = document.createElement('li')
      entry.className = 'ivr-caller'
      entry.lang = session.lang
      entry.textContent = spoken
      log.append(entry)
    } else log.insertAdjacentHTML('beforeend', `<li class="ivr-caller"><span>You pressed <kbd>${key}</kbd></span></li>`)
    session = turn.session
    if (turn.completed) saveMission(turn.completed)
    showMessage(turn.message)
  }

  for (const button of buttons) button.addEventListener('click', () => handleKey(button.dataset.key!))
  function keyboard(event: KeyboardEvent) {
    if (document.querySelector('#voice-dialog[open]') || startTime === undefined || event.repeat || event.altKey || event.ctrlKey || event.metaKey || !/^[0-9*#]$/.test(event.key)) return
    event.preventDefault()
    handleKey(event.key)
  }
  document.addEventListener('keydown', keyboard)

  return () => {
    voiceCheck.abort()
    stopCall()
    document.removeEventListener('keydown', keyboard)
  }
}
