import './didi-pods.css'
import { podCopy, podTopics } from './didi-pods-copy'
import type { PodTopic } from './didi-pods-copy'
import type { Language } from './data'
import { icon } from './icons'
import { hasMicrophoneRecorder, recordMicrophone, recordingLimitMs } from './microphone'
import { loadPodMessages, podMessageLimit, storePodMessage } from './pod-storage'
import type { PodMessage } from './pod-storage'

type Copy = typeof podCopy[Language]
type Notice = keyof Pick<Copy, 'opening' | 'recording' | 'finalizing' | 'ready' | 'recordingError' | 'permissionError' | 'saving' | 'saved' | 'sessionOnly' | 'limit'>
const initials = ['A', 'K', 'M', 'S', 'N']
let preferredLanguage: Language | undefined

export function didiPodsPage() {
  return '<div class="container inner-page pod-page"></div>'
}

function podMarkup(lang: Language) {
  const t = podCopy[lang]
  return `
    <div class="pod-heading">
      <div class="section-heading">
        <div class="section-label">${icon('users', 17)} ${t.demo}</div>
        <h1 tabindex="-1">Didi-Pods</h1>
        <p>${t.intro}</p>
      </div>
      <label class="field pod-language"><span>${t.language}</span><span class="select-wrap">
        <select id="pod-language"><option value="en">English</option><option value="kn">ಕನ್ನಡ</option><option value="hi">हिन्दी</option></select>${icon('chevron', 17)}
      </span></label>
    </div>
    <div class="pod-layout">
      <section class="panel pod-thread" aria-labelledby="pod-thread-heading">
        <div class="pod-thread-head"><span class="tile-icon mint">${icon('message', 21)}</span><h2 id="pod-thread-heading">${t.thread}</h2></div>
        <div class="pod-topics" role="group" aria-label="${t.samples}">
          ${podTopics.map(topic => `<button type="button" data-pod-topic="${topic}" aria-pressed="false">${t.topics[topic].label}</button>`).join('')}
        </div>
        <div class="pod-example" id="pod-example"></div>
        <div class="pod-local">
          <h3>${t.local}</h3>
          <div id="pod-messages"></div>
        </div>
        <form class="pod-form" id="pod-form">
          <label class="field" for="pod-question">${t.prompt}</label>
          <textarea id="pod-question" maxlength="300" rows="2" placeholder="${t.placeholder}"></textarea>
          <div class="pod-actions">
            <button type="submit" class="button primary" id="pod-save">${t.save}</button>
            <button type="button" class="button secondary" id="pod-record">${icon('mic', 17)} <span>${t.record}</span></button>
          </div>
          <div class="pod-draft" id="pod-draft" hidden>
            <audio controls preload="metadata" aria-label="${t.voiceNote}"></audio>
            <div class="pod-actions">
              <button type="button" class="button primary" id="pod-save-voice">${t.saveVoice}</button>
              <button type="button" class="text-button" id="pod-discard">${t.discard}</button>
            </div>
          </div>
          <p class="pod-status" id="pod-status" role="status">${t.recordHint}</p>
        </form>
      </section>
      <aside class="pod-sidebar">
        <section class="panel pod-card pod-mentor">
          <div class="pod-mentor-heading">
            <span class="pod-avatar" aria-hidden="true">AR</span>
            <div><div class="detail-label">${t.mentor}</div><h2>${t.mentorName}</h2><p>${t.profession}</p></div>
          </div>
          <p class="pod-languages">${icon('globe', 17)} ${t.languages}</p>
          <ul class="pod-tags">${t.interests.map(interest => `<li>${interest}</li>`).join('')}</ul>
        </section>
        <section class="panel pod-card">
          <h2>${t.group}</h2>
          <ul class="pod-members">
            ${t.members.map((name, index) => `<li><span aria-hidden="true">${initials[index]}</span>${name}</li>`).join('')}
          </ul>
          <div class="pod-supervision"><h3>${t.supervision}</h3><p>${t.supervisionDetail}</p></div>
        </section>
        <section class="panel pod-card pod-phone">
          <div class="pod-phone-title">${icon('phone', 20)}<h2>${t.phoneTitle}</h2></div>
          <p>${t.phoneDetail}</p>
          <a class="text-button" href="#phone">${t.phoneLink}</a>
        </section>
      </aside>
    </div>
    <p class="pod-offline">${icon('offline', 18)} <span>${t.offline}</span></p>`
}

export function bindDidiPods(root: HTMLElement, defaultLanguage: Language) {
  const page = root.querySelector<HTMLElement>('.pod-page')!
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => page.querySelector<T>(selector)!
  let lang = preferredLanguage ?? defaultLanguage
  let topic: PodTopic = 'engineering'
  let messages: PodMessage[] = []
  let loading = true
  let saving = false
  let closed = false
  let draft: { audio: Blob; lang: Language; url: string } | undefined
  let recording: AbortController | undefined
  let finish: (() => void) | undefined
  let timer: number | undefined
  let notice: Notice | undefined
  const messageUrls = new Map<string, string>()

  function paintTopic() {
    const t = podCopy[lang]
    const sample = t.topics[topic]
    for (const button of page.querySelectorAll<HTMLButtonElement>('[data-pod-topic]')) {
      button.setAttribute('aria-pressed', String(button.dataset.podTopic === topic))
    }
    const url = `${import.meta.env.BASE_URL}didi-audio/${lang}-${topic}.m4a`
    page.querySelector<HTMLAudioElement>('#pod-example audio')?.pause()
    find('#pod-example').innerHTML = `
      <article class="pod-bubble pod-bubble-learner">
        <span class="pod-byline"><strong>${t.members[sample.author]}</strong> · ${t.sampleQuestion}</span>
        <p>${sample.question}</p>
      </article>
      <article class="pod-bubble pod-bubble-mentor">
        <span class="pod-byline"><strong>${t.mentorName}</strong> · ${t.sampleReply}</span>
        <p>${sample.answer}</p>
        <div class="pod-audio-label">${icon('speaker', 17)} ${t.play}</div>
        <audio controls preload="metadata" src="${url}" aria-label="${t.play}"></audio>
      </article>`
  }

  function paintMessages() {
    const t = podCopy[lang]
    const list = find('#pod-messages')
    for (const audio of list.querySelectorAll('audio')) audio.pause()
    list.replaceChildren()
    if (!messages.length) {
      const hint = document.createElement('p')
      hint.className = 'pod-empty'
      hint.textContent = t.empty
      list.append(hint)
      return
    }
    for (const message of messages) {
      const item = document.createElement('article')
      item.className = 'pod-bubble pod-bubble-learner'
      const name = document.createElement('strong')
      name.className = 'pod-byline'
      name.textContent = t.members[0]
      item.append(name)
      if (message.kind === 'text') {
        const body = document.createElement('p')
        body.lang = message.lang
        body.textContent = message.text
        item.append(body)
      } else {
        const audio = document.createElement('audio')
        audio.controls = true
        audio.preload = 'none'
        audio.setAttribute('aria-label', t.voiceNote)
        let url = messageUrls.get(message.id)
        if (!url) {
          url = URL.createObjectURL(message.audio)
          messageUrls.set(message.id, url)
        }
        audio.src = url
        item.append(audio)
      }
      list.append(item)
    }
  }

  function paintComposer() {
    const t = podCopy[lang]
    const full = messages.length >= podMessageLimit
    find<HTMLButtonElement>('#pod-save').disabled = loading || saving || full || Boolean(recording)
    const button = find<HTMLButtonElement>('#pod-record')
    button.disabled = loading || saving || full || Boolean(draft) || !hasMicrophoneRecorder() || Boolean(recording && !finish)
    find('#pod-record span').textContent = finish ? t.finish : t.record
    button.classList.toggle('is-recording', Boolean(finish))
    find<HTMLSelectElement>('#pod-language').disabled = saving || Boolean(recording)
    const preview = find('#pod-draft')
    preview.hidden = !draft
    if (draft && find<HTMLAudioElement>('#pod-draft audio').src !== draft.url) find<HTMLAudioElement>('#pod-draft audio').src = draft.url
    find<HTMLButtonElement>('#pod-save-voice').disabled = saving || full
    find<HTMLButtonElement>('#pod-discard').disabled = saving
    find('#pod-status').textContent = full ? t.limit : notice ? t[notice] : !hasMicrophoneRecorder() ? t.recordingError : t.recordHint
  }

  function render(text = '') {
    page.lang = lang
    page.innerHTML = podMarkup(lang)
    find<HTMLSelectElement>('#pod-language').value = lang
    find<HTMLTextAreaElement>('#pod-question').value = text
    paintTopic()
    paintMessages()
    paintComposer()
  }

  function pauseAudio(except?: HTMLAudioElement) {
    for (const audio of page.querySelectorAll('audio')) if (audio !== except && !audio.paused) audio.pause()
  }

  function clearDraft() {
    if (!draft) return
    const audio = find<HTMLAudioElement>('#pod-draft audio')
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    URL.revokeObjectURL(draft.url)
    draft = undefined
  }

  function finishRecording() {
    if (!finish) return
    const stop = finish
    finish = undefined
    window.clearTimeout(timer)
    notice = 'finalizing'
    paintComposer()
    stop()
  }

  async function startRecording() {
    if (loading || saving || recording || draft || messages.length >= podMessageLimit || !hasMicrophoneRecorder()) return
    pauseAudio()
    const controller = new AbortController()
    recording = controller
    notice = 'opening'
    paintComposer()
    try {
      const audio = await recordMicrophone(controller.signal, stop => {
        finish = stop
        notice = 'recording'
        paintComposer()
        timer = window.setTimeout(finishRecording, recordingLimitMs)
      })
      if (closed || controller.signal.aborted) return
      if (!audio.size) throw new Error('No audio captured')
      draft = { audio, lang, url: URL.createObjectURL(audio) }
      notice = 'ready'
    } catch (error) {
      if (closed || controller.signal.aborted) return
      notice = error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name) ? 'permissionError' : 'recordingError'
    } finally {
      window.clearTimeout(timer)
      finish = undefined
      recording = undefined
      if (!closed) paintComposer()
    }
  }

  async function save(message: PodMessage) {
    if (loading || saving || recording || messages.length >= podMessageLimit) return
    saving = true
    notice = 'saving'
    paintComposer()
    const stored = await storePodMessage(message)
    if (closed) return
    messages.push(message)
    if (message.kind === 'voice') clearDraft()
    else {
      const field = find<HTMLTextAreaElement>('#pod-question')
      if (field.value.trim() === message.text) field.value = ''
    }
    saving = false
    notice = stored ? 'saved' : 'sessionOnly'
    paintMessages()
    const saved = find('#pod-messages')
    saved.scrollTop = saved.scrollHeight
    paintComposer()
  }

  function newMessage(lang: Language) {
    const created = Date.now()
    return { id: crypto.randomUUID?.() ?? `${created}-${Math.random()}`, lang, created }
  }

  page.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!button) return
    if (button.dataset.podTopic) {
      topic = button.dataset.podTopic as PodTopic
      paintTopic()
    } else if (button.id === 'pod-record') {
      if (finish) finishRecording()
      else void startRecording()
    } else if (button.id === 'pod-discard') {
      clearDraft()
      notice = undefined
      paintComposer()
    } else if (button.id === 'pod-save-voice' && draft) {
      void save({ ...newMessage(draft.lang), kind: 'voice', audio: draft.audio })
    }
  })
  page.addEventListener('submit', event => {
    event.preventDefault()
    const text = find<HTMLTextAreaElement>('#pod-question').value.trim()
    if (text) void save({ ...newMessage(lang), kind: 'text', text: text.slice(0, 300) })
  })
  page.addEventListener('change', event => {
    const select = event.target as HTMLSelectElement
    if (select.id !== 'pod-language') return
    const text = find<HTMLTextAreaElement>('#pod-question').value
    lang = preferredLanguage = select.value as Language
    pauseAudio()
    render(text)
    find('#pod-language').focus()
  })
  page.addEventListener('play', event => {
    if (event.target instanceof HTMLAudioElement) pauseAudio(recording ? undefined : event.target)
  }, true)

  render()
  void loadPodMessages().then(stored => {
    if (closed) return
    messages = stored
    loading = false
    paintMessages()
    paintComposer()
  })

  return () => {
    closed = true
    window.clearTimeout(timer)
    recording?.abort()
    pauseAudio()
    clearDraft()
    for (const url of messageUrls.values()) URL.revokeObjectURL(url)
  }
}
