import './daily-lab.css'
import { icon } from './icons'
import type { Language } from './data'
import { completedMissions, isCorrect, missionIds, missions, missionStyle, missionText, saveMission } from './missions'
import type { MissionId } from './missions'

const markedIcon = icon('check', 16)
let activeMission: MissionId = 'water'
let dailyLanguage: Language | undefined

export function dailyPage() {
  return `<div class="container inner-page daily-page">
    <div class="daily-heading">
      <div class="section-heading">
        <div class="section-label">${icon('flask', 17)} Hands-on learning</div>
        <h1 tabindex="-1">Daily STEM Lab</h1>
        <p>Use science to solve a problem you might meet at home.</p>
      </div>
      <label class="field daily-language"><span>Mission language</span><span class="select-wrap">
        <select id="mission-language"><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select>${icon('chevron', 17)}
      </span></label>
    </div>
    <div id="daily-missions"></div>
  </div>`
}

export function bindDailyLab(root: HTMLElement, preferred: Language) {
  const languageSelect = root.querySelector<HTMLSelectElement>('#mission-language')!
  const body = root.querySelector<HTMLElement>('#daily-missions')!
  let missed: number | undefined
  dailyLanguage ??= preferred
  languageSelect.value = dailyLanguage

  function paint(focus?: string) {
    const lang = dailyLanguage ?? preferred
    const translated = missions[lang]
    const text = missionText[lang]
    const mission = translated[activeMission]
    const style = missionStyle[activeMission]
    const progress = completedMissions()
    const solved = progress.includes(activeMission)
    body.lang = lang
    body.innerHTML = `
      <div class="mission-picker" role="group" aria-label="Choose a mission">
        ${missionIds.map(id => `<button type="button" class="panel mission-tile" data-mission="${id}" aria-pressed="${id === activeMission}">
          <span class="tile-icon ${missionStyle[id].color}">${icon(missionStyle[id].icon, 22)}</span>
          <span><strong>${translated[id].title}</strong><small>${translated[id].skill}</small></span>
          ${progress.includes(id) ? `<span class="mission-check" aria-label="${text.completed}">${markedIcon}</span>` : ''}
        </button>`).join('')}
      </div>
      <div class="daily-layout">
        <section class="panel mission-challenge">
          <div class="mission-title"><span class="tile-icon ${style.color}">${icon(style.icon, 22)}</span><h2 tabindex="-1">${mission.title}</h2></div>
          <p>${mission.problem}</p>
          <div class="mission-options" role="group" aria-label="Answer choices">
            ${mission.options.map((option, index) => `<button type="button" class="mission-option" data-option="${index}" ${solved ? 'disabled' : ''} data-result="${solved && isCorrect(activeMission, index) ? 'correct' : missed === index ? 'retry' : ''}"><span>${index + 1}</span>${option}</button>`).join('')}
          </div>
          ${solved ? `<div class="mission-feedback success" tabindex="-1" role="status">${markedIcon}<div><strong>${text.correct}</strong><p>${mission.explanation}</p></div></div>`
            : missed !== undefined ? `<div class="mission-feedback retry" role="status">${text.retry}</div>` : ''}
        </section>
        <aside class="panel mission-progress">
          <div class="detail-label">${text.progress}</div>
          <div class="mission-count"><strong>${progress.length}</strong><span> / ${missionIds.length}</span></div>
          <progress value="${progress.length}" max="${missionIds.length}" aria-label="${text.progress}"></progress>
          <ul>${missionIds.map(id => `<li><span class="skill-indicator ${progress.includes(id) ? 'done' : ''}">${progress.includes(id) ? markedIcon : icon(missionStyle[id].icon, 15)}</span><span>${translated[id].skill}</span></li>`).join('')}</ul>
          <div class="mission-career"><div class="detail-label">${text.career}</div><strong>${mission.career}</strong></div>
          <a href="#roadmap" class="button secondary" lang="en">${icon('route', 17)} View career roadmap</a>
        </aside>
      </div>`
    if (focus) body.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
  }

  body.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
    if (!button) return
    if (button.dataset.mission) {
      activeMission = button.dataset.mission as MissionId
      missed = undefined
      paint(`[data-mission="${activeMission}"]`)
    } else if (button.dataset.option !== undefined) {
      const index = Number(button.dataset.option)
      if (isCorrect(activeMission, index)) {
        missed = undefined
        saveMission(activeMission)
        paint('.mission-feedback')
      } else {
        missed = index
        paint(`[data-option="${index}"]`)
      }
    }
  })
  languageSelect.addEventListener('change', () => {
    dailyLanguage = languageSelect.value as Language
    paint()
  })
  paint()
}

export function missionCareerMarkup() {
  const progress = completedMissions()
  return `<section class="mission-roadmap">
    <h3>From Daily STEM Lab</h3>
    ${progress.length ? `<ul>${progress.map(id => `<li><strong>${missions.en[id].career}</strong><span>${missions.en[id].skill}</span></li>`).join('')}</ul>`
      : '<p>Complete a mission to add a skill and a career connection here.</p>'}
    <a href="#daily" class="text-button">Open Daily STEM Lab</a>
  </section>`
}
