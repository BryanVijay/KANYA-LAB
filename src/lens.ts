import './lens.css'
import {
  GRAVITY_STANDARD,
  IDEAL_PENDULUM_LIMITATIONS,
  MAX_PENDULUM_LENGTH_CM,
  MIN_PENDULUM_LENGTH_CM,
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
import {
  getActiveVideoTrackInfo,
  inferDefaultMirrorVideo,
  requestRearCamera,
  stopMediaStream,
} from './lens-camera'
import type { CameraStatus } from './lens-camera'
import {
  HAND_CONNECTIONS,
  JarvisGestureController,
  computeNormalizedPinchMetrics,
  mapHandLandmarkToViewport,
} from './lens-gesture'
import type { GestureFrameOutput, NormalizedLandmark2D } from './lens-gesture'
import { LocalHandLandmarkerService } from './lens-hand-landmarker'

type LabMode = 'ar-virtual' | 'physical' | 'virtual-bench'
type ToolMode = 'pivot' | 'bob' | 'pick-color'
type MeasurementTab = 'manual' | 'auto'
type GuideTab = 'build' | 'investigate' | 'limits'

interface TrailSample {
  x: number
  y: number
  timeMs: number
}

interface AppState {
  labMode: LabMode
  privacyMode: boolean
  cameraState: CameraStatus
  cameraMessage: string
  toolMode: ToolMode
  activeTab: MeasurementTab
  guideTab: GuideTab
  lengthCm: number
  // Physical / Calibration markers
  pivot: Point2D | null
  bob: Point2D | null
  draggingTarget: 'pivot' | 'bob' | 'ar-pivot' | 'ar-bob' | null
  // AR Virtual Lab state
  arReleaseAngleDeg: number
  arElapsedSec: number
  arIsGrabbed: boolean
  // JARVIS Hand Gesture state
  gestureEnabled: boolean
  showSkeleton: boolean
  mirrorVideo: boolean
  mirrorUserOverrode: boolean
  handLandmarks: ReadonlyArray<NormalizedLandmark2D>
  gestureOutput: GestureFrameOutput
  lastHandInferPerfMs: number
  // P0 Stopwatch & Manual Counter (Physical & Virtual Bench)
  stopwatchRunning: boolean
  stopwatchStartPerfMs: number
  stopwatchAccumulatedMs: number
  manualOscillations: number
  // P1 Auto-Tracking (Physical & Virtual Bench)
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
      <button type="button" class="hud-pill-btn" id="cam-status-btn" title="Retry camera or switch mode">
        <span id="source-btn-label">Live AR</span>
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
    <video class="lens-video" id="camera-video" playsinline muted autoplay aria-hidden="true" disablepictureinpicture disableremoteplayback></video>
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
        <button type="button" class="telemetry-chip privacy-toggle" id="privacy-toggle-btn" aria-pressed="false" title="Hide the camera preview and keep hand tracking on device">Privacy Mode</button>
        <div class="telemetry-chip" id="hud-calibration-chip">
          <span>Step:</span>
          <strong id="hud-step-label">Tap view to place · Drag bob</strong>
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
        <div class="telemetry-chip" id="hud-gesture-chip" hidden>
          <span>Hand:</span>
          <strong id="hud-gesture-label">Loading</strong>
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
    <!-- Three-mode switcher -->
    <div class="mode-bar" role="tablist" aria-label="Experiment Mode">
      <button type="button" class="mode-pill active" id="mode-ar-btn" data-lab-mode="ar-virtual">AR Virtual Lab</button>
      <button type="button" class="mode-pill" id="mode-physical-btn" data-lab-mode="physical">Physical Track</button>
      <button type="button" class="mode-pill" id="mode-bench-btn" data-lab-mode="virtual-bench">Virtual Bench</button>
    </div>

    <div class="deck-row">
      <div class="segmented" id="physical-tools-group" role="group" aria-label="Calibration tool" hidden>
        <button type="button" class="seg-btn active" id="tool-pivot-btn" data-tool="pivot">1. Pivot</button>
        <button type="button" class="seg-btn" id="tool-bob-btn" data-tool="bob">2. Bob</button>
        <button type="button" class="seg-btn" id="tab-manual-btn" data-tab="manual">Manual</button>
        <button type="button" class="seg-btn" id="tab-auto-btn" data-tab="auto">Auto-Track</button>
      </div>

      <div class="angle-slider-wrap" id="ar-angle-group">
        <span>Release θ</span>
        <input type="range" id="ar-angle-slider" min="5" max="45" step="1" value="14" />
        <strong id="ar-angle-slider-val">14°</strong>
      </div>

      <div class="length-control">
        <label for="length-cm-input">Length L</label>
        <input id="length-cm-input" class="length-input" type="number" min="${MIN_PENDULUM_LENGTH_CM}" max="${MAX_PENDULUM_LENGTH_CM}" step="0.5" value="50" />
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
      <!-- Mode 1 Left Card: AR Virtual Lab Controls & Live Readouts -->
      <div class="deck-card" id="ar-virtual-panel">
        <div class="card-header">
          <span>Virtual Apparatus</span>
          <span class="source-tag real" id="ar-source-tag">AR · Live Cam</span>
        </div>
        <div class="ar-stats-grid">
          <div class="metric-box">
            <small>Elapsed</small>
            <strong id="ar-elapsed-val">0.00 s</strong>
          </div>
          <div class="metric-box">
            <small>Oscillations</small>
            <strong id="ar-swings-val">0</strong>
          </div>
          <div class="metric-box observed">
            <small>Angle θ</small>
            <strong id="ar-live-angle-val">+14.0°</strong>
          </div>
        </div>
        <div class="ar-controls-row">
          <button type="button" class="action-btn primary" id="ar-release-btn">Release θ</button>
          <button type="button" class="action-btn secondary" id="ar-pause-btn">Pause</button>
          <button type="button" class="action-btn secondary" id="ar-recenter-btn">Reset &amp; Center</button>
        </div>
        <div class="ar-controls-row">
          <button type="button" class="gesture-chip-btn active" id="gesture-toggle-btn">Hand AI: On</button>
          <button type="button" class="gesture-chip-btn active" id="skeleton-toggle-btn">Skeleton: On</button>
          <button type="button" class="gesture-chip-btn" id="mirror-toggle-btn">Mirror: Off</button>
        </div>
      </div>

      <!-- Mode 2/3 Left Card A: Manual Stopwatch & Counter -->
      <div class="deck-card" id="manual-panel" hidden>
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

      <!-- Mode 2/3 Left Card B: P1 Color Auto-Tracker -->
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

      <!-- Shared Right Card: Scientific Comparison & Save -->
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
            <small id="compare-observed-label">Measured T<sub>obs</sub></small>
            <strong id="compare-observed-val">—</strong>
          </div>
        </div>
        <div class="deviation-bar">
          <span id="deviation-summary">Pull &amp; release bob, or tap view to place</span>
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
        <button type="button" class="guide-tab active" data-guide-tab="build">1. Build &amp; AR</button>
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
const camStatusBtn = document.querySelector<HTMLButtonElement>('#cam-status-btn')!
const sourceBtnLabel = document.querySelector<HTMLSpanElement>('#source-btn-label')!
const openGuideBtn = document.querySelector<HTMLButtonElement>('#open-guide-btn')!
const openLogbookBtn = document.querySelector<HTMLButtonElement>('#open-logbook-btn')!
const logCountBadge = document.querySelector<HTMLSpanElement>('#log-count-badge')!

const modeArBtn = document.querySelector<HTMLButtonElement>('#mode-ar-btn')!
const modePhysicalBtn = document.querySelector<HTMLButtonElement>('#mode-physical-btn')!
const modeBenchBtn = document.querySelector<HTMLButtonElement>('#mode-bench-btn')!

const hudStepLabel = document.querySelector<HTMLElement>('#hud-step-label')!
const privacyToggleBtn = document.querySelector<HTMLButtonElement>('#privacy-toggle-btn')!
const hudLengthLabel = document.querySelector<HTMLElement>('#hud-length-label')!
const hudTheoryLabel = document.querySelector<HTMLElement>('#hud-theory-label')!
const hudAngleChip = document.querySelector<HTMLElement>('#hud-angle-chip')!
const hudAngleLabel = document.querySelector<HTMLElement>('#hud-angle-label')!
const hudGestureChip = document.querySelector<HTMLElement>('#hud-gesture-chip')!
const hudGestureLabel = document.querySelector<HTMLElement>('#hud-gesture-label')!
const hudTrackChip = document.querySelector<HTMLElement>('#hud-track-chip')!
const hudColorSwatch = document.querySelector<HTMLElement>('#hud-color-swatch')!
const hudTrackLabel = document.querySelector<HTMLElement>('#hud-track-label')!

const cameraBanner = document.querySelector<HTMLElement>('#camera-banner')!
const cameraBannerText = document.querySelector<HTMLElement>('#camera-banner-text')!
const retryCameraBtn = document.querySelector<HTMLButtonElement>('#retry-camera-btn')!
const useSimBtn = document.querySelector<HTMLButtonElement>('#use-sim-btn')!

const physicalToolsGroup = document.querySelector<HTMLElement>('#physical-tools-group')!
const toolPivotBtn = document.querySelector<HTMLButtonElement>('#tool-pivot-btn')!
const toolBobBtn = document.querySelector<HTMLButtonElement>('#tool-bob-btn')!
const tabManualBtn = document.querySelector<HTMLButtonElement>('#tab-manual-btn')!
const tabAutoBtn = document.querySelector<HTMLButtonElement>('#tab-auto-btn')!

const arAngleGroup = document.querySelector<HTMLElement>('#ar-angle-group')!
const arAngleSlider = document.querySelector<HTMLInputElement>('#ar-angle-slider')!
const arAngleSliderVal = document.querySelector<HTMLElement>('#ar-angle-slider-val')!

const lengthCmInput = document.querySelector<HTMLInputElement>('#length-cm-input')!
const presetChips = Array.from(document.querySelectorAll<HTMLButtonElement>('.preset-chip'))

const arVirtualPanel = document.querySelector<HTMLElement>('#ar-virtual-panel')!
const arSourceTag = document.querySelector<HTMLElement>('#ar-source-tag')!
const arElapsedVal = document.querySelector<HTMLElement>('#ar-elapsed-val')!
const arSwingsVal = document.querySelector<HTMLElement>('#ar-swings-val')!
const arLiveAngleVal = document.querySelector<HTMLElement>('#ar-live-angle-val')!
const arReleaseBtn = document.querySelector<HTMLButtonElement>('#ar-release-btn')!
const arPauseBtn = document.querySelector<HTMLButtonElement>('#ar-pause-btn')!
const arRecenterBtn = document.querySelector<HTMLButtonElement>('#ar-recenter-btn')!
const gestureToggleBtn = document.querySelector<HTMLButtonElement>('#gesture-toggle-btn')!
const skeletonToggleBtn = document.querySelector<HTMLButtonElement>('#skeleton-toggle-btn')!
const mirrorToggleBtn = document.querySelector<HTMLButtonElement>('#mirror-toggle-btn')!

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
const physicalCycleDetector = new OscillationCycleDetector()
const arCycleDetector = new OscillationCycleDetector()
const simulator = new PendulumSimulator()
const handLandmarker = new LocalHandLandmarkerService()
const jarvisGesture = new JarvisGestureController()

const emptyGestureOutput: GestureFrameOutput = {
  state: 'idle',
  cursorView: null,
  smoothedPinchRatio: null,
  isPinching: false,
  isHoveringBob: false,
  shouldGrabBob: false,
  shouldMoveGrabbedBob: false,
  shouldReleaseBob: false,
  releaseReason: null,
}

let activeStream: MediaStream | null = null
let rafId: number | null = null
let lastFramePerfMs = performance.now()
let toastTimer: number | null = null
let cameraWaitTimer: number | null = null
let cameraRequest = 0

const params = new URLSearchParams(window.location.search)
const state: AppState = {
  labMode: 'ar-virtual',
  privacyMode: params.get('privacy') === '1',
  cameraState: 'starting',
  cameraMessage: '',
  toolMode: 'pivot',
  activeTab: 'manual',
  guideTab: 'build',
  lengthCm: 50,
  pivot: null,
  bob: null,
  draggingTarget: null,
  arReleaseAngleDeg: 14,
  arElapsedSec: 0,
  arIsGrabbed: false,
  gestureEnabled: true,
  showSkeleton: true,
  mirrorVideo: false,
  mirrorUserOverrode: false,
  handLandmarks: [],
  gestureOutput: emptyGestureOutput,
  lastHandInferPerfMs: 0,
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

function usesCamera(mode: LabMode): boolean {
  return mode === 'ar-virtual' || mode === 'physical'
}

function handTrackingEnabled(): boolean {
  return state.privacyMode || state.gestureEnabled
}

function applyPrivacyMode(): void {
  // Hide the preview independently of capture so decoded frames still reach MediaPipe.
  viewportEl.classList.toggle('privacy-mode', state.privacyMode)
  privacyToggleBtn.setAttribute('aria-pressed', String(state.privacyMode))
}

function getStorageSourceMode(): ExperimentSourceMode {
  if (state.labMode === 'ar-virtual') return 'ar-virtual'
  if (state.labMode === 'physical') return 'camera'
  return 'simulation'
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

function clearCameraWaitTimer(): void {
  if (cameraWaitTimer !== null) {
    window.clearTimeout(cameraWaitTimer)
    cameraWaitTimer = null
  }
}

function activateVirtualBench(reasonState: CameraStatus, message: string): void {
  cameraRequest += 1
  clearCameraWaitTimer()
  stopCameraStream()
  setLabMode('virtual-bench')
  state.cameraState = reasonState
  state.cameraMessage = message
  state.trail = []
  videoEl.hidden = true
  simCanvas.hidden = false
  simulator.setCustomPivot(null)

  const rect = viewportEl.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0 && (!state.pivot || !state.bob)) {
    const simPos = simulator.getPivotAndBob(rect.width, rect.height)
    state.pivot = simPos.pivot
    state.bob = simPos.bob
  }
  syncUI()
}

async function initGestureModel(): Promise<void> {
  if (!handTrackingEnabled() || state.labMode !== 'ar-virtual' || state.cameraState !== 'active') return
  const ok = await handLandmarker.ensureInitialized()
  if (!ok && state.labMode === 'ar-virtual') {
    showToast(handLandmarker.getErrorMessage() || 'Hand model unavailable — touch controls active.')
  }
  syncUI()
}

async function startCameraForMode(targetMode: 'ar-virtual' | 'physical'): Promise<void> {
  const request = ++cameraRequest
  clearCameraWaitTimer()
  setLabMode(targetMode)
  state.cameraState = 'starting'
  state.cameraMessage = ''
  cameraBanner.hidden = true
  videoEl.hidden = false
  simCanvas.hidden = true
  syncUI()

  if (activeStream) {
    state.cameraState = 'active'
    void initGestureModel()
    syncUI()
    return
  }

  cameraWaitTimer = window.setTimeout(() => {
    if (state.cameraState === 'starting' && usesCamera(state.labMode)) {
      cameraBannerText.textContent =
        'Waiting for camera permission. Allow access above, or switch to Virtual Bench now.'
      cameraBanner.classList.remove('error')
      cameraBanner.hidden = false
    }
  }, 2200)

  const result = await requestRearCamera()
  if (request !== cameraRequest) {
    if (result.stream) stopMediaStream(result.stream)
    return
  }
  clearCameraWaitTimer()

  if (!result.ok || !result.stream) {
    activateVirtualBench(result.status, result.message)
    return
  }

  activeStream = result.stream
  if (!state.mirrorUserOverrode) {
    state.mirrorVideo = inferDefaultMirrorVideo(getActiveVideoTrackInfo(result.stream))
  }
  videoEl.srcObject = result.stream
  await videoEl.play().catch(() => undefined)
  if (request !== cameraRequest) return
  state.cameraState = 'active'
  state.cameraMessage = ''
  cameraBanner.hidden = true
  void initGestureModel()
  syncUI()
}

function switchLabMode(nextMode: LabMode): void {
  if (nextMode === state.labMode) return

  if (nextMode === 'virtual-bench') {
    activateVirtualBench('off', '')
    return
  }

  if (nextMode === 'ar-virtual') {
    resetArSession(false)
    void startCameraForMode('ar-virtual')
    return
  }

  // Physical Tracking mode
  void startCameraForMode('physical')
}

function setLabMode(mode: LabMode): void {
  if (state.labMode === mode) return
  state.labMode = mode
  resetMeasurements()
  tracker.clearTarget()
  state.autoTrackEnabled = false
  state.toolMode = 'pivot'
  state.pivot = null
  state.bob = null
  state.draggingTarget = null
  state.arIsGrabbed = false
  jarvisGesture.reset()
  state.gestureOutput = emptyGestureOutput
  state.handLandmarks = []
}

function resetStopwatch(): void {
  state.stopwatchRunning = false
  state.stopwatchStartPerfMs = 0
  state.stopwatchAccumulatedMs = 0
  state.manualOscillations = 0
  timerReadout.textContent = '00.00 s'
}

function resetMeasurements(): void {
  resetStopwatch()
  physicalCycleDetector.reset()
  arCycleDetector.reset()
  state.arElapsedSec = 0
  state.lastTracking = { found: false, positionView: null, confidence: 0, matchedPixels: 0, status: 'lost' }
  state.trackedAngleDeg = null
  state.trail = []
}

function resetArSession(recenterPivot: boolean): void {
  if (recenterPivot) {
    simulator.setCustomPivot(null)
  }
  simulator.releaseFromAngle(state.arReleaseAngleDeg)
  arCycleDetector.reset()
  state.arElapsedSec = 0
  state.trail = []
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
  if (state.labMode === 'ar-virtual') {
    const snap = arCycleDetector.getSnapshot()
    return {
      method: 'ar-sim',
      oscillations: snap.count,
      elapsedSec: state.arElapsedSec,
      observedSec: snap.estimatedPeriodSec,
    }
  }

  if (state.activeTab === 'auto') {
    const snap = physicalCycleDetector.getSnapshot()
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
  const gesturesOn = handTrackingEnabled()
  const skeletonOn = state.privacyMode || state.showSkeleton

  simulator.setLengthMeters(lengthMeters)

  // Top 3-mode buttons
  modeArBtn.classList.toggle('active', state.labMode === 'ar-virtual')
  modePhysicalBtn.classList.toggle('active', state.labMode === 'physical')
  modeBenchBtn.classList.toggle('active', state.labMode === 'virtual-bench')

  // Top-right camera status button & fallback banner
  if (usesCamera(state.labMode)) {
    sourceBtnLabel.textContent =
      state.privacyMode
        ? 'Cam Hidden'
        : state.cameraState === 'active'
        ? state.labMode === 'ar-virtual'
          ? 'AR Cam On'
          : 'Live Cam'
        : 'Starting Cam'
    camStatusBtn.classList.add('active')
    camStatusBtn.classList.remove('sim-active')
    if (state.cameraState === 'active') {
      cameraBanner.hidden = true
    }
  } else {
    sourceBtnLabel.textContent = 'Virtual Bench'
    camStatusBtn.classList.remove('active')
    camStatusBtn.classList.add('sim-active')
    if (state.cameraMessage) {
      cameraBannerText.textContent = state.cameraMessage
      cameraBanner.classList.toggle('error', state.cameraState === 'denied')
      cameraBanner.hidden = false
    } else {
      cameraBanner.hidden = true
    }
  }

  // Toggle mode-specific control groups
  const isArMode = state.labMode === 'ar-virtual'
  physicalToolsGroup.hidden = isArMode
  arAngleGroup.hidden = !isArMode
  arVirtualPanel.hidden = !isArMode
  manualPanel.hidden = isArMode || state.activeTab !== 'manual'
  autoPanel.hidden = isArMode || state.activeTab !== 'auto'

  // HUD step label
  if (isArMode) {
    hudStepLabel.textContent = state.arIsGrabbed
      ? 'Release bob to swing!'
      : 'Tap view to place · Drag bob to pull'
  } else if (state.toolMode === 'pick-color') {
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

  // Length presets
  for (const chip of presetChips) {
    const val = Number(chip.dataset.cm)
    chip.classList.toggle('active', Math.abs(val - state.lengthCm) < 0.05)
  }

  // AR Virtual Lab UI
  arAngleSlider.value = String(Math.round(Math.abs(state.arReleaseAngleDeg)))
  arAngleSliderVal.textContent = `${Math.round(Math.abs(state.arReleaseAngleDeg))}°`
  arSourceTag.textContent = state.privacyMode
    ? 'AR · Preview Hidden'
    : state.cameraState === 'active' ? 'AR · Live Cam' : 'AR · Preparing Cam'
  arPauseBtn.textContent = simulator.isRunning() ? 'Pause' : 'Resume'

  videoEl.classList.toggle('mirrored', state.mirrorVideo)
  gestureToggleBtn.textContent = gesturesOn ? 'Hand AI: On' : 'Hand AI: Off'
  gestureToggleBtn.classList.toggle('active', gesturesOn)
  gestureToggleBtn.disabled = state.privacyMode
  skeletonToggleBtn.textContent = skeletonOn ? 'Skeleton: On' : 'Skeleton: Off'
  skeletonToggleBtn.classList.toggle('active', skeletonOn && gesturesOn)
  skeletonToggleBtn.disabled = state.privacyMode || !gesturesOn
  mirrorToggleBtn.textContent = state.mirrorVideo ? 'Mirror: On' : 'Mirror: Off'
  mirrorToggleBtn.classList.toggle('active', state.mirrorVideo)

  hudGestureChip.hidden = !isArMode
  hudGestureChip.classList.remove('status-locked', 'status-weak', 'status-lost', 'gesture-grabbed', 'gesture-hover')
  if (isArMode) {
    const modelStatus = handLandmarker.getStatus()
    if (!gesturesOn) {
      hudGestureLabel.textContent = 'Touch Only'
    } else if (modelStatus === 'loading') {
      hudGestureLabel.textContent = 'Loading Model…'
    } else if (modelStatus === 'error') {
      hudGestureChip.classList.add('status-lost')
      hudGestureLabel.textContent = 'Model Unavailable'
    } else if (state.cameraState !== 'active') {
      hudGestureLabel.textContent = 'Waiting Cam'
    } else {
      const gState = state.gestureOutput.state
      if (gState === 'grabbed') {
        hudGestureChip.classList.add('gesture-grabbed')
        hudGestureLabel.textContent = 'Grabbed'
      } else if (gState === 'hover') {
        hudGestureChip.classList.add('gesture-hover')
        hudGestureLabel.textContent = 'Hover · Pinch'
      } else if (gState === 'released') {
        hudGestureChip.classList.add('status-locked')
        hudGestureLabel.textContent = 'Released'
      } else if (gState === 'hand-lost') {
        hudGestureChip.classList.add('status-lost')
        hudGestureLabel.textContent = 'Hand Lost'
      } else if (gState === 'ready') {
        hudGestureChip.classList.add('status-locked')
        hudGestureLabel.textContent = 'Hand Ready'
      } else {
        hudGestureLabel.textContent = 'Show Hand'
      }
    }
  }

  const arSnap = arCycleDetector.getSnapshot()
  arElapsedVal.textContent = `${state.arElapsedSec.toFixed(2)} s`
  arSwingsVal.textContent = String(arSnap.count)
  const simAngle = simulator.getAngleDeg()
  arLiveAngleVal.textContent = `${simAngle >= 0 ? '+' : ''}${simAngle.toFixed(1)}°`

  // Physical / Virtual Bench UI
  toolPivotBtn.classList.toggle('active', state.toolMode === 'pivot')
  toolBobBtn.classList.toggle('active', state.toolMode === 'bob')
  tabManualBtn.classList.toggle('active', state.activeTab === 'manual')
  tabAutoBtn.classList.toggle('active', state.activeTab === 'auto')
  tabAutoBtn.classList.toggle('track-active', state.autoTrackEnabled && state.activeTab === 'auto')

  const sourceText = state.labMode === 'physical' ? 'Camera' : 'Virtual Sim'
  manualSourceTag.textContent = `Manual · ${sourceText}`
  autoSourceTag.textContent = `Auto-Track · ${sourceText}`
  timerToggleBtn.textContent = state.stopwatchRunning ? 'Pause' : 'Start'
  timerToggleBtn.classList.toggle('running', state.stopwatchRunning)
  swingCountValue.textContent = String(state.manualOscillations)

  // Auto-track HUD
  const target = tracker.getTarget()
  hudTrackChip.hidden = isArMode || (state.activeTab !== 'auto' && !state.autoTrackEnabled)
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

  const physSnap = physicalCycleDetector.getSnapshot()
  autoCyclesVal.textContent = String(physSnap.count)
  autoPeriodVal.textContent = physSnap.estimatedPeriodSec ? formatSec(physSnap.estimatedPeriodSec) : '—'

  // Live Angle HUD chip
  const displayAngle = isArMode
    ? simAngle
    : state.activeTab === 'auto' && state.trackedAngleDeg !== null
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

  // Observed vs Theoretical Comparison
  const measurement = getCurrentMeasurement()
  compareObservedLabel.textContent =
    measurement.method === 'ar-sim'
      ? 'Virtual T_obs'
      : measurement.method === 'auto-track'
        ? 'Tracked T_obs'
        : 'Observed T_obs'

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
    if (isArMode) {
      deviationSummary.textContent = 'Measuring first AR oscillation cycle...'
    } else if (state.activeTab === 'auto') {
      deviationSummary.textContent = target
        ? 'Swing bob across vertical axis (need ≥ 1 full cycle)'
        : 'Pick Bob Color or tap Sample @ Bob to start tracking'
    } else {
      deviationSummary.textContent = 'Start stopwatch & tap +1 Oscillation (aim for 10 swings)'
    }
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

  if (state.labMode === 'virtual-bench') {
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

function drawProtractorAndPlumb(
  ctx: CanvasRenderingContext2D,
  pivot: Point2D,
  radius: number,
  height: number,
): void {
  const eq = equilibriumPoint(pivot, radius)

  // Vertical reference axis (θ = 0°)
  ctx.save()
  ctx.strokeStyle = 'rgba(229, 190, 103, 0.72)'
  ctx.lineWidth = 1.6
  ctx.setLineDash([6, 6])
  ctx.beginPath()
  ctx.moveTo(pivot.x, pivot.y)
  ctx.lineTo(pivot.x, Math.min(height - 12, pivot.y + radius + 36))
  ctx.stroke()
  ctx.restore()

  // Protractor small-angle zone (±15°) & predicted swing arc (±38°)
  const centerAngle = Math.PI / 2
  const maxSwingRad = (38 * Math.PI) / 180
  const smallAngleRad = (15 * Math.PI) / 180

  ctx.save()
  ctx.strokeStyle = 'rgba(182, 212, 190, 0.48)'
  ctx.lineWidth = 2
  ctx.setLineDash([5, 5])
  ctx.beginPath()
  ctx.arc(pivot.x, pivot.y, radius, centerAngle - maxSwingRad, centerAngle + maxSwingRad)
  ctx.stroke()

  ctx.setLineDash([])
  ctx.strokeStyle = 'rgba(87, 197, 138, 0.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(pivot.x, pivot.y, radius, centerAngle - smallAngleRad, centerAngle + smallAngleRad)
  ctx.stroke()

  ctx.font = '600 10.5px ui-monospace, monospace'
  ctx.fillStyle = 'rgba(246, 245, 238, 0.85)'
  ctx.textAlign = 'center'
  for (const deg of [-30, -15, 0, 15, 30]) {
    const rad = centerAngle - (deg * Math.PI) / 180
    const innerR = radius - 6
    const outerR = radius + 6
    ctx.strokeStyle = Math.abs(deg) <= 15 ? 'rgba(87, 197, 138, 0.9)' : 'rgba(229, 190, 103, 0.7)'
    ctx.lineWidth = deg === 0 ? 2.2 : 1.4
    ctx.beginPath()
    ctx.moveTo(pivot.x + innerR * Math.cos(rad), pivot.y + innerR * Math.sin(rad))
    ctx.lineTo(pivot.x + outerR * Math.cos(rad), pivot.y + outerR * Math.sin(rad))
    ctx.stroke()

    const labelR = radius + 19
    ctx.fillText(
      `${deg > 0 ? '+' : ''}${deg}°`,
      pivot.x + labelR * Math.cos(rad),
      pivot.y + labelR * Math.sin(rad) + 3,
    )
  }
  ctx.restore()

  // Equilibrium rest dot
  ctx.save()
  ctx.fillStyle = 'rgba(229, 190, 103, 0.85)'
  ctx.beginPath()
  ctx.arc(eq.x, eq.y, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawMotionTrail(ctx: CanvasRenderingContext2D, nowPerfMs: number): void {
  if (state.trail.length <= 1) return
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 1; i < state.trail.length; i += 1) {
    const a = state.trail[i - 1]
    const b = state.trail[i]
    const age = (nowPerfMs - b.timeMs) / 1600
    const alpha = Math.max(0, Math.min(0.9, 1 - age))
    ctx.strokeStyle = `rgba(87, 197, 138, ${alpha.toFixed(2)})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawJarvisOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bob: Point2D,
): void {
  const srcW = videoEl.videoWidth
  const srcH = videoEl.videoHeight
  if (srcW <= 0 || srcH <= 0) return

  const gOut = state.gestureOutput

  // Highlight bob when hand cursor approaches or grabs it
  if (gOut.isHoveringBob || gOut.state === 'grabbed') {
    ctx.save()
    const color = gOut.state === 'grabbed' ? 'rgba(126, 232, 255, 0.92)' : 'rgba(229, 190, 103, 0.9)'
    ctx.strokeStyle = color
    ctx.lineWidth = 2.5
    ctx.setLineDash([7, 5])
    ctx.beginPath()
    ctx.arc(bob.x, bob.y, 34, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // The hand skeleton is always shown while Privacy Mode is on.
  if ((state.privacyMode || state.showSkeleton) && state.handLandmarks.length >= 21) {
    const mapped = state.handLandmarks.map(lm =>
      mapHandLandmarkToViewport(lm, {
        viewW: width,
        viewH: height,
        srcW,
        srcH,
        mirroredX: state.mirrorVideo,
      }),
    )

    ctx.save()
    ctx.strokeStyle =
      gOut.state === 'grabbed' ? 'rgba(126, 232, 255, 0.72)' : 'rgba(87, 197, 138, 0.55)'
    ctx.lineWidth = 1.8
    for (const [aIdx, bIdx] of HAND_CONNECTIONS) {
      const a = mapped[aIdx]
      const b = mapped[bIdx]
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }

    for (let i = 0; i < mapped.length; i += 1) {
      const pt = mapped[i]
      const isPinchTip = i === 4 || i === 8
      ctx.fillStyle = isPinchTip ? '#e5be67' : 'rgba(126, 232, 255, 0.85)'
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, isPinchTip ? 4.5 : 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // Subtle JARVIS cursor at thumb/index midpoint
  if (gOut.cursorView) {
    const c = gOut.cursorView
    const ringColor =
      gOut.state === 'grabbed'
        ? '#7ee8ff'
        : gOut.state === 'hover'
          ? '#e5be67'
          : gOut.state === 'released'
            ? '#57c58a'
            : 'rgba(126, 232, 255, 0.88)'

    ctx.save()
    ctx.strokeStyle = ringColor
    ctx.lineWidth = 2.2
    const outerR = gOut.isPinching ? 13 : 18
    for (let k = 0; k < 4; k += 1) {
      const start = (k * Math.PI) / 2 + 0.2
      const end = start + Math.PI / 2 - 0.4
      ctx.beginPath()
      ctx.arc(c.x, c.y, outerR, start, end)
      ctx.stroke()
    }

    ctx.fillStyle = ringColor
    ctx.beginPath()
    ctx.arc(c.x, c.y, gOut.isPinching ? 4.5 : 3, 0, Math.PI * 2)
    ctx.fill()

    const stateTag =
      gOut.state === 'grabbed'
        ? 'GRABBED'
        : gOut.state === 'hover'
          ? 'PINCH TO GRAB'
          : gOut.state === 'released'
            ? 'RELEASED'
            : 'READY'
    ctx.font = '700 10px ui-monospace, monospace'
    ctx.fillStyle = ringColor
    ctx.fillText(stateTag, c.x + outerR + 7, c.y + 3)
    ctx.restore()
  }
}

function renderOverlay(width: number, height: number, nowPerfMs: number): void {
  overlayCtx.clearRect(0, 0, width, height)

  if (state.labMode === 'ar-virtual') {
    const { pivot, bob, radiusPx } = simulator.getPivotAndBob(width, height)
    drawProtractorAndPlumb(overlayCtx, pivot, radiusPx, height)
    drawMotionTrail(overlayCtx, nowPerfMs)

    simulator.renderApparatus(overlayCtx, width, height, {
      showBackdrop: false,
      isGrabbed: state.arIsGrabbed,
    })

    if (handTrackingEnabled() && state.cameraState === 'active') {
      drawJarvisOverlay(overlayCtx, width, height, bob)
    }

    // Subtle drag handle callout on virtual bob when grabbed or paused
    const angleDeg = simulator.getAngleDeg()
    if (state.arIsGrabbed || !simulator.isRunning()) {
      drawMarker(
        overlayCtx,
        bob,
        'Virtual Bob',
        '#e5be67',
        `${angleDeg >= 0 ? '+' : ''}${angleDeg.toFixed(1)}°`,
      )
    }
    return
  }

  const pivot = state.pivot
  const bob = state.bob
  if (!pivot) return

  const radius = bob ? Math.max(24, distancePx(pivot, bob)) : Math.min(width, height) * 0.34
  drawProtractorAndPlumb(overlayCtx, pivot, radius, height)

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

  drawMotionTrail(overlayCtx, nowPerfMs)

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
  const dtSec = Math.min(0.05, Math.max(0.001, (nowPerfMs - lastFramePerfMs) / 1000))
  lastFramePerfMs = nowPerfMs

  const { width, height } = resizeCanvasesIfNeeded()

  if (state.labMode === 'ar-virtual') {
    // Throttled on-device MediaPipe hand tracking (~22 Hz max) so simulation rendering stays smooth
    if (
      handTrackingEnabled() &&
      state.cameraState === 'active' &&
      handLandmarker.getStatus() === 'ready' &&
      state.draggingTarget === null &&
      nowPerfMs - state.lastHandInferPerfMs >= 45
    ) {
      state.lastHandInferPerfMs = nowPerfMs
      const sample = handLandmarker.detectFrame(videoEl, nowPerfMs)
      if (sample !== null) {
        const { pivot, bob } = simulator.getPivotAndBob(width, height)
        if (sample.detected) {
          state.handLandmarks = sample.landmarks
          const pinch = computeNormalizedPinchMetrics(sample.landmarks)
          const cursorView =
            pinch && videoEl.videoWidth > 0 && videoEl.videoHeight > 0
              ? mapHandLandmarkToViewport(pinch.midpointNorm, {
                  viewW: width,
                  viewH: height,
                  srcW: videoEl.videoWidth,
                  srcH: videoEl.videoHeight,
                  mirroredX: state.mirrorVideo,
                })
              : null
          state.gestureOutput = jarvisGesture.update({
            nowMs: nowPerfMs,
            handDetected: true,
            confidence: sample.confidence,
            cursorView,
            normalizedPinchRatio: pinch?.normalizedPinchRatio ?? null,
            bobView: bob,
          })
        } else {
          state.handLandmarks = []
          state.gestureOutput = jarvisGesture.update({
            nowMs: nowPerfMs,
            handDetected: false,
            confidence: 0,
            cursorView: null,
            normalizedPinchRatio: null,
            bobView: bob,
          })
        }

        const gOut = state.gestureOutput
        if (gOut.shouldGrabBob) {
          state.arIsGrabbed = true
          simulator.setRunning(false)
          state.trail = []
        }
        if (gOut.shouldMoveGrabbedBob && gOut.cursorView) {
          const pulledAngle = Math.max(-60, Math.min(60, angleFromVerticalDeg(pivot, gOut.cursorView)))
          simulator.setAngleDeg(pulledAngle, true)
          state.arReleaseAngleDeg = Math.max(2, Math.round(Math.abs(pulledAngle)))
        }
        if (gOut.shouldReleaseBob) {
          state.arIsGrabbed = false
          arCycleDetector.reset()
          state.arElapsedSec = 0
          state.trail = []
          simulator.releaseFromCurrentAngle()
          if (gOut.releaseReason === 'hand-lost') {
            showToast('Hand tracking lost — pendulum released safely')
          }
        }
      }
    }

    if (simulator.isRunning() && !state.arIsGrabbed) {
      simulator.step(dtSec)
      state.arElapsedSec += dtSec
      const angle = simulator.getAngleDeg()
      arCycleDetector.push(nowPerfMs, angle)
      const { bob } = simulator.getPivotAndBob(width, height)
      state.trail.push({ x: bob.x, y: bob.y, timeMs: nowPerfMs })
    }
    state.trail = state.trail.filter(pt => nowPerfMs - pt.timeMs <= 1600)
    syncUI()
  } else {
    if (state.labMode === 'virtual-bench') {
      simulator.step(dtSec)
      simulator.render(simCtx, width, height)
    }

    if (state.stopwatchRunning) {
      timerReadout.textContent = `${getElapsedStopwatchSec(nowPerfMs).toFixed(2).padStart(5, '0')} s`
    }

    // P1 Auto-Tracking at ~30 Hz
    if (state.autoTrackEnabled && tracker.getTarget() && nowPerfMs - state.lastAnalysisPerfMs >= 30) {
      state.lastAnalysisPerfMs = nowPerfMs
      const sourceEl = state.labMode === 'physical' ? videoEl : simCanvas
      const radiusView = state.pivot && state.bob ? distancePx(state.pivot, state.bob) : null
      const res = tracker.trackFrame(sourceEl, width, height, state.pivot, radiusView)
      state.lastTracking = res

      if (res.found && res.positionView && state.pivot) {
        const angle = angleFromVerticalDeg(state.pivot, res.positionView)
        state.trackedAngleDeg = angle
        physicalCycleDetector.push(nowPerfMs, angle)
        state.trail.push({ x: res.positionView.x, y: res.positionView.y, timeMs: nowPerfMs })
      } else {
        state.trackedAngleDeg = null
      }

      state.trail = state.trail.filter(pt => nowPerfMs - pt.timeMs <= 1600)
      syncUI()
    }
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
  const sourceEl = state.labMode === 'physical' ? videoEl : simCanvas
  const target = tracker.sampleColorAtViewPoint(sourceEl, pt, rect.width, rect.height)
  if (!target) {
    showToast('Unable to sample color yet — wait for frame to load.')
    return false
  }
  physicalCycleDetector.reset()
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
  const rect = viewportEl.getBoundingClientRect()

  if (state.labMode === 'ar-virtual') {
    const { pivot, bob } = simulator.getPivotAndBob(rect.width, rect.height)

    // Grab bob to displace and release
    if (distancePx(pt, bob) <= 42) {
      state.draggingTarget = 'ar-bob'
      state.arIsGrabbed = true
      simulator.setRunning(false)
      state.trail = []
      const pulledAngle = Math.max(-60, Math.min(60, angleFromVerticalDeg(pivot, pt)))
      simulator.setAngleDeg(pulledAngle, true)
      state.arReleaseAngleDeg = Math.round(Math.abs(pulledAngle))
      overlayCanvas.setPointerCapture(ev.pointerId)
      syncUI()
      return
    }

    // Grab pivot or tap anywhere in camera view to reposition virtual pendulum
    simulator.setCustomPivot(pt)
    state.draggingTarget = 'ar-pivot'
    state.trail = []
    overlayCanvas.setPointerCapture(ev.pointerId)
    showToast('Positioned virtual apparatus')
    syncUI()
    return
  }

  if (state.toolMode === 'pick-color') {
    sampleColorFromPoint(pt)
    return
  }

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
  const rect = viewportEl.getBoundingClientRect()

  if (state.draggingTarget === 'ar-bob') {
    const { pivot } = simulator.getPivotAndBob(rect.width, rect.height)
    const pulledAngle = Math.max(-60, Math.min(60, angleFromVerticalDeg(pivot, pt)))
    simulator.setAngleDeg(pulledAngle, true)
    state.arReleaseAngleDeg = Math.max(2, Math.round(Math.abs(pulledAngle)))
    syncUI()
    return
  }

  if (state.draggingTarget === 'ar-pivot') {
    simulator.setCustomPivot(pt)
    syncUI()
    return
  }

  if (state.draggingTarget === 'pivot') {
    state.pivot = pt
  } else if (state.draggingTarget === 'bob') {
    state.bob = pt
  }
  syncUI()
})

function endPointerDrag(ev: PointerEvent): void {
  if (!state.draggingTarget) return

  if (state.draggingTarget === 'ar-bob') {
    state.arIsGrabbed = false
    arCycleDetector.reset()
    state.arElapsedSec = 0
    state.trail = []
    simulator.releaseFromCurrentAngle()
    syncUI()
  }

  state.draggingTarget = null
  if (overlayCanvas.hasPointerCapture(ev.pointerId)) {
    overlayCanvas.releasePointerCapture(ev.pointerId)
  }
}

overlayCanvas.addEventListener('pointerup', endPointerDrag)
overlayCanvas.addEventListener('pointercancel', endPointerDrag)

// 3-Mode switcher
for (const btn of [modeArBtn, modePhysicalBtn, modeBenchBtn]) {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.labMode as LabMode
    if (mode) switchLabMode(mode)
  })
}

// AR Virtual Lab controls
arAngleSlider.addEventListener('input', () => {
  const angle = Number(arAngleSlider.value)
  state.arReleaseAngleDeg = angle
  simulator.setAngleDeg(angle, true)
  arCycleDetector.reset()
  state.arElapsedSec = 0
  state.trail = []
  syncUI()
})

arReleaseBtn.addEventListener('click', () => {
  resetArSession(false)
  syncUI()
})

arPauseBtn.addEventListener('click', () => {
  simulator.setRunning(!simulator.isRunning())
  syncUI()
})

arRecenterBtn.addEventListener('click', () => {
  state.arReleaseAngleDeg = 14
  resetArSession(true)
  showToast('Reset & centered virtual apparatus')
  syncUI()
})

function syncHandTracking(): void {
  if (!handTrackingEnabled()) {
    if (state.gestureOutput.state === 'grabbed') {
      state.arIsGrabbed = false
      simulator.releaseFromCurrentAngle()
    }
    jarvisGesture.reset()
    state.handLandmarks = []
    state.gestureOutput = emptyGestureOutput
  } else {
    void initGestureModel()
  }
  syncUI()
}

privacyToggleBtn.addEventListener('click', () => {
  state.privacyMode = !state.privacyMode
  applyPrivacyMode()
  const url = new URL(window.location.href)
  if (state.privacyMode) url.searchParams.set('privacy', '1')
  else url.searchParams.delete('privacy')
  window.history.replaceState(window.history.state, '', url)
  syncHandTracking()
})

gestureToggleBtn.addEventListener('click', () => {
  state.gestureEnabled = !state.gestureEnabled
  syncHandTracking()
})

skeletonToggleBtn.addEventListener('click', () => {
  state.showSkeleton = !state.showSkeleton
  syncUI()
})

mirrorToggleBtn.addEventListener('click', () => {
  state.mirrorUserOverrode = true
  state.mirrorVideo = !state.mirrorVideo
  jarvisGesture.reset()
  syncUI()
})

// Physical / Virtual Bench Tool & Tab switching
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
  if (!tracker.getTarget() && state.labMode === 'virtual-bench') {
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
  const lengthCm = Math.max(MIN_PENDULUM_LENGTH_CM, Math.min(MAX_PENDULUM_LENGTH_CM, raw))
  if (lengthCm === state.lengthCm) return
  state.lengthCm = lengthCm
  resetMeasurements()
  syncUI()
}

lengthCmInput.addEventListener('input', () => {
  const val = Number(lengthCmInput.value)
  if (val >= MIN_PENDULUM_LENGTH_CM && val <= MAX_PENDULUM_LENGTH_CM) {
    updateLengthCm(val)
  }
})

lengthCmInput.addEventListener('change', () => {
  lengthCmInput.value = String(state.lengthCm)
})

for (const chip of presetChips) {
  chip.addEventListener('click', () => {
    const val = Number(chip.dataset.cm)
    updateLengthCm(val)
    lengthCmInput.value = String(state.lengthCm)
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
  resetStopwatch()
  syncUI()
})

swingPlusBtn.addEventListener('click', () => {
  if (!state.stopwatchRunning && state.stopwatchAccumulatedMs === 0) {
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
  if (state.labMode === 'virtual-bench') {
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
  physicalCycleDetector.reset()
  state.trail = []
  syncUI()
})

hueToleranceSlider.addEventListener('input', () => {
  tracker.setHueTolerance(Number(hueToleranceSlider.value))
})

// Camera retry / Virtual Bench fallback buttons
camStatusBtn.addEventListener('click', () => {
  if (usesCamera(state.labMode)) {
    switchLabMode('virtual-bench')
  } else {
    switchLabMode('ar-virtual')
  }
})

retryCameraBtn.addEventListener('click', () => {
  switchLabMode('ar-virtual')
})

useSimBtn.addEventListener('click', () => {
  clearCameraWaitTimer()
  if (usesCamera(state.labMode)) {
    activateVirtualBench('off', '')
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
    sourceMode: getStorageSourceMode(),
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

  const latest = state.observations[0]
  const alreadySaved =
    latest &&
    latest.lengthCm === state.lengthCm &&
    latest.sourceMode === getStorageSourceMode() &&
    latest.timingMethod === measurement.method &&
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

  const methodLabel =
    measurement.method === 'ar-sim'
      ? 'AR Virtual Apparatus'
      : measurement.method === 'auto-track'
        ? 'Color Auto-Track'
        : 'Manual Stopwatch'
  const modeLabel =
    state.labMode === 'ar-virtual'
      ? 'AR Virtual Lab'
      : state.labMode === 'physical'
        ? 'Live Camera'
        : 'Virtual Bench'

  const smallAngle20 = smallAngleCorrectedPeriod(cmToMeters(state.lengthCm), 20, GRAVITY_STANDARD)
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
        <small>Measured T</small>
        <strong>${measurement.observedSec.toFixed(3)} s</strong>
      </div>
      <div class="discovery-stat">
        <small>Theoretical T</small>
        <strong>${theorySec.toFixed(3)} s</strong>
      </div>
    </div>
    <div class="formula-callout">
      <strong>Deviation:</strong> <code>${dev.signedPct >= 0 ? '+' : ''}${dev.signedPct.toFixed(1)}%</code>
      (${methodLabel}, ${modeLabel})<br/>
      <strong>What you discovered:</strong> A pendulum's period depends on its length <em>L</em> and gravity <em>g</em>—not on the bob's mass. At the same gravity, quadrupling <em>L</em> from 25 cm to 100 cm doubles the theoretical period in the small-angle model.
      <br/><small style="color:#b7c8bc">Note: At θ = 20°, ideal small-angle theory underestimates by ~0.8% (corrected T ≈ ${smallAngle20.toFixed(3)} s).</small>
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
    if (state.labMode === 'ar-virtual') {
      resetArSession(false)
    } else {
      timerResetBtn.click()
      resetAutoBtn.click()
    }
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
        <strong>Three Ways to Investigate:</strong> Use <strong>AR Virtual Lab</strong> directly in your room with no physical kit, <strong>Physical Track</strong> with thread &amp; weight, or <strong>Virtual Bench</strong> offline.
      </div>
      <ul class="guide-list">
        <li class="guide-item"><strong>AR Virtual Lab (No Kit Needed)</strong><p>Tap anywhere on the live camera view to anchor the virtual stand, drag the virtual bob to pull it aside, and release to measure real oscillation physics.</p></li>
        <li class="guide-item"><strong>Physical Materials (Optional)</strong><p>60–100 cm cotton thread · heavy small bob (metal nut, key, stone, or bright clay ball) · tape/chair/doorframe · ruler.</p></li>
        <li class="guide-item"><strong>Measure Length L (in cm)</strong><p>When using a real pendulum, measure from the pivot knot down to the <strong>center of the bob</strong> and enter L in cm.</p></li>
      </ul>
    `
  } else if (state.guideTab === 'investigate') {
    guideTabContent.innerHTML = `
      <ul class="guide-list">
        <li class="guide-item"><strong>1. Position &amp; Pull (AR Virtual Lab)</strong><p>Tap the camera screen to place the apparatus, adjust Length L and Release θ (try ≤ 15° first, then 35°!), or drag the bob directly.</p></li>
        <li class="guide-item"><strong>2. Physical Pendulum Calibration</strong><p>In <strong>Physical Track</strong>, tap <strong>1. Pivot</strong> on the top knot, then <strong>2. Bob</strong> on the hanging weight.</p></li>
        <li class="guide-item"><strong>3. Count &amp; Compare</strong><p>Compare measured period <code>T_obs</code> against <code>T_th = 2π√(L/g)</code>, save trials at different lengths, and unlock <strong>Discover Law</strong>.</p></li>
      </ul>
    `
  } else {
    guideTabContent.innerHTML = `
      <div class="formula-callout">
        <code>T = 2π√(L / g)</code> assumes an ideal simple pendulum with <code>g = 9.81 m/s²</code>. Real setups (and nonlinear swings) differ for five scientific reasons:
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
      const sourceBadge =
        item.sourceMode === 'ar-virtual'
          ? 'AR Virtual Lab'
          : item.sourceMode === 'camera'
            ? 'Physical Camera'
            : 'Virtual Bench'
      const methodBadge =
        item.timingMethod === 'ar-sim'
          ? 'AR Sim'
          : item.timingMethod === 'auto-track'
            ? 'Auto-Track'
            : 'Manual'
      return `
        <div class="log-card">
          <div class="log-card-top">
            <span>${sourceBadge} · ${methodBadge} · ${timeStr}</span>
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

// Cleanup camera tracks and MediaPipe resources when leaving experience
function cleanupResources(): void {
  cameraRequest += 1
  clearCameraWaitTimer()
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
  stopCameraStream()
  handLandmarker.dispose()
}

window.addEventListener('pagehide', cleanupResources)
window.addEventListener('beforeunload', cleanupResources)
exitLensBtn.addEventListener('click', cleanupResources)

// Boot sequence: AR Virtual Lab is the primary mode
applyPrivacyMode()
const urlMode = params.get('mode')
if (urlMode === 'sim') {
  activateVirtualBench('off', 'Virtual Bench started via URL mode. Tap AR Virtual Lab anytime.')
} else if (urlMode === 'physical') {
  void startCameraForMode('physical')
} else {
  simulator.releaseFromAngle(state.arReleaseAngleDeg)
  void startCameraForMode('ar-virtual')
}

syncUI()
rafId = window.requestAnimationFrame(tickFrame)
