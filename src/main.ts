import './style.css'
import { budgets, connections, createPathway, interests, labText, languages, resources, sample } from './data'
import type { Interest, Language, Profile } from './data'
import { icon } from './icons'
import { bindPhone, phonePage } from './phone'
import { assistantMarkup, bindAssistant, voiceButton } from './voice-assistant'
import { bindDailyLab, dailyPage, missionCareerMarkup } from './daily-lab'
import { bindDidiPods, didiPodsPage } from './didi-pods'
import { bindTwinLab, twinLabPage } from './twinlab'

const views = {
  home: { label: 'Home', icon: 'home' },
  twinlab: { label: 'TwinLab', icon: 'flask' },
  phone: { label: 'Basic Phone', icon: 'phone' },
  profile: { label: 'Student Profile', icon: 'user' },
  daily: { label: 'Daily STEM Lab', icon: 'leaf' },
  lab: { label: 'Pocket Lab', icon: 'flask' },
  roadmap: { label: 'Roadmap', icon: 'route' },
  pods: { label: 'Didi-Pods', icon: 'users' },
}
type View = keyof typeof views

const base = import.meta.env.BASE_URL
const storageKey = 'stembridge-profile-v1'

function loadProfile(): Profile {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Profile | null
    if (saved && ['8', '9', '10', '11', '12'].includes(saved.grade) && Object.hasOwn(languages, saved.language)
      && Object.hasOwn(connections, saved.connection) && Object.hasOwn(budgets, saved.budget)
      && Array.isArray(saved.interests) && saved.interests.length > 0 && saved.interests.every(key => Object.hasOwn(interests, key))
      && Array.isArray(saved.resources) && saved.resources.every(key => Object.hasOwn(resources, key))) return saved
  } catch { /* The sample is available when storage is unavailable. */ }
  return sample
}

let profile = loadProfile()
let language: Language = profile === sample ? 'en' : profile.language
let voltage = 3
let isClosed = false

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <a class="skip-link" href="#content">Skip to content</a>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="#home" aria-label="KANYA_LAB home"><span class="brand-mark">${icon('bridge', 23)}</span>KANYA<span>_LAB</span></a>
      <nav aria-label="Main navigation">${Object.entries(views).map(([key, item]) => `<a href="#${key}" data-nav="${key}">${icon(item.icon, 17)}<span>${item.label}</span></a>`).join('')}</nav>
      <span class="prototype"><span></span> IEEE Competition Prototype</span>
    </div>
  </header>
  <main id="content"></main>
  <footer class="site-footer"><div class="container footer-inner"><span>KANYA_LAB <span class="footer-dot">·</span> IEEE competition concept</span><span>Built for learners in rural India</span></div></footer>
  ${assistantMarkup()}
`
const content = document.querySelector<HTMLElement>('#content')!
const assistant = bindAssistant(document.querySelector<HTMLDialogElement>('#voice-dialog')!)

function smartphoneVoice() {
  return `<div class="smartphone-voice">${voiceButton()}</div>`
}

function homePage() {
  return `
    <div class="container home-page">
      <section class="hero" aria-labelledby="hero-heading">
        <div class="hero-copy">
          <div class="hero-eyebrow"><span></span> STEM EDUCATION FOR GIRLS AND WOMEN IN RURAL INDIA</div>
          <h1 id="hero-heading">Turning everyday life<br class="hero-break"> into a <em>STEM laboratory.</em></h1>
          <p>Predict how a pendulum will swing, test a virtual model, then compare it with your own measurements using a string and a small weight.</p>
          <div class="hero-actions">
            <a class="button primary" href="#twinlab">${icon('flask', 18)} Start the TwinLab experiment</a>
            <a class="button lens-launch" href="${base}lens.html">${icon('lens', 18)} Open KANYA Lens (AR)</a>
            <a class="button secondary" href="#phone">${icon('phone', 18)} Try Basic Phone Mode</a>
            <a class="button secondary" href="#profile">Start the demo</a>
          </div>
          <div class="hero-benefits">
            <span>${icon('offline', 17)} Offline-first</span><span>${icon('globe', 17)} English, ಕನ್ನಡ, हिन्दी</span>
          </div>
        </div>
        <figure class="hero-figure">
          <img src="${base}asha-lab.jpg" width="1400" height="933" alt="Illustrative portrait of a schoolgirl connecting wires to a small lamp in a Karnataka school veranda." fetchpriority="high">
          <figcaption>
            <span class="caption-mark">${icon('pin', 18)}</span>
            <span><strong>Meet Asha</strong><small>Class 10 · Rural Karnataka · Fictional student</small></span>
          </figcaption>
        </figure>
      </section>
      <section class="journey lens-spotlight" aria-labelledby="lens-heading">
        <div class="lens-banner">
          <div class="lens-banner-copy">
            <span class="lens-badge">${icon('lens', 16)} AR SCIENTIFIC DISCOVERY · PENDULUM VISION</span>
            <h2 id="lens-heading">KANYA Lens: Investigate physics through your camera</h2>
            <p>Overlay a live scientific protractor on a real pendulum or manipulate an AR pendulum using touch or hand pinch gestures, then compare observed periods with T = 2π√(L/g).</p>
          </div>
          <a class="button lens-banner-cta" href="${base}lens.html">${icon('lens', 18)} Launch KANYA Lens</a>
        </div>
      </section>
      <section class="journey access-modes" aria-labelledby="access-heading">
        <div class="journey-heading"><h2 id="access-heading">Two ways to learn</h2></div>
        <div class="access-grid">
          ${feature('phone', 'phone', 'mint', 'Basic Phone Mode', 'Simulate a call and solve the missions by keypad or voice in Kannada, English or Hindi.')}
          ${feature('profile', 'smartphone', 'sand', 'Smartphone Mode', 'Solve everyday challenges, experiment in Pocket Lab, and build a career roadmap around your interests.')}
        </div>
        <div class="survey-note">
          <p>Among rural women in India aged 15 and older, <strong>76.3%</strong> had used a mobile phone in the previous three months and <strong>48.4%</strong> owned one.</p>
          <a href="https://mospi.gov.in/sites/default/files/press_release/Final_press%20release_CMS_T.pdf#page=5" target="_blank" rel="noopener">MoSPI · CMS Telecom 2025</a>
        </div>
      </section>
      <section class="journey" aria-labelledby="journey-heading">
        <div class="journey-heading"><h2 id="journey-heading">From curiosity to a career.</h2></div>
        <div class="feature-grid">
          ${feature('profile', 'user', 'mint', 'Student Profile', 'Build a learning pathway around your interests and what you have access to.')}
          ${feature('daily', 'leaf', 'mint', 'Daily STEM Lab', 'Solve everyday engineering challenges and track the skills you practise.')}
          ${feature('lab', 'flask', 'sand', 'Pocket STEM Lab', 'Close a circuit, change the voltage and watch a virtual lamp light up.')}
          ${feature('roadmap', 'route', 'lilac', 'Career Roadmap', 'See how school, practical skills and further study can lead to STEM careers.')}
        </div>
      </section>
    </div>`
}

function feature(view: View, symbol: string, color: string, title: string, description: string) {
  return `<a class="feature-card" href="#${view}">
    <span class="tile-icon ${color}">${icon(symbol, 23)}</span>
    <span><strong>${title}</strong><span>${description}</span></span>
  </a>`
}

function options(labels: Record<string, string>, selected: string) {
  return Object.entries(labels).map(([key, text]) => `<option value="${key}"${key === selected ? ' selected' : ''}>${text}</option>`).join('')
}

function select(name: string, label: string, labels: Record<string, string>, selected: string) {
  return `<label class="field"><span>${label}</span><span class="select-wrap"><select name="${name}">${options(labels, selected)}</select>${icon('chevron', 17)}</span></label>`
}

function sectionHeader(symbol: string, label: string, title: string, text: string, lang = 'en') {
  return `<div class="section-heading">
    <div class="section-label">${icon(symbol, 17)} ${label}</div>
    <h1 tabindex="-1" lang="${lang}">${title}</h1>
    <p lang="${lang}">${text}</p>
  </div>`
}

function profilePage() {
  return `<div class="container inner-page">
    ${sectionHeader('user', 'Student Profile', 'A pathway that fits your life', 'Adjust Asha’s sample profile to see how the suggested pathway changes.')}
    ${smartphoneVoice()}
    <div class="profile-layout">
      <form class="panel profile-form" id="profile-form">
        <div class="form-grid">
          ${select('grade', 'Current class', { 8: 'Class 8', 9: 'Class 9', 10: 'Class 10', 11: 'Class 11 / PUC I', 12: 'Class 12 / PUC II' }, profile.grade)}
          ${select('language', 'Preferred lab language', languages, profile.language)}
        </div>
        <fieldset class="interests-field">
          <legend>What are you curious about?</legend>
          <div class="interests-grid">
            ${Object.entries(interests).map(([key, item]) => `<label class="interest"><input type="checkbox" name="interests" value="${key}" ${profile.interests.includes(key as Interest) ? 'checked' : ''}><span class="interest-content">${icon(item.icon, 19)} ${item.label}</span></label>`).join('')}
          </div>
          <p class="field-error" id="interest-error" role="alert" hidden>Choose at least one interest to generate a pathway.</p>
        </fieldset>
        <div class="form-grid">
          ${select('connection', 'Internet access', connections, profile.connection)}
          ${select('budget', 'Budget for further study', budgets, profile.budget)}
        </div>
        <fieldset>
          <legend>Resources you can use</legend>
          <div class="resources-grid">
            ${Object.entries(resources).map(([key, label]) => `<label class="checkbox-label"><input type="checkbox" name="resources" value="${key}" ${profile.resources.includes(key as keyof typeof resources) ? 'checked' : ''}> ${label}</label>`).join('')}
          </div>
        </fieldset>
        <div class="form-actions">
          <button type="submit" class="button primary">${icon('sparkle', 18)} Generate my pathway</button>
          <button type="button" class="text-button" id="sample-reset">Restore sample</button>
        </div>
      </form>
      <aside class="student-card panel">
        <img src="${base}asha-lab.jpg" width="1400" height="933" alt="" />
        <div class="student-copy">
          <span class="detail-label">Fictional student</span>
          <h2>Asha</h2>
          <p class="location">${icon('pin', 16)} Rural Karnataka</p>
          <p>Asha is in Class 10. She wants to know how solar lamps work and practises whenever she can borrow a family phone.</p>
          <p class="prototype-note">${icon('sparkle', 18)} <span>Pathway suggestions are simulated for this prototype and generated on this device.</span></p>
        </div>
      </aside>
    </div>
  </div>`
}

function labPage() {
  const t = labText[language]
  return `<div class="container inner-page lab-page">
    <div class="lab-heading">
      ${sectionHeader('flask', 'Pocket STEM Lab / Electricity', t.title, t.intro, language)}
      <label class="lab-language"><span>${icon('globe', 19)} Lab language</span><span class="select-wrap"><select id="lab-language">${options(languages, language)}</select>${icon('chevron', 17)}</span></label>
    </div>
    <div class="lab-layout" lang="${language}">
      <section class="panel circuit-panel">
        <div class="workspace-bar"><h2>${t.workspace}</h2><span class="circuit-status" id="circuit-status"></span></div>
        <div class="circuit-scene" id="circuit-scene">
          <svg viewBox="0 0 560 315" class="circuit-svg" aria-hidden="true">
            <defs>
              <radialGradient id="lamp-glow"><stop stop-color="#ffdb76" stop-opacity=".85"/><stop offset="1" stop-color="#ffdb76" stop-opacity="0"/></radialGradient>
            </defs>
            <path class="circuit-wire" d="M111 121V79q0-12 12-12h115m65 0h115q12 0 12 12v38m0 81v44q0 12-12 12H123q-12 0-12-12v-44"/>
            <path class="circuit-flow" d="M111 117V79q0-12 12-12h295q12 0 12 12v39m0 82v42q0 12-12 12H123q-12 0-12-12v-41"/>
            <rect class="battery-top" x="101" y="111" width="20" height="12" rx="3"/>
            <rect class="battery-shell" x="88" y="121" width="46" height="80" rx="8"/>
            <path class="battery-cap" d="M89 147v-18q0-7 7-7h30q7 0 7 7v18z"/>
            <path class="battery-sign" d="M111 155v16m-8-8h16m-15 23h14"/>
            <text class="circuit-label" x="111" y="284">${t.battery}</text>
            <circle class="lamp-aura" cx="430" cy="158" r="105" fill="url(#lamp-glow)"/>
            <circle class="lamp-glass" cx="430" cy="158" r="41"/>
            <path class="lamp-filament" d="m410 179 11-19 9 13 9-13 11 19m-20-34v-7m-15 12-5-5m35 5 5-5"/>
            <text class="circuit-label" x="430" y="284">${t.lamp}</text>
            <line class="switch-arm" x1="238" y1="67" x2="298" y2="41"/>
            <circle class="switch-contact" cx="238" cy="67" r="6"/><circle class="switch-contact" cx="303" cy="67" r="6"/>
            <text class="circuit-label" x="270" y="108">${t.switch}</text>
          </svg>
          <button class="diagram-switch" type="button" aria-label="${t.toggle}" aria-pressed="false"></button>
        </div>
        <div class="circuit-readings" aria-live="polite" aria-atomic="true">
          <div><span>${t.current}</span><strong id="current"></strong></div>
          <div><span>${t.power}</span><strong id="power"></strong></div>
          <div><span>${t.lamp}</span><strong class="lamp-state" id="lamp-state"></strong></div>
        </div>
      </section>
      <div class="lab-sidebar">
        <section class="panel lab-controls">
          <h2>${t.controls}</h2>
          <div class="toggle-row"><span id="switch-label">${t.toggle}</span><button type="button" role="switch" aria-checked="false" aria-labelledby="switch-label" id="switch-toggle"><span></span></button></div>
          <div class="voltage-row"><label for="voltage">${t.voltage}</label><output for="voltage" id="voltage-output"></output></div>
          <input id="voltage" type="range" min="1" max="9" step="0.5" value="${voltage}">
          <div class="range-ticks" aria-hidden="true"><span>1 V</span><span>5 V</span><span>9 V</span></div>
          <button type="button" class="text-button reset-lab" id="reset-lab">${icon('reset', 17)} ${t.reset}</button>
        </section>
        <section class="observation">
          <span class="tile-icon sand">${icon('light', 22)}</span>
          <div><h2>${t.observe}</h2><p id="explanation"></p><p class="model-note">${t.model}</p><p class="lab-prompt">${t.try}</p></div>
        </section>
      </div>
    </div>
    <div class="page-actions voice-lab-actions">${voiceButton()}<a class="button secondary" href="#roadmap">${icon('route', 18)} Explore the career roadmap</a></div>
  </div>`
}

function updateLab() {
  const t = labText[language]
  const current = isClosed ? voltage / 12 : 0
  const power = voltage * current
  const scene = document.querySelector<HTMLElement>('#circuit-scene')!
  scene.classList.toggle('is-closed', isClosed)
  scene.style.setProperty('--brightness', String(Math.min(1, power / 4.5)))
  scene.style.setProperty('--flow-speed', `${(2.5 - (voltage - 1) * .19).toFixed(2)}s`)
  scene.querySelector('.switch-arm')!.setAttribute('x2', isClosed ? '303' : '298')
  scene.querySelector('.switch-arm')!.setAttribute('y2', isClosed ? '67' : '41')
  const status = document.querySelector('#circuit-status')!
  status.textContent = isClosed ? t.closed : t.open
  status.classList.toggle('activated', isClosed)
  document.querySelector('#switch-toggle')!.setAttribute('aria-checked', String(isClosed))
  document.querySelector('.diagram-switch')!.setAttribute('aria-pressed', String(isClosed))
  document.querySelector('#current')!.textContent = `${current.toFixed(2)} A`
  document.querySelector('#power')!.textContent = `${power.toFixed(2)} W`
  document.querySelector('#lamp-state')!.textContent = isClosed ? t.on : t.off
  document.querySelector('#voltage-output')!.textContent = `${voltage} V`
  document.querySelector('#explanation')!.textContent = isClosed ? t.closedExplanation : t.openExplanation
  const slider = document.querySelector<HTMLInputElement>('#voltage')!
  slider.value = String(voltage)
  slider.style.setProperty('--voltage-fill', `${(voltage - 1) / 8 * 100}%`)
  slider.setAttribute('aria-valuetext', `${voltage} V`)
}

function stage(symbol: string, period: string, title: string, text: string, extra = '') {
  return `<li class="stage"><span class="stage-icon">${icon(symbol, 20)}</span><div class="panel stage-card"><span class="detail-label">${period}</span><h3>${title}</h3><p>${text}</p>${extra}</div></li>`
}

function roadmapPage() {
  const pathway = createPathway(profile)
  const currentStage = Number(profile.grade) < 10 ? 'Build towards Class 10' : profile.grade === '10' ? 'Class 10 · Start here' : 'Class 10 foundations'
  const otherInterests = pathway.additional.map(key => interests[key].label).join(' · ')
  return `<div class="container inner-page roadmap-page">
    ${sectionHeader('route', 'Career Roadmap', 'Your path into STEM', 'Asha’s roadmap links school subjects, practical skills and further study to career options.')}
    ${smartphoneVoice()}
    <div class="roadmap-layout">
      <section>
        <div class="pathway-banner">
          <span class="tile-icon">${icon(interests[profile.interests[0]].icon, 23)}</span>
          <div><span class="detail-label">Suggested pathway · Simulated</span><h2>${pathway.title}</h2></div>
        </div>
        <ol class="timeline">
          ${stage('book', currentStage, 'Build a foundation', `${pathway.project} ${pathway.resourceAdvice}`)}
          ${stage('cap', Number(profile.grade) > 10 ? `Class ${profile.grade} · You are here` : 'After Class 10', 'Choose a study route', pathway.studies)}
          ${stage('flask', 'During further study', 'Develop practical skills', pathway.skill, '<p class="stage-extra">Keep notes, photos or sketches of your projects to show what you’ve learned.</p>')}
          ${stage('rupee', 'Before applying', 'Plan funding & scholarships', pathway.funding, `<details><summary>Scholarship search checklist</summary><ul><li>Ask your school about verified government and college aid.</li><li>Check eligibility, required documents and deadlines with the issuing institution.</li><li>Compare the costs left after any confirmed support.</li></ul></details>`)}
          ${stage('bag', 'Career exploration', 'Find roles to explore', 'Look at what people in each role do and which qualifications local employers ask for.', `<div class="career-tags">${pathway.careers.map(career => `<span>${career}</span>`).join('')}</div>`)}
        </ol>
      </section>
      <aside class="panel roadmap-aside">
        <span class="tile-icon mint">${icon('user', 22)}</span>
        <h2>Made for Asha</h2>
        <dl>
          <div><dt>Class</dt><dd>Class ${profile.grade}</dd></div>
          <div><dt>Lab language</dt><dd>${languages[profile.language]}</dd></div>
          <div><dt>Internet</dt><dd>${connections[profile.connection]}</dd></div>
          <div><dt>Resources</dt><dd>${profile.resources.length ? profile.resources.map(key => resources[key]).join(', ') : 'No equipment selected'}</dd></div>
          <div><dt>Budget</dt><dd>${budgets[profile.budget]}</dd></div>
          ${otherInterests ? `<div><dt>Also curious about</dt><dd>${otherInterests}</dd></div>` : ''}
        </dl>
        <p class="access-note">${icon('offline', 18)} <span>${pathway.accessAdvice}</span></p>
        <div class="aside-actions"><a class="button primary" href="#lab">Open the Pocket Lab</a><a class="text-button" href="#profile">Edit student profile</a></div>
        ${missionCareerMarkup()}
      </aside>
    </div>
  </div>`
}

function readView(): View {
  const hash = location.hash.slice(1)
  return Object.hasOwn(views, hash) ? hash as View : 'home'
}

let activeView = readView()
let disposeView: (() => void) | undefined
function render({ focus = false } = {}) {
  assistant.close()
  disposeView?.()
  disposeView = undefined
  const pages = { home: homePage, phone: phonePage, profile: profilePage, daily: dailyPage, lab: labPage, roadmap: roadmapPage, pods: didiPodsPage, twinlab: twinLabPage }
  content.innerHTML = pages[activeView]()
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-nav]')) {
    if (link.dataset.nav === activeView) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  document.title = activeView === 'home' ? 'KANYA_LAB — Turning everyday life into a STEM laboratory.' : `${views[activeView].label} · KANYA_LAB`

  if (activeView === 'profile') bindProfile()
  if (activeView === 'lab') bindLab()
  if (activeView === 'daily') bindDailyLab(content, language)
  if (activeView === 'twinlab') disposeView = bindTwinLab(content, language)
  if (activeView === 'pods') disposeView = bindDidiPods(content, language)
  if (activeView === 'phone') disposeView = bindPhone(content, lang => assistant.open(lang, 'phone'))
  else content.querySelector('[data-open-voice]')?.addEventListener('click', () => {
    assistant.open(activeView === 'lab' ? language : profile.language, 'smartphone', profile)
  })
  if (focus) {
    const heading = content.querySelector('h1')
    heading?.setAttribute('tabindex', '-1')
    heading?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }
}

function bindProfile() {
  const form = document.querySelector<HTMLFormElement>('#profile-form')!
  const error = form.querySelector<HTMLElement>('#interest-error')!
  form.addEventListener('change', () => { error.hidden = true })
  form.addEventListener('submit', event => {
    event.preventDefault()
    const data = new FormData(form)
    const choices = data.getAll('interests') as Interest[]
    if (!choices.length) {
      error.hidden = false
      form.querySelector<HTMLInputElement>('[name=interests]')?.focus()
      return
    }
    const primary = profile.interests.find(key => choices.includes(key))
    const selectedInterests = primary ? [primary, ...choices.filter(key => key !== primary)] : choices
    profile = {
      grade: data.get('grade') as Profile['grade'],
      interests: selectedInterests,
      language: data.get('language') as Language,
      connection: data.get('connection') as Profile['connection'],
      resources: data.getAll('resources') as Profile['resources'],
      budget: data.get('budget') as Profile['budget'],
    }
    language = profile.language
    try { localStorage.setItem(storageKey, JSON.stringify(profile)) } catch { /* Session state still works. */ }
    location.hash = 'roadmap'
  })
  document.querySelector('#sample-reset')!.addEventListener('click', () => {
    const restored = { ...sample, interests: [...sample.interests], resources: [...sample.resources] }
    for (const input of form.querySelectorAll<HTMLInputElement>('input[type=checkbox]')) {
      input.checked = input.name === 'interests' ? restored.interests.includes(input.value as Interest) : restored.resources.includes(input.value as keyof typeof resources)
    }
    for (const input of form.querySelectorAll<HTMLSelectElement>('select')) {
      input.value = restored[input.name as 'grade' | 'language' | 'connection' | 'budget']
    }
    error.hidden = true
  })
}

function bindLab() {
  const toggle = () => { isClosed = !isClosed; updateLab() }
  document.querySelector('#switch-toggle')!.addEventListener('click', toggle)
  document.querySelector('.diagram-switch')!.addEventListener('click', toggle)
  document.querySelector<HTMLInputElement>('#voltage')!.addEventListener('input', event => {
    voltage = Number((event.currentTarget as HTMLInputElement).value)
    updateLab()
  })
  document.querySelector('#reset-lab')!.addEventListener('click', () => {
    isClosed = false
    voltage = 3
    updateLab()
  })
  document.querySelector<HTMLSelectElement>('#lab-language')!.addEventListener('change', event => {
    language = (event.currentTarget as HTMLSelectElement).value as Language
    render()
    document.querySelector<HTMLSelectElement>('#lab-language')?.focus()
  })
  updateLab()
}

window.addEventListener('hashchange', () => {
  if (location.hash === '#content') return
  const view = readView()
  if (view === activeView) return
  activeView = view
  render({ focus: true })
})
document.querySelector('.skip-link')!.addEventListener('click', event => {
  event.preventDefault()
  const heading = content.querySelector('h1')
  heading?.setAttribute('tabindex', '-1')
  heading?.focus()
})
render()

const isNativeCapacitor = Boolean(
  (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
)
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeCapacitor) {
  navigator.serviceWorker.register(`${base}sw.js`).catch(() => {
    // The prototype still works while the local files are available.
  })
}
