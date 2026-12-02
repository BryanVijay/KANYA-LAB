import './lens.css'
import {
  GRAVITY_STANDARD,
  IDEAL_PENDULUM_LIMITATIONS,
  OscillationCycleDetector,
  angleFromVerticalDeg,
  cmToMeters,
  distancePx,
  equilibriumPoint,
  observedPeriod,
  percentageDeviation,
  smallAngleCorrectedPeriod,
  theoreticalFrequency,
  theoreticalPeriod,
} from './lens-physics'
import type { Point2D } from './lens-physics'
import {
  clearObservations,
  deleteObservation,
  loadObservations,
  saveObservation,
} from './lens-storage'
import type { ExperimentSourceMode, ObservationRecord, TimingMethod } from './lens-storage'
import { BobColorTracker } from './lens-tracker'
import type { TrackingFrameResult } from './lens-tracker'
import { PendulumSimulator } from './lens-simulator'
import { requestRearCamera, stopMediaStream } from './lens-camera'
import type { CameraStatus } from './lens-camera'

type ToolMode = 'pivot' | 'bob' | 'pick-color'
type MeasurementTab = 'manual' | 'auto'
type GuideTab = 'build' | 'investigate' | 'limits'

interface TrailSample {
  x: number
  y: number
  timeMs: number
}

interface AppState {
  sourceMode: ExperimentSourceMode
  cameraState: CameraStatus
  cameraMessage: string
  toolMode: ToolMode
  activeTab: MeasurementTab
  guideTab: GuideTab
  lengthCm: number
  pivot: Point2D | null
  bob: Point2D | null
  draggingTarget: 'pivot' | 'bob' | null
  // P0 Stopwatch & Manual Counter
  stopwatchRunning: boolean
  stopwatchStartPerfMs: number
  stopwatchAccumulatedMs: number
  manualOscillations: number
  // P1 Auto-Tracking
  autoTrackEnabled: boolean
  lastTracking: TrackingFrameResult
  trackedAngleDeg: number | null
  trail: TrailSample[]
  lastAnalysisPerfMs: number
  // Saved logbook
  observations: ObservationRecord[]
}

const root = document.querySelector<HTMLDivElement>('#lens-app')
if (!root) {
  throw new Error('Missing #lens-app container in lens.html')
}

root.innerHTML = `
<div class="lens-shell">
  <header class="lens-topbar">
    <div class="lens-brand-group">
      <a class="lens-exit-btn" id="exit-lens-btn" href="./" aria-label="Back to KANYA_LAB" title="Back to KANYA_LAB">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
      </a>
      <div class="lens-title-block">
        <div class="lens-brand-tag"><span class="pulse-dot"></span> KANYA_LAB · KANYA Lens</div>
        <div class="lens-specimen-name">#01 Pendulum Vision</div>
      </div>
    </div>
    <div class="lens-top-actions">
      <button type="button" class="hud-pill-btn" id="toggle-source-btn" title="Switch between live rear camera and virtual bench">
        <span id="source-btn-label">Camera</span>
      </button>
      <button type="button" class="hud-pill-btn" id="open-guide-btn">
        <span>Guide</span><span class="hide-xs">&amp; Limits</span>
      </button>
      <button type="button" class="hud-pill-btn" id="open-logbook-btn">
        <span>Log</span> (<span id="log-count-badge">0</span>)
      </button>
    </div>
  </header>

  <main class="lens-viewport" id="lens-viewport">
    <video class="lens-video" id="camera-video" playsinline muted autoplay></video>
    <canvas class="lens-sim-canvas" id="sim-canvas" hidden></canvas>
    <canvas class="lens-overlay-canvas" id="overlay-canvas"></canvas>

    <div class="ar-reticle-corners" aria-hidden="true">
      <span class="ar-corner tl"></span>
      <span class="ar-corner tr"></span>
      <span class="ar-corner bl"></span>
      <span class="ar-corner br"></span>
    </div>

    <div class="stage-hud-overlay">
      <div class="telemetry-strip">
        <div class="telemetry-chip" id="hud-calibration-chip">
          <span>Step:</span>
          <strong id="hud-step-label">Tap Pivot</strong>
        </div>
        <div class="telemetry-chip">
          <span>L:</span>
          <strong id="hud-length-label">50.0 cm (0.500 m)</strong>
        </div>
        <div class="telemetry-chip">
          <span>T<sub>th</sub>:</span>
          <strong id="hud-theory-label">1.419 s</strong>
        </div>
        <div class="telemetry-chip" id="hud-angle-chip" hidden>
          <span>θ:</span>
          <strong id="hud-angle-label">0.0°</strong>
        </div>
        <div class="telemetry-chip" id="hud-track-chip" hidden>
          <span class="color-swatch" id="hud-color-swatch"></span>
          <span>Track:</span>
          <strong id="hud-track-label">Pick Bob</strong>
        </div>
      </div>

      <div class="guidance-banner" id="camera-banner" hidden>
        <span id="camera-banner-text"></span>
        <div class="guidance-actions">
          <button type="button" class="mini-btn" id="retry-camera-btn">Retry Camera</button>
          <button type="button" class="mini-btn accent" id="use-sim-btn">Virtual Bench</button>
        </div>
      </div>
    </div>
  </main>

  <section class="lens-deck" aria-label="Pendulum measurement controls">
    <div class="deck-row">
      <div class="segmented" role="group" aria-label="Calibration tool">
        <button type="button" class="seg-btn active" id="tool-pivot-btn" data-tool="pivot">1. Pivot</button>
        <button type="button" class="seg-btn" id="tool-bob-btn" data-tool="bob">2. Bob</button>
        <button type="button" class="seg-btn" id="tab-manual-btn" data-tab="manual">Manual</button>
        <button type="button" class="seg-btn" id="tab-auto-btn" data-tab="auto">Auto-Track</button>
      </div>

      <div class="length-control">
        <label for="length-cm-input">Length L</label>
        <input id="length-cm-input" class="length-input" type="number" min="10" max="300" step="0.5" value="50" />
        <span class="unit-tag">cm</span>
        <div class="preset-row" aria-label="Length presets">
          <button type="button" class="preset-chip" data-cm="30">30</button>
          <button type="button" class="preset-chip active" data-cm="50">50</button>
          <button type="button" class="preset-chip" data-cm="80">80</button>
          <button type="button" class="preset-chip" data-cm="100">100</button>
        </div>
      </div>
    </div>

    <div class="measurement-grid">
      <!-- Left card: Manual Stopwatch OR P1 Auto-Tracker -->
      <div class="deck-card" id="manual-panel">
        <div class="card-header">
          <span>Stopwatch &amp; Swing Counter</span>
          <span class="source-tag real" id="manual-source-tag">Manual · Camera</span>
        </div>
        <div class="stopwatch-row">
          <div class="timer-readout" id="timer-readout">00.00 s</div>
          <div class="timer-buttons">
            <button type="button" class="action-btn primary" id="timer-toggle-btn">Start</button>
            <button type="button" class="action-btn secondary" id="timer-reset-btn">Reset</button>
          </div>
        </div>
        <div class="swing-row">
          <div class="swing-count-box">
            <strong id="swing-count-value">0</strong>
            <small>swings</small>
          </div>
          <button type="button" class="action-btn swing-btn" id="swing-plus-btn">+1 Oscillation</button>
          <button type="button" class="action-btn secondary" id="swing-minus-btn" aria-label="Subtract one oscillation">-1</button>
        </div>
      </div>

      <div class="deck-card" id="auto-panel" hidden>
        <div class="card-header">
          <span>Color Motion Tracker (P1)</span>
          <span class="source-tag real" id="auto-source-tag">Auto · Camera</span>
        </div>
        <div class="autotrack-stats">
          <div class="metric-box">
            <small>Confidence</small>
            <strong id="auto-confidence-val">0%</strong>
          </div>
          <div class="metric-box">
            <small>Auto Swings</small>
            <strong id="auto-cycles-val">0</strong>
          </div>
          <div class="metric-box observed">
            <small>Est. Period</small>
            <strong id="auto-period-val">—</strong>
          </div>
        </div>
        <div class="autotrack-controls">
          <button type="button" class="action-btn primary" id="pick-color-btn">Pick Bob Color</button>
          <button type="button" class="action-btn secondary" id="sample-bob-btn">Sample @ Bob</button>
          <button type="button" class="action-btn secondary" id="reset-auto-btn">Reset</button>
          <label class="tolerance-wrap">
            <span>Tol</span>
            <input type="range" id="hue-tolerance-slider" min="12" max="44" value="26" />
          </label>
        </div>
      </div>

      <!-- Right card: Scientific Comparison & Save -->
      <div class="deck-card">
        <div class="card-header">
          <span>T = 2π√(L/g) · g = 9.81 m/s²</span>
          <span class="source-tag theory" id="freq-tag">f = 0.70 Hz</span>
        </div>
        <div class="metrics-pair">
          <div class="metric-box theory">
            <small>Theoretical T<sub>th</sub></small>
            <strong id="compare-theory-val">1.419 s</strong>
          </div>
          <div class="metric-box observed">
            <small id="compare-observed-label">Observed T<sub>obs</sub></small>
            <strong id="compare-observed-val">—</strong>
          </div>
        </div>
        <div class="deviation-bar">
          <span id="deviation-summary">Time 5–10 swings for comparison</span>
          <span class="deviation-badge good" id="deviation-badge" hidden>0.0%</span>
        </div>
        <div class="deck-footer-actions">
          <button type="button" class="action-btn secondary" id="save-obs-btn" disabled>Save Trial</button>
          <button type="button" class="action-btn discover" id="complete-discovery-btn" disabled>Discover Law</button>
        </div>
      </div>
    </div>
  </section>
</div>

<!-- Build Guide & Ideal Model Limitations Dialog -->
<dialog class="lens-dialog" id="guide-dialog" aria-labelledby="guide-dialog-title">
  <div class="dialog-inner">
    <div class="dialog-header">
      <h2 id="guide-dialog-title">Pendulum Vision · Lab Guide</h2>
      <button type="button" class="dialog-close" data-close-dialog aria-label="Close guide">×</button>
    </div>
    <div class="dialog-body">
      <div class="guide-tabs" role="tablist">
        <button type="button" class="guide-tab active" data-guide-tab="build">1. Build Pendulum</button>
        <button type="button" class="guide-tab" data-guide-tab="investigate">2. Investigate</button>
        <button type="button" class="guide-tab" data-guide-tab="limits">3. Ideal Model Limits</button>
      </div>
      <div id="guide-tab-content"></div>
    </div>
  </div>
</dialog>

<!-- Local Lab Logbook Dialog -->
<dialog class="lens-dialog" id="logbook-dialog" aria-labelledby="logbook-dialog-title">
  <div class="dialog-inner">
    <div class="dialog-header">
      <h2 id="logbook-dialog-title">Saved Observations (Local)</h2>
      <button type="button" class="dialog-close" data-close-dialog aria-label="Close logbook">×</button>
    </div>
    <div class="dialog-body">
      <div id="logbook-insight" class="formula-callout" hidden></div>
      <div class="logbook-list" id="logbook-list"></div>
      <div class="deck-footer-actions">
        <button type="button" class="action-btn secondary" id="clear-logbook-btn">Clear Saved Data</button>
      </div>
    </div>
  </div>
</dialog>

<!-- P2 Discovery Completion Dialog -->
<dialog class="lens-dialog" id="discovery-dialog" aria-labelledby="discovery-dialog-title">
  <div class="dialog-inner">
    <div class="dialog-header">
      <h2 id="discovery-dialog-title">Scientific Discovery Logged</h2>
      <button type="button" class="dialog-close" data-close-dialog aria-label="Close discovery">×</button>
    </div>
    <div class="dialog-body" id="discovery-dialog-body"></div>
  </div>
</dialog>

<div class="toast-msg" id="lens-toast" hidden></div>
`

// DOM Elements
const videoEl = document.querySelector<HTMLVideoElement>('#camera-video')!
const simCanvas = document.querySelector<HTMLCanvasElement>('#sim-canvas')!
const simCtx = simCanvas.getContext('2d')!
const overlayCanvas = document.querySelector<HTMLCanvasElement>('#overlay-canvas')!
const overlayCtx = overlayCanvas.getContext('2d')!
const viewportEl = document.querySelector<HTMLElement>('#lens-viewport')!

const exitLensBtn = document.querySelector<HTMLAnchorElement>('#exit-lens-btn')!
const toggleSourceBtn = document.querySelector<HTMLButtonElement>('#toggle-source-btn')!
const sourceBtnLabel = document.querySelector<HTMLSpanElement>('#source-btn-label')!
const openGuideBtn = document.querySelector<HTMLButtonElement>('#open-guide-btn')!
const openLogbookBtn = document.querySelector<HTMLButtonElement>('#open-logbook-btn')!
const logCountBadge = document.querySelector<HTMLSpanElement>('#log-count-badge')!

const hudStepLabel = document.querySelector<HTMLElement>('#hud-step-label')!
const hudLengthLabel = document.querySelector<HTMLElement>('#hud-length-label')!
const hudTheoryLabel = document.querySelector<HTMLElement>('#hud-theory-label')!
const hudAngleChip = document.querySelector<HTMLElement>('#hud-angle-chip')!
const hudAngleLabel = document.querySelector<HTMLElement>('#hud-angle-label')!
const hudTrackChip = document.querySelector<HTMLElement>('#hud-track-chip')!
const hudColorSwatch = document.querySelector<HTMLElement>('#hud-color-swatch')!
const hudTrackLabel = document.querySelector<HTMLElement>('#hud-track-label')!

const cameraBanner = document.querySelector<HTMLElement>('#camera-banner')!
const cameraBannerText = document.querySelector<HTMLElement>('#camera-banner-text')!
const retryCameraBtn = document.querySelector<HTMLButtonElement>('#retry-camera-btn')!
const useSimBtn = document.querySelector<HTMLButtonElement>('#use-sim-btn')!

const toolPivotBtn = document.querySelector<HTMLButtonElement>('#tool-pivot-btn')!
const toolBobBtn = document.querySelector<HTMLButtonElement>('#tool-bob-btn')!
const tabManualBtn = document.querySelector<HTMLButtonElement>('#tab-manual-btn')!
const tabAutoBtn = document.querySelector<HTMLButtonElement>('#tab-auto-btn')!

const lengthCmInput = document.querySelector<HTMLInputElement>('#length-cm-input')!
const presetChips = Array.from(document.querySelectorAll<HTMLButtonElement>('.preset-chip'))

const manualPanel = document.querySelector<HTMLElement>('#manual-panel')!
const manualSourceTag = document.querySelector<HTMLElement>('#manual-source-tag')!
const timerReadout = document.querySelector<HTMLElement>('#timer-readout')!
const timerToggleBtn = document.querySelector<HTMLButtonElement>('#timer-toggle-btn')!
const timerResetBtn = document.querySelector<HTMLButtonElement>('#timer-reset-btn')!
const swingCountValue = document.querySelector<HTMLElement>('#swing-count-value')!
const swingPlusBtn = document.querySelector<HTMLButtonElement>('#swing-plus-btn')!
const swingMinusBtn = document.querySelector<HTMLButtonElement>('#swing-minus-btn')!

const autoPanel = document.querySelector<HTMLElement>('#auto-panel')!
const autoSourceTag = document.querySelector<HTMLElement>('#auto-source-tag')!
const autoConfidenceVal = document.querySelector<HTMLElement>('#auto-confidence-val')!
const autoCyclesVal = document.querySelector<HTMLElement>('#auto-cycles-val')!
const autoPeriodVal = document.querySelector<HTMLElement>('#auto-period-val')!
const pickColorBtn = document.querySelector<HTMLButtonElement>('#pick-color-btn')!
const sampleBobBtn = document.querySelector<HTMLButtonElement>('#sample-bob-btn')!
const resetAutoBtn = document.querySelector<HTMLButtonElement>('#reset-auto-btn')!
const hueToleranceSlider = document.querySelector<HTMLInputElement>('#hue-tolerance-slider')!

const freqTag = document.querySelector<HTMLElement>('#freq-tag')!
const compareTheoryVal = document.querySelector<HTMLElement>('#compare-theory-val')!
const compareObservedLabel = document.querySelector<HTMLElement>('#compare-observed-label')!
const compareObservedVal = document.querySelector<HTMLElement>('#compare-observed-val')!
const deviationSummary = document.querySelector<HTMLElement>('#deviation-summary')!
const deviationBadge = document.querySelector<HTMLElement>('#deviation-badge')!
const saveObsBtn = document.querySelector<HTMLButtonElement>('#save-obs-btn')!
const completeDiscoveryBtn = document.querySelector<HTMLButtonElement>('#complete-discovery-btn')!

const guideDialog = document.querySelector<HTMLDialogElement>('#guide-dialog')!
const guideTabContent = document.querySelector<HTMLElement>('#guide-tab-content')!
const logbookDialog = document.querySelector<HTMLDialogElement>('#logbook-dialog')!
const logbookList = document.querySelector<HTMLElement>('#logbook-list')!
const logbookInsight = document.querySelector<HTMLElement>('#logbook-insight')!
const clearLogbookBtn = document.querySelector<HTMLButtonElement>('#clear-logbook-btn')!
const discoveryDialog = document.querySelector<HTMLDialogElement>('#discovery-dialog')!
const discoveryDialogBody = document.querySelector<HTMLElement>('#discovery-dialog-body')!
const toastEl = document.querySelector<HTMLElement>('#lens-toast')!

const tracker = new BobColorTracker()
const cycleDetector = new OscillationCycleDetector()
const simulator = new PendulumSimulator()

let activeStream: MediaStream | null = null
let rafId: number | null = null
let lastFramePerfMs = performance.now()
let toastTimer: number | null = null
let cameraWaitTimer: number | null = null

const state: AppState = {
  sourceMode: 'camera',
  cameraState: 'starting',
  cameraMessage: '',
  toolMode: 'pivot',
  activeTab: 'manual',
  guideTab: 'build',
  lengthCm: 50,
  pivot: null,
  bob: null,
  draggingTarget: null,
  stopwatchRunning: false,
  stopwatchStartPerfMs: 0,
  stopwatchAccumulatedMs: 0,
  manualOscillations: 0,
  autoTrackEnabled: false,
  lastTracking: { found: false, positionView: null, confidence: 0, matchedPixels: 0, status: 'lost' },
  trackedAngleDeg: null,
  trail: [],
  lastAnalysisPerfMs: 0,
  observations: loadObservations(),
}

function showToast(message: string): void {
  toastEl.textContent = message
  toastEl.hidden = false
  if (toastTimer !== null) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true
  }, 2600)
}

function stopCameraStream(): void {
  stopMediaStream(activeStream)
  activeStream = null
  if (videoEl.srcObject) {
    videoEl.srcObject = null
  }
}

function activateSimulationFallback(reasonState: AppState['cameraState'], message: string): void {
  stopCameraStream()
  state.sourceMode = 'simulation'
  state.cameraState = reasonState
  state.cameraMessage = message
  videoEl.hidden = true
  simCanvas.hidden = false

  // Place helpful default pivot/bob matching simulator bench if user hasn't set custom markers yet
  const rect = viewportEl.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0 && (!state.pivot || !state.bob)) {
    const simPos = simulator.getPivotAndBob(rect.width, rect.height)
    state.pivot = simPos.pivot
    state.bob = simPos.bob
  }
  syncUI()
}

function clearCameraWaitTimer(): void {
  if (cameraWaitTimer !== null) {
    window.clearTimeout(cameraWaitTimer)
    cameraWaitTimer = null
  }
}

async function startCamera(): Promise<void> {
  clearCameraWaitTimer()
  state.cameraState = 'starting'
  state.sourceMode = 'camera'
  cameraBanner.hidden = true
  videoEl.hidden = false
  simCanvas.hidden = true
  syncUI()

  cameraWaitTimer = window.setTimeout(() => {
    if (state.cameraState === 'starting' && state.sourceMode === 'camera') {
      cameraBannerText.textContent =
        'Waiting for camera permission. Allow access above, or switch to Virtual Bench now.'
      cameraBanner.classList.remove('error')
      cameraBanner.hidden = false
    }
  }, 2200)

  stopCameraStream()
  const result = await requestRearCamera()
  clearCameraWaitTimer()

  // User may have switched to Virtual Bench while permission prompt was open
  if (state.sourceMode !== 'camera') {
    if (result.stream) stopMediaStream(result.stream)
    return
  }

  if (!result.ok || !result.stream) {
    activateSimulationFallback(result.status, result.message)
    return
  }

  activeStream = result.stream
  videoEl.srcObject = result.stream
  await videoEl.play().catch(() => undefined)
  state.cameraState = 'active'
  state.cameraMessage = ''
  cameraBanner.hidden = true
  syncUI()
}

function getElapsedStopwatchSec(nowPerfMs: number = performance.now()): number {
  const totalMs = state.stopwatchRunning
    ? state.stopwatchAccumulatedMs + (nowPerfMs - state.stopwatchStartPerfMs)
    : state.stopwatchAccumulatedMs
  return totalMs / 1000
}

function getCurrentMeasurement(): {
  method: TimingMethod
  oscillations: number
  elapsedSec: number
  observedSec: number | null
} {
  if (state.activeTab === 'auto') {
    const snap = cycleDetector.getSnapshot()
    const totalSec =
      snap.estimatedPeriodSec && snap.count > 0 ? snap.estimatedPeriodSec * snap.count : 0
    return {
      method: 'auto-track',
      oscillations: snap.count,
      elapsedSec: totalSec,
      observedSec: snap.estimatedPeriodSec,
    }
  }

  const elapsedSec = getElapsedStopwatchSec()
  return {
    method: 'manual',
    oscillations: state.manualOscillations,
    elapsedSec,
    observedSec: observedPeriod(elapsedSec, state.manualOscillations),
  }
}

function formatSec(sec: number): string {
  return `${sec.toFixed(3)} s`
}

function syncUI(): void {
  const lengthMeters = cmToMeters(state.lengthCm)
  const theorySec = theoreticalPeriod(lengthMeters, GRAVITY_STANDARD)
  const freqHz = theoreticalFrequency(lengthMeters, GRAVITY_STANDARD)

  simulator.setLengthMeters(lengthMeters)

  // Source button & banner
  if (state.sourceMode === 'camera') {
    sourceBtnLabel.textContent = state.cameraState === 'active' ? 'Live Cam' : 'Starting Cam'
    toggleSourceBtn.classList.add('active')
    toggleSourceBtn.classList.remove('sim-active')
    cameraBanner.hidden = true
  } else {
    sourceBtnLabel.textContent = 'Virtual Bench'
    toggleSourceBtn.classList.remove('active')
    toggleSourceBtn.classList.add('sim-active')
    if (state.cameraMessage) {
      cameraBannerText.textContent = state.cameraMessage
      cameraBanner.classList.toggle('error', state.cameraState === 'denied')
      cameraBanner.hidden = false
    } else {
      cameraBanner.hidden = true
    }
  }

  // Calibration step label
  if (state.toolMode === 'pick-color') {
    hudStepLabel.textContent = 'Tap Bob to Sample Color'
  } else if (!state.pivot) {
    hudStepLabel.textContent = 'Tap Pivot on screen'
  } else if (!state.bob) {
    hudStepLabel.textContent = 'Tap Bob on screen'
  } else {
    hudStepLabel.textContent = 'Calibrated · Drag to adjust'
  }

  hudLengthLabel.textContent = `${state.lengthCm.toFixed(1)} cm (${lengthMeters.toFixed(3)} m)`
  hudTheoryLabel.textContent = formatSec(theorySec)
  freqTag.textContent = `f = ${freqHz.toFixed(2)} Hz`
  compareTheoryVal.textContent = formatSec(theorySec)

  // Tool / tab buttons
  toolPivotBtn.classList.toggle('active', state.toolMode === 'pivot')
  toolBobBtn.classList.toggle('active', state.toolMode === 'bob')
  tabManualBtn.classList.toggle('active', state.activeTab === 'manual')
  tabAutoBtn.classList.toggle('active', state.activeTab === 'auto')
  tabAutoBtn.classList.toggle('track-active', state.autoTrackEnabled && state.activeTab === 'auto')

  manualPanel.hidden = state.activeTab !== 'manual'
  autoPanel.hidden = state.activeTab !== 'auto'

  const sourceText = state.sourceMode === 'camera' ? 'Camera' : 'Virtual Sim'
  manualSourceTag.textContent = `Manual · ${sourceText}`
  autoSourceTag.textContent = `Auto-Track · ${sourceText}`

  // Length presets active highlight
  for (const chip of presetChips) {
    const val = Number(chip.dataset.cm)
    chip.classList.toggle('active', Math.abs(val - state.lengthCm) < 0.05)
  }

  // Stopwatch & counter
  timerToggleBtn.textContent = state.stopwatchRunning ? 'Pause' : 'Start'
  timerToggleBtn.classList.toggle('running', state.stopwatchRunning)
  swingCountValue.textContent = String(state.manualOscillations)

  // Auto-track HUD
  const target = tracker.getTarget()
  hudTrackChip.hidden = state.activeTab !== 'auto' && !state.autoTrackEnabled
  if (target) {
    hudColorSwatch.style.background = `rgb(${target.rgb[0]}, ${target.rgb[1]}, ${target.rgb[2]})`
  } else {
    hudColorSwatch.style.background = 'transparent'
  }

  hudTrackChip.classList.remove('status-locked', 'status-weak', 'status-lost')
  if (!target) {
    hudTrackLabel.textContent = 'No Color Picked'
    autoConfidenceVal.textContent = '—'
  } else {
    const conf = state.lastTracking.confidence
    if (state.lastTracking.status === 'locked') {
      hudTrackChip.classList.add('status-locked')
      hudTrackLabel.textContent = `Locked ${conf}%`
    } else if (state.lastTracking.status === 'weak') {
      hudTrackChip.classList.add('status-weak')
      hudTrackLabel.textContent = `Weak ${conf}%`
    } else {
      hudTrackChip.classList.add('status-lost')
      hudTrackLabel.textContent = 'Tracking Lost'
    }
    autoConfidenceVal.textContent = `${conf}%`
  }

  const snap = cycleDetector.getSnapshot()
  autoCyclesVal.textContent = String(snap.count)
  autoPeriodVal.textContent = snap.estimatedPeriodSec ? formatSec(snap.estimatedPeriodSec) : '—'

  // Angle HUD
  const displayAngle =
    state.activeTab === 'auto' && state.trackedAngleDeg !== null
      ? state.trackedAngleDeg
      : state.pivot && state.bob
        ? angleFromVerticalDeg(state.pivot, state.bob)
        : null
  if (displayAngle !== null) {
    hudAngleChip.hidden = false
    const sign = displayAngle >= 0 ? '+' : ''
    hudAngleLabel.textContent = `${sign}${displayAngle.toFixed(1)}°`
  } else {
    hudAngleChip.hidden = true
  }

  // Observed vs Theoretical comparison
  const measurement = getCurrentMeasurement()
  compareObservedLabel.textContent =
    measurement.method === 'auto-track' ? 'Tracked T_obs' : 'Observed T_obs'

  if (measurement.observedSec !== null) {
    compareObservedVal.textContent = formatSec(measurement.observedSec)
    const dev = percentageDeviation(measurement.observedSec, theorySec)
    if (dev) {
      const sign = dev.signedPct >= 0 ? '+' : ''
      deviationBadge.textContent = `${sign}${dev.signedPct.toFixed(1)}%`
      deviationBadge.hidden = false
      deviationBadge.className = 'deviation-badge ' + (dev.absPct <= 4 ? 'good' : dev.absPct <= 10 ? 'warn' : 'high')
      const deltaSign = dev.deltaSec >= 0 ? '+' : ''
      deviationSummary.textContent = `ΔT = ${deltaSign}${dev.deltaSec.toFixed(3)} s (${measurement.oscillations} swings)`
    }
    saveObsBtn.disabled = false
    completeDiscoveryBtn.disabled = false
  } else {
    compareObservedVal.textContent = '—'
    deviationBadge.hidden = true
    deviationSummary.textContent =
      state.activeTab === 'auto'
        ? target
          ? 'Swing bob across vertical axis (need ≥ 1 full cycle)'
          : 'Pick Bob Color or tap Sample @ Bob to start tracking'
        : 'Start stopwatch & tap +1 Oscillation (aim for 10 swings)'
    saveObsBtn.disabled = true
    completeDiscoveryBtn.disabled = true
  }

  logCountBadge.textContent = String(state.observations.length)
}

function resizeCanvasesIfNeeded(): { width: number; height: number } {
  const rect = viewportEl.getBoundingClientRect()
  const width = Math.max(1, Math.round(rect.width))
  const height = Math.max(1, Math.round(rect.height))
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  if (overlayCanvas.width !== Math.round(width * dpr) || overlayCanvas.height !== Math.round(height * dpr)) {
    overlayCanvas.width = Math.round(width * dpr)
    overlayCanvas.height = Math.round(height * dpr)
    overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  if (state.sourceMode === 'simulation') {
    if (simCanvas.width !== width || simCanvas.height !== height) {
      simCanvas.width = width
      simCanvas.height = height
    }
  }

  return { width, height }
}

function drawMarker(
  ctx: CanvasRenderingContext2D,
  pt: Point2D,
  label: string,
  color: string,
  subLabel?: string,
): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2)
  ctx.stroke()

  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2)
  ctx.fill()

  ctx.font = '650 11.5px "Avenir Next", system-ui, sans-serif'
  const text = subLabel ? `${label} · ${subLabel}` : label
  const tw = ctx.measureText(text).width
  const bx = pt.x + 17
  const by = pt.y - 11
  ctx.fillStyle = 'rgba(10, 26, 20, 0.85)'
  ctx.strokeStyle = 'rgba(229, 190, 103, 0.45)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(bx, by, tw + 12, 22, 6)
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = '#f8f6ee'
  ctx.fillText(text, bx + 6, by + 15)
  ctx.restore()
}

function renderOverlay(width: number, height: number, nowPerfMs: number): void {
  overlayCtx.clearRect(0, 0, width, height)

  const pivot = state.pivot
  const bob = state.bob
  if (!pivot) return

  const radius = bob ? Math.max(24, distancePx(pivot, bob)) : Math.min(width, height) * 0.34
  const eq = equilibriumPoint(pivot, radius)

  // 1. Vertical reference axis (θ = 0°)
  overlayCtx.save()
  overlayCtx.strokeStyle = 'rgba(229, 190, 103, 0.72)'
  overlayCtx.lineWidth = 1.6
  overlayCtx.setLineDash([6, 6])
  overlayCtx.beginPath()
  overlayCtx.moveTo(pivot.x, pivot.y)
  overlayCtx.lineTo(pivot.x, Math.min(height - 12, pivot.y + radius + 36))
  overlayCtx.stroke()
  overlayCtx.restore()

  // 2. Protractor small-angle zone (±15°) & predicted swing arc (±38°)
  const centerAngle = Math.PI / 2 // straight down in canvas coords
  const maxSwingRad = (38 * Math.PI) / 180
  const smallAngleRad = (15 * Math.PI) / 180

  overlayCtx.save()
  // Predicted full swing arc
  overlayCtx.strokeStyle = 'rgba(182, 212, 190, 0.48)'
  overlayCtx.lineWidth = 2
  overlayCtx.setLineDash([5, 5])
  overlayCtx.beginPath()
  overlayCtx.arc(pivot.x, pivot.y, radius, centerAngle - maxSwingRad, centerAngle + maxSwingRad)
  overlayCtx.stroke()

  // Ideal small-angle zone (≤ 15°) highlighted in emerald
  overlayCtx.setLineDash([])
  overlayCtx.strokeStyle = 'rgba(87, 197, 138, 0.85)'
  overlayCtx.lineWidth = 3
  overlayCtx.beginPath()
  overlayCtx.arc(pivot.x, pivot.y, radius, centerAngle - smallAngleRad, centerAngle + smallAngleRad)
  overlayCtx.stroke()

  // Protractor ticks at -30°, -15°, 0°, +15°, +30°
  overlayCtx.font = '600 10.5px ui-monospace, monospace'
  overlayCtx.fillStyle = 'rgba(246, 245, 238, 0.82)'
  overlayCtx.textAlign = 'center'
  for (const deg of [-30, -15, 0, 15, 30]) {
    const rad = centerAngle - (deg * Math.PI) / 180
    const innerR = radius - 6
    const outerR = radius + 6
    overlayCtx.strokeStyle = Math.abs(deg) <= 15 ? 'rgba(87, 197, 138, 0.9)' : 'rgba(229, 190, 103, 0.7)'
    overlayCtx.lineWidth = deg === 0 ? 2.2 : 1.4
    overlayCtx.beginPath()
    overlayCtx.moveTo(pivot.x + innerR * Math.cos(rad), pivot.y + innerR * Math.sin(rad))
    overlayCtx.lineTo(pivot.x + outerR * Math.cos(rad), pivot.y + outerR * Math.sin(rad))
    overlayCtx.stroke()

    const labelR = radius + 19
    overlayCtx.fillText(
      `${deg > 0 ? '+' : ''}${deg}°`,
      pivot.x + labelR * Math.cos(rad),
      pivot.y + labelR * Math.sin(rad) + 3,
    )
  }
  overlayCtx.restore()

  // Equilibrium rest dot
  overlayCtx.save()
  overlayCtx.fillStyle = 'rgba(229, 190, 103, 0.85)'
  overlayCtx.beginPath()
  overlayCtx.arc(eq.x, eq.y, 4, 0, Math.PI * 2)
  overlayCtx.fill()
  overlayCtx.restore()

  // 3. Calibrated reference string & marker
  if (bob) {
    overlayCtx.save()
    overlayCtx.strokeStyle = 'rgba(246, 245, 238, 0.55)'
    overlayCtx.lineWidth = 1.6
    overlayCtx.beginPath()
    overlayCtx.moveTo(pivot.x, pivot.y)
    overlayCtx.lineTo(bob.x, bob.y)
    overlayCtx.stroke()
    overlayCtx.restore()
  }

  // 4. P1 Trajectory trail + dynamic tracked string + reticle
  if (state.trail.length > 1) {
    overlayCtx.save()
    for (let i = 1; i < state.trail.length; i += 1) {
      const a = state.trail[i - 1]
      const b = state.trail[i]
      const age = (nowPerfMs - b.timeMs) / 1600
      const alpha = Math.max(0, Math.min(0.9, 1 - age))
      overlayCtx.strokeStyle = `rgba(87, 197, 138, ${alpha.toFixed(2)})`
      overlayCtx.lineWidth = 2.8
      overlayCtx.beginPath()
      overlayCtx.moveTo(a.x, a.y)
      overlayCtx.lineTo(b.x, b.y)
      overlayCtx.stroke()
    }
    overlayCtx.restore()
  }

  if (state.autoTrackEnabled && state.lastTracking.found && state.lastTracking.positionView) {
    const tracked = state.lastTracking.positionView
    const angleDeg = angleFromVerticalDeg(pivot, tracked)
    overlayCtx.save()
    overlayCtx.strokeStyle = '#57c58a'
    overlayCtx.lineWidth = 2.5
    overlayCtx.beginPath()
    overlayCtx.moveTo(pivot.x, pivot.y)
    overlayCtx.lineTo(tracked.x, tracked.y)
    overlayCtx.stroke()

    // Pulsing lock reticle
    overlayCtx.strokeStyle = state.lastTracking.status === 'locked' ? '#57c58a' : '#e5be67'
    overlayCtx.lineWidth = 2.4
    overlayCtx.beginPath()
    overlayCtx.arc(tracked.x, tracked.y, 18, 0, Math.PI * 2)
    overlayCtx.stroke()
    overlayCtx.restore()

    drawMarker(
      overlayCtx,
      tracked,
      'Tracked',
      '#57c58a',
      `${angleDeg >= 0 ? '+' : ''}${angleDeg.toFixed(1)}°`,
    )
  }

  drawMarker(overlayCtx, pivot, 'Pivot', '#e5be67')
  if (bob) {
    const bobAngle = angleFromVerticalDeg(pivot, bob)
    drawMarker(
      overlayCtx,
      bob,
      'Bob',
      '#7fd9f5',
      `${bobAngle >= 0 ? '+' : ''}${bobAngle.toFixed(1)}°`,
    )
  }
}

function tickFrame(nowPerfMs: number): void {
  const dtSec = (nowPerfMs - lastFramePerfMs) / 1000
  lastFramePerfMs = nowPerfMs

  const { width, height } = resizeCanvasesIfNeeded()

  if (state.sourceMode === 'simulation') {
    simulator.step(dtSec)
    simulator.render(simCtx, width, height)
  }

  if (state.stopwatchRunning) {
    timerReadout.textContent = `${getElapsedStopwatchSec(nowPerfMs).toFixed(2).padStart(5, '0')} s`
  }

  // P1 Auto-Tracking at ~30 Hz
  if (state.autoTrackEnabled && tracker.getTarget() && nowPerfMs - state.lastAnalysisPerfMs >= 30) {
    state.lastAnalysisPerfMs = nowPerfMs
    const sourceEl = state.sourceMode === 'camera' ? videoEl : simCanvas
    const radiusView = state.pivot && state.bob ? distancePx(state.pivot, state.bob) : null
    const res = tracker.trackFrame(sourceEl, width, height, state.pivot, radiusView)
    state.lastTracking = res

    if (res.found && res.positionView && state.pivot) {
      const angle = angleFromVerticalDeg(state.pivot, res.positionView)
      state.trackedAngleDeg = angle
      cycleDetector.push(nowPerfMs, angle)
      state.trail.push({ x: res.positionView.x, y: res.positionView.y, timeMs: nowPerfMs })
    } else {
      state.trackedAngleDeg = null
    }

    // Prune stale trail points > 1.6s old
    state.trail = state.trail.filter(pt => nowPerfMs - pt.timeMs <= 1600)
    syncUI()
  }

  renderOverlay(width, height, nowPerfMs)
  rafId = window.requestAnimationFrame(tickFrame)
}

function getViewportPoint(ev: PointerEvent): Point2D {
  const rect = overlayCanvas.getBoundingClientRect()
  return {
    x: ev.clientX - rect.left,
    y: ev.clientY - rect.top,
  }
}

function sampleColorFromPoint(pt: Point2D): boolean {
  const rect = viewportEl.getBoundingClientRect()
  const sourceEl = state.sourceMode === 'camera' ? videoEl : simCanvas
  const target = tracker.sampleColorAtViewPoint(sourceEl, pt, rect.width, rect.height)
  if (!target) {
    showToast('Unable to sample color yet — wait for frame to load.')
    return false
  }
  cycleDetector.reset()
  state.trail = []
  state.autoTrackEnabled = true
  state.activeTab = 'auto'
  state.toolMode = 'pivot'
  showToast(`Locked onto bob color (Hue ${Math.round(target.hsv.h)}°)`)
  syncUI()
  return true
}

overlayCanvas.addEventListener('pointerdown', ev => {
  const pt = getViewportPoint(ev)

  if (state.toolMode === 'pick-color') {
    sampleColorFromPoint(pt)
    return
  }

  // Allow dragging existing Pivot or Bob handle if tapped nearby
  if (state.pivot && distancePx(pt, state.pivot) <= 26) {
    state.draggingTarget = 'pivot'
    overlayCanvas.setPointerCapture(ev.pointerId)
    return
  }
  if (state.bob && distancePx(pt, state.bob) <= 26) {
    state.draggingTarget = 'bob'
    overlayCanvas.setPointerCapture(ev.pointerId)
    return
  }

  if (state.toolMode === 'pivot') {
    state.pivot = pt
    state.draggingTarget = 'pivot'
    if (!state.bob) {
      state.toolMode = 'bob'
    }
  } else if (state.toolMode === 'bob') {
    state.bob = pt
    state.draggingTarget = 'bob'
  }
  overlayCanvas.setPointerCapture(ev.pointerId)
  syncUI()
})

overlayCanvas.addEventListener('pointermove', ev => {
  if (!state.draggingTarget) return
  const pt = getViewportPoint(ev)
  if (state.draggingTarget === 'pivot') {
    state.pivot = pt
  } else if (state.draggingTarget === 'bob') {
    state.bob = pt
  }
  syncUI()
})

function endPointerDrag(ev: PointerEvent): void {
  if (state.draggingTarget) {
    state.draggingTarget = null
    if (overlayCanvas.hasPointerCapture(ev.pointerId)) {
      overlayCanvas.releasePointerCapture(ev.pointerId)
    }
  }
}

overlayCanvas.addEventListener('pointerup', endPointerDrag)
overlayCanvas.addEventListener('pointercancel', endPointerDrag)

// Tool & Mode switching
toolPivotBtn.addEventListener('click', () => {
  state.toolMode = 'pivot'
  syncUI()
})

toolBobBtn.addEventListener('click', () => {
  state.toolMode = 'bob'
  syncUI()
})

tabManualBtn.addEventListener('click', () => {
  state.activeTab = 'manual'
  state.autoTrackEnabled = false
  if (state.toolMode === 'pick-color') state.toolMode = 'pivot'
  syncUI()
})

tabAutoBtn.addEventListener('click', () => {
  state.activeTab = 'auto'
  state.autoTrackEnabled = Boolean(tracker.getTarget())
  if (!tracker.getTarget() && state.sourceMode === 'simulation') {
    // Auto-sample simulated bob center if user switches to Auto-Track in Virtual Bench
    const rect = viewportEl.getBoundingClientRect()
    const simPos = simulator.getPivotAndBob(rect.width, rect.height)
    state.pivot = state.pivot ?? simPos.pivot
    state.bob = state.bob ?? simPos.bob
    sampleColorFromPoint(simPos.bob)
    return
  }
  syncUI()
})

// Length controls
function updateLengthCm(raw: number): void {
  if (!Number.isFinite(raw)) return
  state.lengthCm = Math.max(5, Math.min(500, raw))
  lengthCmInput.value = String(state.lengthCm)
  syncUI()
}

lengthCmInput.addEventListener('input', () => {
  const val = Number(lengthCmInput.value)
  if (Number.isFinite(val) && val >= 5 && val <= 500) {
    state.lengthCm = val
    syncUI()
  }
})

for (const chip of presetChips) {
  chip.addEventListener('click', () => {
    const val = Number(chip.dataset.cm)
    updateLengthCm(val)
  })
}

// P0 Stopwatch & Manual Counter
timerToggleBtn.addEventListener('click', () => {
  const now = performance.now()
  if (state.stopwatchRunning) {
    state.stopwatchAccumulatedMs += now - state.stopwatchStartPerfMs
    state.stopwatchRunning = false
  } else {
    state.stopwatchStartPerfMs = now
    state.stopwatchRunning = true
  }
  timerReadout.textContent = `${getElapsedStopwatchSec(now).toFixed(2).padStart(5, '0')} s`
  syncUI()
})

timerResetBtn.addEventListener('click', () => {
  state.stopwatchRunning = false
  state.stopwatchAccumulatedMs = 0
  state.manualOscillations = 0
  timerReadout.textContent = '00.00 s'
  syncUI()
})

swingPlusBtn.addEventListener('click', () => {
  if (!state.stopwatchRunning && state.stopwatchAccumulatedMs === 0) {
    // Convenience: auto-start stopwatch on first oscillation tap if not started yet
    state.stopwatchStartPerfMs = performance.now()
    state.stopwatchRunning = true
  }
  state.manualOscillations += 1
  syncUI()
})

swingMinusBtn.addEventListener('click', () => {
  state.manualOscillations = Math.max(0, state.manualOscillations - 1)
  syncUI()
})

// P1 Auto-Tracking controls
pickColorBtn.addEventListener('click', () => {
  state.toolMode = 'pick-color'
  showToast('Tap directly on the colored bob in the viewfinder.')
  syncUI()
})

sampleBobBtn.addEventListener('click', () => {
  if (state.sourceMode === 'simulation') {
    const rect = viewportEl.getBoundingClientRect()
    const simPos = simulator.getPivotAndBob(rect.width, rect.height)
    state.pivot = state.pivot ?? simPos.pivot
    state.bob = simPos.bob
    sampleColorFromPoint(simPos.bob)
    return
  }
  if (!state.bob) {
    showToast('Place the Bob marker first, or tap Pick Bob Color.')
    return
  }
  sampleColorFromPoint(state.bob)
})

resetAutoBtn.addEventListener('click', () => {
  cycleDetector.reset()
  state.trail = []
  syncUI()
})

hueToleranceSlider.addEventListener('input', () => {
  tracker.setHueTolerance(Number(hueToleranceSlider.value))
})

// Source switching & camera recovery
toggleSourceBtn.addEventListener('click', () => {
  clearCameraWaitTimer()
  if (state.sourceMode === 'camera') {
    activateSimulationFallback('off', 'Virtual Bench active (no camera stream). Tap Live Cam anytime.')
  } else {
    void startCamera()
  }
})

retryCameraBtn.addEventListener('click', () => {
  void startCamera()
})

useSimBtn.addEventListener('click', () => {
  clearCameraWaitTimer()
  if (state.sourceMode === 'camera') {
    activateSimulationFallback('off', '')
    return
  }
  state.cameraMessage = ''
  cameraBanner.hidden = true
  syncUI()
})

// Save Observation & Discovery Completion
function persistCurrentObservation(): ObservationRecord | null {
  const measurement = getCurrentMeasurement()
  if (measurement.observedSec === null || measurement.oscillations < 1) return null
  const theorySec = theoreticalPeriod(cmToMeters(state.lengthCm), GRAVITY_STANDARD)
  const dev = percentageDeviation(measurement.observedSec, theorySec)
  if (!dev) return null

  state.observations = saveObservation({
    lengthCm: state.lengthCm,
    gravity: GRAVITY_STANDARD,
    oscillations: measurement.oscillations,
    elapsedSec: measurement.elapsedSec,
    observedPeriodSec: measurement.observedSec,
    theoreticalPeriodSec: theorySec,
    deviationPct: dev.signedPct,
    sourceMode: state.sourceMode,
    timingMethod: measurement.method,
  })
  syncUI()
  return state.observations[0] ?? null
}

saveObsBtn.addEventListener('click', () => {
  const saved = persistCurrentObservation()
  if (saved) {
    showToast(`Saved trial: L=${saved.lengthCm} cm, T=${saved.observedPeriodSec.toFixed(3)} s`)
  }
})

completeDiscoveryBtn.addEventListener('click', () => {
  const measurement = getCurrentMeasurement()
  if (measurement.observedSec === null) return
  const theorySec = theoreticalPeriod(cmToMeters(state.lengthCm), GRAVITY_STANDARD)
  const dev = percentageDeviation(measurement.observedSec, theorySec)
  if (!dev) return

  // Auto-save if not yet saved for this exact count/time
  const latest = state.observations[0]
  const alreadySaved =
    latest &&
    Math.abs(latest.lengthCm - state.lengthCm) < 0.05 &&
    latest.oscillations === measurement.oscillations &&
    Math.abs(latest.observedPeriodSec - measurement.observedSec) < 0.002
  if (!alreadySaved) {
    persistCurrentObservation()
  }

  const rank =
    dev.absPct <= 3
      ? 'Precision Experimentalist'
      : dev.absPct <= 8
        ? 'Field Investigator'
        : 'First-Principle Explorer'

  const smallAngle15 = smallAngleCorrectedPeriod(cmToMeters(state.lengthCm), 20, GRAVITY_STANDARD)
  discoveryDialogBody.innerHTML = `
    <div class="discovery-hero">
      <span class="discovery-badge">${rank}</span>
      <h3>Phenomenon Discovered!</h3>
      <p>Simple Pendulum · Periodic Motion (T = 2π√(L/g))</p>
    </div>
    <div class="discovery-grid">
      <div class="discovery-stat">
        <small>Length L</small>
        <strong>${state.lengthCm.toFixed(1)} cm</strong>
      </div>
      <div class="discovery-stat">
        <small>Observed T</small>
        <strong>${measurement.observedSec.toFixed(3)} s</strong>
      </div>
      <div class="discovery-stat">
        <small>Theoretical T</small>
        <strong>${theorySec.toFixed(3)} s</strong>
      </div>
    </div>
    <div class="formula-callout">
      <strong>Deviation:</strong> <code>${dev.signedPct >= 0 ? '+' : ''}${dev.signedPct.toFixed(1)}%</code>
      (${measurement.method === 'auto-track' ? 'Color Auto-Track' : 'Manual Stopwatch'}, ${state.sourceMode === 'camera' ? 'Live Camera' : 'Virtual Bench'})<br/>
      <strong>What you discovered:</strong> A pendulum's period depends on its length <em>L</em> and gravity <em>g</em>—not on the bob's mass. Doubling <em>L</em> from 25 cm to 100 cm doubles the period!
      <br/><small style="color:#b7c8bc">Note: At θ = 20°, ideal small-angle theory underestimates by ~0.8% (corrected T ≈ ${smallAngle15.toFixed(3)} s).</small>
    </div>
    <div class="deck-footer-actions">
      <button type="button" class="action-btn secondary" id="discovery-log-btn">View Lab Logbook</button>
      <button type="button" class="action-btn primary" id="discovery-next-btn">Test New Length</button>
    </div>
  `
  discoveryDialog.showModal()

  discoveryDialogBody.querySelector('#discovery-log-btn')?.addEventListener('click', () => {
    discoveryDialog.close()
    renderLogbook()
    logbookDialog.showModal()
  })
  discoveryDialogBody.querySelector('#discovery-next-btn')?.addEventListener('click', () => {
    discoveryDialog.close()
    timerResetBtn.click()
    resetAutoBtn.click()
  })
})

// Guide & Limitations Dialog
function renderGuideTab(): void {
  const tabBtns = Array.from(guideDialog.querySelectorAll<HTMLButtonElement>('[data-guide-tab]'))
  for (const btn of tabBtns) {
    btn.classList.toggle('active', btn.dataset.guideTab === state.guideTab)
  }

  if (state.guideTab === 'build') {
    guideTabContent.innerHTML = `
      <div class="formula-callout">
        <strong>Household Materials:</strong> 60–100 cm cotton thread or ribbon · heavy small bob (metal nut, key, stone, or bright clay ball) · tape/chair/doorframe · ruler.
      </div>
      <ul class="guide-list">
        <li class="guide-item"><strong>1. Tie the Bob</strong><p>Tie your weight securely to one end of the string. Use a bright red, orange, yellow, or blue bob if you want to try Auto-Tracking.</p></li>
        <li class="guide-item"><strong>2. Anchor the Pivot</strong><p>Tape or loop the top of the string onto a table edge, chair back, or hook so it swings freely without hitting anything.</p></li>
        <li class="guide-item"><strong>3. Measure Length L (in cm)</strong><p>Measure from the pivot knot down to the <strong>center of the bob</strong> using a ruler or measuring tape, and enter L above.</p></li>
      </ul>
    `
  } else if (state.guideTab === 'investigate') {
    guideTabContent.innerHTML = `
      <ul class="guide-list">
        <li class="guide-item"><strong>Step 1 · Align KANYA Lens</strong><p>Hold your phone steady facing the swing plane. Tap <strong>1. Pivot</strong> on the top knot, then <strong>2. Bob</strong> on the hanging weight.</p></li>
        <li class="guide-item"><strong>Step 2 · Release at Small Angle (≤ 15°)</strong><p>Pull the bob aside gently inside the green ±15° arc and release without pushing.</p></li>
        <li class="guide-item"><strong>Step 3 · Time 10 Oscillations</strong><p>Tap <strong>Start</strong> as the bob passes the center, tap <strong>+1 Oscillation</strong> on each full back-and-forth swing, and pause at 10 swings (or try <strong>Auto-Track</strong>).</p></li>
        <li class="guide-item"><strong>Step 4 · Compare &amp; Save</strong><p>Compare your real observed period <code>T_obs = t / N</code> against <code>T_th = 2π√(L/g)</code>, save the trial, and test a different length L!</p></li>
      </ul>
    `
  } else {
    guideTabContent.innerHTML = `
      <div class="formula-callout">
        <code>T = 2π√(L / g)</code> assumes an ideal simple pendulum with <code>g = 9.81 m/s²</code>. Real household setups differ slightly for five scientific reasons:
      </div>
      <ul class="guide-list">
        ${IDEAL_PENDULUM_LIMITATIONS.map(
          item => `<li class="guide-item"><strong>${item.title}</strong><p>${item.detail}</p></li>`,
        ).join('')}
      </ul>
    `
  }
}

openGuideBtn.addEventListener('click', () => {
  renderGuideTab()
  guideDialog.showModal()
})

for (const btn of Array.from(guideDialog.querySelectorAll<HTMLButtonElement>('[data-guide-tab]'))) {
  btn.addEventListener('click', () => {
    state.guideTab = btn.dataset.guideTab as GuideTab
    renderGuideTab()
  })
}

// Logbook Dialog
function renderLogbook(): void {
  const items = state.observations
  if (items.length >= 2) {
    const sorted = [...items].sort((a, b) => a.lengthCm - b.lengthCm)
    const shortest = sorted[0]
    const longest = sorted[sorted.length - 1]
    if (longest.lengthCm - shortest.lengthCm >= 5) {
      logbookInsight.hidden = false
      logbookInsight.innerHTML = `
        <strong>Pattern across your trials:</strong> At <code>${shortest.lengthCm} cm</code>, observed T = <code>${shortest.observedPeriodSec.toFixed(3)} s</code>.
        At <code>${longest.lengthCm} cm</code>, observed T = <code>${longest.observedPeriodSec.toFixed(3)} s</code> — longer pendulums swing slower!
      `
    } else {
      logbookInsight.hidden = true
    }
  } else {
    logbookInsight.hidden = true
  }

  if (items.length === 0) {
    logbookList.innerHTML = `<div class="log-empty">No saved trials yet. Measure at least 1 oscillation and tap <strong>Save Trial</strong>.</div>`
    return
  }

  logbookList.innerHTML = items
    .map(item => {
      const sign = item.deviationPct >= 0 ? '+' : ''
      const timeStr = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      return `
        <div class="log-card">
          <div class="log-card-top">
            <span>${item.sourceMode === 'camera' ? 'Camera' : 'Virtual Bench'} · ${item.timingMethod === 'auto-track' ? 'Auto-Track' : 'Manual'} · ${timeStr}</span>
            <button type="button" class="mini-btn" data-delete-obs="${item.id}">Delete</button>
          </div>
          <div class="log-card-metrics">
            <span>L=${item.lengthCm.toFixed(1)}cm</span>
            <span>N=${item.oscillations}</span>
            <span>T<sub>obs</sub>=${item.observedPeriodSec.toFixed(3)}s</span>
            <span>T<sub>th</sub>=${item.theoreticalPeriodSec.toFixed(3)}s</span>
            <span>Δ=${sign}${item.deviationPct.toFixed(1)}%</span>
          </div>
        </div>
      `
    })
    .join('')

  for (const btn of Array.from(logbookList.querySelectorAll<HTMLButtonElement>('[data-delete-obs]'))) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.deleteObs
      if (!id) return
      state.observations = deleteObservation(id)
      syncUI()
      renderLogbook()
    })
  }
}

openLogbookBtn.addEventListener('click', () => {
  renderLogbook()
  logbookDialog.showModal()
})

clearLogbookBtn.addEventListener('click', () => {
  state.observations = clearObservations()
  syncUI()
  renderLogbook()
})

for (const closeBtn of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-close-dialog]'))) {
  closeBtn.addEventListener('click', () => {
    closeBtn.closest('dialog')?.close()
  })
}

// Cleanup camera tracks when leaving experience
window.addEventListener('pagehide', stopCameraStream)
window.addEventListener('beforeunload', stopCameraStream)
exitLensBtn.addEventListener('click', () => {
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  stopCameraStream()
})

// Boot sequence
const params = new URLSearchParams(window.location.search)
if (params.get('mode') === 'sim') {
  activateSimulationFallback('off', 'Virtual Bench started via URL mode. Tap Live Cam anytime.')
} else {
  void startCamera()
}

syncUI()
rafId = window.requestAnimationFrame(tickFrame)
