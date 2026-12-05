import './twinlab.css'
import { languages } from './data'
import type { Language } from './data'
import { icon } from './icons'
import { applyInvestigationAction, investigationFeedback } from './experiments/investigation.ts'
import type { Investigation, InvestigationAction } from './experiments/investigation.ts'
import { summarizeTrials } from './experiments/pendulum.ts'
import { twinCopy } from './twinlab-copy'
import { entryId, freshLog, openJournal, restore, StaleJournalError } from './twinlab-journal'

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
const activeLogKey = 'kanya-lab-twinlab-active-run'

let preferredLanguage: Language | undefined

export function twinLabPage() {
  return '<div class="container inner-page twinlab-page"></div>'
}

export function bindTwinLab(root: HTMLElement, defaultLanguage: Language) {
  const page = root.querySelector<HTMLElement>('.twinlab-page')!
  const copy = twinCopy[preferredLanguage ?? defaultLanguage]
  const heading = document.createElement('h1')
  heading.textContent = copy.title
  heading.tabIndex = -1
  const status = document.createElement('p')
  status.textContent = copy.openingJournal
  page.append(heading, status)
  page.setAttribute('aria-busy', 'true')
  let disposed = false
  let cleanup: (() => void) | undefined
  void openJournal().then(journal => {
    if (disposed) {
      journal.close()
      return
    }
    const hadFocus = document.activeElement === heading
    page.removeAttribute('aria-busy')
    cleanup = renderTwinLab(page, defaultLanguage, journal)
    if (hadFocus) page.querySelector('h1')?.focus({ preventScroll: true })
  })
  return () => {
    disposed = true
    cleanup?.()
  }
}

function renderTwinLab(page: HTMLElement, defaultLanguage: Language, journal: Awaited<ReturnType<typeof openJournal>>) {
  let notebook = journal.notebook
  let log = notebook.current
  try {
    const activeId = sessionStorage.getItem(activeLogKey)
    log = notebook.earlier.find(past => past.id === activeId) ?? log
  } catch { /* The journal still works without a tab-local selection. */ }
  let run = restore(log)
  let lang = preferredLanguage ?? defaultLanguage
  let length = run.predictions.at(-1)?.configuration.length.value ?? 60
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let playingFrame = 0
  let saving = false
  let disposed = false
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => page.querySelector<T>(selector)!

  function rememberRun() {
    try { sessionStorage.setItem(activeLogKey, log.id) }
    catch { /* The saved notebook can still be opened without a tab-local selection. */ }
  }

  async function change(actions: InvestigationAction[], newLog?: ReturnType<typeof freshLog>) {
    if (saving) return
    const base = newLog ?? log
    let next = newLog ? restore(newLog) : run
    for (const action of actions) {
      const applied = applyInvestigationAction(next, action)
      if (!applied.ok) {
        find('#twin-error').textContent = twinCopy[lang].invalid
        return
      }
      next = applied.value
    }
    const updated = { ...base, actions: [...base.actions, ...actions] }
    saving = true
    page.setAttribute('aria-busy', 'true')
    try {
      notebook = await journal.save(updated, newLog ? null : base.actions.length)
      log = updated
      run = next
      if (!disposed) {
        rememberRun()
        paint(true)
      }
    } catch (error) {
      if (!disposed) find('#twin-error').textContent = error instanceof StaleJournalError
        ? twinCopy[lang].staleJournal : twinCopy[lang].journalWriteFailed
    } finally {
      saving = false
      page.removeAttribute('aria-busy')
    }
  }

  const number = (value: number, digits = 2) => new Intl.NumberFormat(lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN', {
    maximumFractionDigits: digits,
  }).format(value)
  const confidence = (value: number | null) => value === null ? twinCopy[lang].noDeviation : `${number(value)}%`

  function studio() {
    const t = twinCopy[lang]
    const feedback = investigationFeedback(run)
    return `<section class="twin-studio" aria-label="${t.scene}">
      <div class="twin-studio-head"><span>${icon('flask', 17)} ${t.scene}</span><small>${t.virtualModel}</small></div>
      <svg class="twin-svg" viewBox="0 0 500 290" aria-hidden="true">
        <defs><pattern id="twin-dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#3d594c"/></pattern></defs>
        <rect width="500" height="290" fill="url(#twin-dots)"/>
        <path d="M250 53v212 M201 62a52 52 0 0 1 98 0" class="twin-guide"/>
        <path d="M228 37h44m-36 0 8-12m7 12 8-12m7 12 8-12" class="twin-mount"/>
        <circle cx="250" cy="52" r="7" class="twin-pin"/>
        <g id="twin-arm" transform="rotate(8 250 52)">
          <line x1="250" y1="52" x2="250" y2="168" id="twin-string"/>
          <g id="twin-bob" transform="translate(250 168)"><circle r="17"/><circle cx="-5" cy="-5" r="3" fill="#ffe7b0" stroke="none"/></g>
        </g>
      </svg>
      <div class="twin-controls">
        <div class="twin-length"><label for="twin-length">${t.length} <output id="twin-length-value">${number(length, 0)} cm</output></label>
          <input type="range" id="twin-length" min="20" max="120" step="1" value="${length}" ${feedback ? 'disabled' : ''}></div>
        ${feedback ? `<button class="button twin-motion" type="button" data-action="motion">${paused ? t.play : t.pause}</button>` : ''}
      </div>
      <div class="twin-studio-foot">${feedback ? `<strong>${t.theory} <span>${number(feedback.theoreticalPeriodSeconds, 3)} ${t.seconds}</span></strong><small>T = 2π√(L/g) · ${t.model}</small>` : `<span>${t.held}</span>`}</div>
    </section>`
  }

  function task() {
    const t = twinCopy[lang]
    const active = run.predictions.find(item => item.id === run.activePredictionId)
    const feedback = investigationFeedback(run)
    const summary = feedback?.summaries[0]
    const button = (action: string, label: string, kind = 'primary') => `<button class="button ${kind}" type="button" data-action="${action}">${label}</button>`
    if (run.stage === 'prediction') return `
      <h2 id="twin-task-heading" tabindex="-1">${t.predict}</h2><p>${t.cycle}</p>
      <form data-action="prediction"><label class="field">${t.predictionLabel}<input name="prediction" type="number" min="0" step="any" inputmode="decimal" placeholder="1.5" required></label>
      <button class="button primary" type="submit">${t.savePrediction}</button></form>`
    if (run.stage === 'virtual-investigation' || run.stage === 'physical-experiment') return `
      <h2 id="twin-task-heading" tabindex="-1">${t.physical}</h2><ol class="twin-steps">${t.setup.map(step => `<li>${step}</li>`).join('')}</ol>
      ${button('measure', t.ready)}`
    if (run.stage === 'measurement') return `
      <h2 id="twin-task-heading" tabindex="-1">${t.measure}</h2><p>${t.length} <strong>${number(length)} cm</strong> · ${t.physicalReport}</p>
      <form data-action="trial">
        <label class="field">${t.elapsed}<input name="elapsed" type="number" min="0" step="any" inputmode="decimal" required></label>
        <label class="field">${t.count}<input name="count" type="number" min="1" step="1" inputmode="numeric" value="10" required></label>
        <button class="button primary" type="submit">${t.saveTrial}</button></form>
      <details class="twin-how"><summary>${t.physical}</summary><ol class="twin-steps">${t.setup.map(step => `<li>${step}</li>`).join('')}</ol></details>`
    if (run.stage === 'reflection') return `<h2 id="twin-task-heading" tabindex="-1">${t.reflect}</h2>
      <form data-action="reflection"><label class="field">${t.reflection}<textarea name="reflection" rows="3" maxlength="500" required></textarea></label><button class="button primary" type="submit">${t.saveReflection}</button></form>`
    if (run.stage === 'revision') return `<h2 id="twin-task-heading" tabindex="-1">${t.revise}</h2>
      <form data-action="revision"><label class="field">${t.revision}<input name="prediction" type="number" min="0" step="any" inputmode="decimal" value="${active?.prediction.periodSeconds ?? ''}" required></label>
      <button class="button primary" type="submit">${t.finish}</button></form>`
    if (!summary || !active) return ''
    const complete = run.stage === 'completion'
    const spread = summary.sampleStandardDeviationSeconds
    const hint = spread !== null && spread / summary.meanPeriodSeconds > .05 ? t.hintSpread
      : (summary.comparison.percentageDeviation ?? Infinity) >= 10 ? t.hintLarge : t.hintSmall
    return `<h2 id="twin-task-heading" tabindex="-1">${complete ? t.complete : t.compare}</h2>
      <div class="twin-results">
        <div><span>${t.guess}</span><strong>${number(active.prediction.periodSeconds, 3)} ${t.seconds}</strong></div>
        <div><span>${t.theory}</span><strong>${number(summary.comparison.theoreticalPeriodSeconds, 3)} ${t.seconds}</strong></div>
        <div><span>${t.observed}</span><strong>${number(summary.meanPeriodSeconds, 3)} ${t.seconds}</strong></div>
        <div><span>${t.deviation}</span><strong>${confidence(summary.comparison.percentageDeviation)}</strong></div>
      </div>
      <p>${number(summary.count, 0)} ${t.trials}${spread === null ? '' : ` · ${t.spread} ${number(spread, 3)} ${t.seconds}`}</p>
      <div class="twin-tip">${icon('light', 19)}<div><strong>${t.hints}</strong><p>${hint}</p></div></div>
      <div class="twin-actions">${complete ? button('new', t.newRun)
        : `${button('repeat-trials', t.addTrial)}${button('begin-condition', t.changeLength, 'secondary')}${button('reflect', t.reflect, 'secondary')}`}</div>`
  }

  function journalRows(state: Investigation) {
    const t = twinCopy[lang]
    return [
      ...state.predictions.map(item => ({ at: item.atMs, row: `<li id="evidence-${escape(item.id)}" tabindex="-1"><span>${t.predictionEntry}</span><strong>${number(item.configuration.lengthMetres * 100)} cm · ${number(item.prediction.periodSeconds, 3)} ${t.seconds}</strong></li>` })),
      ...state.trials.map((item, index) => ({ at: item.recordedAtMs, row: `<li id="evidence-${escape(item.id)}" tabindex="-1"><span>${t.trial} ${index + 1} · ${t.physicalReport}</span><strong>${number(item.configuration.lengthMetres * 100)} cm · ${number(item.observation.elapsedSeconds, 3)} ${t.seconds} / ${number(item.observation.oscillations, 0)} → ${number(item.observation.periodSeconds, 3)} ${t.seconds}</strong></li>` })),
      ...state.reflections.map(item => ({ at: item.atMs, row: `<li id="evidence-${escape(item.id)}" tabindex="-1"><span>${t.reflectionEntry}</span><strong>${escape(item.text)}</strong></li>` })),
      ...state.revisions.map(item => ({ at: item.atMs, row: `<li id="evidence-${escape(item.id)}" tabindex="-1"><span>${t.revisionEntry}</span><strong>${number(item.prediction.periodSeconds, 3)} ${t.seconds}</strong></li>` })),
    ].sort((a, b) => a.at - b.at).map(entry => entry.row).join('')
  }

  function records() {
    const t = twinCopy[lang]
    const repeated = summarizeTrials(run.trials).find(group => group.count > 1)?.trialIds.at(-1)
    const evidence = [run.predictions.at(-1)?.id, repeated, run.trials.at(-1)?.id, run.revisions.at(-1)?.id]
    const current = journalRows(run)
    const earlier = [...notebook.earlier, notebook.current].filter(past => past.id !== log.id)
    return `<div class="twin-records">
      <section class="panel twin-panel"><h2>${t.journal}</h2>
        ${current ? `<ol class="twin-log" id="twin-journal">${current}</ol>` : `<p>${t.blankJournal}</p>`}
        ${earlier.length ? `<details class="twin-how"><summary>${t.earlier} · ${earlier.length}</summary><ol class="twin-log">${earlier.map(past => journalRows(restore(past))).join('')}</ol></details>` : ''}
      </section>
      <section class="panel twin-panel"><h2>${t.evidence}</h2><ul class="twin-skills">
        ${t.skills.map((skill, index) => evidence[index]
          ? `<li><button type="button" class="text-button" data-evidence="${escape(evidence[index]!)}">${icon('check', 17)} ${skill}</button></li>`
          : `<li><span>${skill}</span><small>${t.pending}</small></li>`).join('')}
      </ul></section></div>`
  }

  function animate() {
    cancelAnimationFrame(playingFrame)
    const arm = page.querySelector<SVGGElement>('#twin-arm')!
    const feedback = investigationFeedback(run)
    const period = feedback?.theoreticalPeriodSeconds
    const renderAngle = (angle: number) => arm.setAttribute('transform', `rotate(${angle} 250 52)`)
    if (!period || paused) { renderAngle(8); return }
    const start = performance.now()
    const frame = (now: number) => {
      renderAngle(8 * Math.cos(((now - start) / 1000 / period) * Math.PI * 2))
      playingFrame = requestAnimationFrame(frame)
    }
    playingFrame = requestAnimationFrame(frame)
  }

  function renderLength() {
    const bottom = 114 + ((length - 20) / 100) * 132
    find('#twin-length-value').textContent = `${number(length, 0)} cm`
    page.querySelector('#twin-string')?.setAttribute('y2', String(bottom))
    page.querySelector('#twin-bob')?.setAttribute('transform', `translate(250 ${bottom})`)
  }

  function paint(focus = false) {
    const t = twinCopy[lang]
    const stage = run.stage === 'prediction' ? 0 : run.stage === 'virtual-investigation' ? 1
      : run.stage === 'physical-experiment' || run.stage === 'measurement' ? 2 : 3
    page.lang = lang
    page.innerHTML = `
      <div class="twin-heading"><div class="section-heading"><div class="section-label">${icon('flask', 17)} TwinLab</div>
        <h1 tabindex="-1">${t.title}</h1><p>${t.intro}</p></div>
        <label class="field twin-language">${t.language}<span class="select-wrap"><select id="twin-language">
          ${Object.entries(languages).map(([key, label]) => `<option value="${key}" ${key === lang ? 'selected' : ''}>${label}</option>`).join('')}
        </select>${icon('chevron', 17)}</span></label>
      </div>
      <ol class="twin-progress">${t.stages.map((label, index) => `<li ${index === stage ? 'aria-current="step"' : ''}><span>${index < stage ? icon('check', 15) : index + 1}</span>${label}</li>`).join('')}</ol>
      <div class="twin-layout">${studio()}<section class="panel twin-panel twin-task">${task()}<p id="twin-error" role="alert"></p></section></div>
      ${records()}
      <p class="twin-storage">${icon('offline', 16)} ${journal.persistent ? t.dataSaved : t.savingUnavailable}</p>`
    renderLength()
    animate()
    if (focus) page.querySelector<HTMLElement>('#twin-task-heading')?.focus({ preventScroll: true })
  }

  const instant = () => Math.max(Date.now(), run.updatedAtMs)
  page.addEventListener('input', event => {
    if (event.target instanceof HTMLInputElement && event.target.id === 'twin-length') {
      length = event.target.valueAsNumber
      renderLength()
    }
  })
  page.addEventListener('change', event => {
    if (event.target instanceof HTMLSelectElement && event.target.id === 'twin-language') {
      if (saving) {
        event.target.value = lang
        return
      }
      lang = preferredLanguage = event.target.value as Language
      paint()
      find('#twin-language').focus()
    }
  })
  page.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!button) return
    const atMs = instant()
    const advance = { type: 'advance', atMs } as const
    if (button.dataset.evidence) {
      const target = document.getElementById(`evidence-${button.dataset.evidence}`)
      target?.focus()
      return
    }
    switch (button.dataset.action) {
      case 'motion':
        paused = !paused
        button.textContent = paused ? twinCopy[lang].play : twinCopy[lang].pause
        animate()
        break
      case 'measure': change(run.stage === 'physical-experiment' ? [advance] : [advance, advance]); break
      case 'begin-condition': change([{ type: 'begin-condition', atMs }]); break
      case 'repeat-trials': change([{ type: 'repeat-trials', atMs }]); break
      case 'reflect': change([advance]); break
      case 'new': change([], freshLog()); break
    }
  })
  page.addEventListener('submit', event => {
    if (!(event.target instanceof HTMLFormElement)) return
    event.preventDefault()
    const form = new FormData(event.target)
    const atMs = instant()
    const entry = { id: entryId(), atMs }
    const prediction = { periodSeconds: Number(form.get('prediction')) }
    switch (event.target.dataset.action) {
      case 'prediction': change([{ type: 'record-prediction', ...entry, configuration: { length: { value: length, unit: 'cm' } }, prediction }]); break
      case 'trial': change([{
        type: 'record-trial', ...entry, measuredAtMs: atMs,
        observation: { elapsed: { value: Number(form.get('elapsed')), unit: 's' }, oscillations: Number(form.get('count')) },
        provenance: { channel: 'smartphone', method: 'stopwatch' },
      }, { type: 'advance', atMs }]); break
      case 'reflection': change([{ type: 'record-reflection', ...entry, text: String(form.get('reflection') ?? '') }]); break
      case 'revision': change([{
        type: 'record-revision', ...entry, prediction,
        evidenceTrialIds: run.trials.filter(trial => trial.predictionId === run.activePredictionId).map(trial => trial.id),
      }, { type: 'advance', atMs }]); break
    }
  })

  rememberRun()
  paint()
  return () => {
    disposed = true
    cancelAnimationFrame(playingFrame)
    journal.close()
  }
}
