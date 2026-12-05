export const GRAVITY_STANDARD = 9.81 // m/s^2 (standard school physics acceleration due to gravity)
export const MIN_PENDULUM_LENGTH_CM = 5
export const MAX_PENDULUM_LENGTH_CM = 500

export interface Point2D {
  x: number
  y: number
}

export interface HsvColor {
  h: number // 0..360
  s: number // 0..1
  v: number // 0..1
}

export interface DeviationMetrics {
  deltaSec: number
  signedPct: number
  absPct: number
}

export function cmToMeters(cm: number): number {
  return cm / 100
}

export function metersToCm(meters: number): number {
  return meters * 100
}

export function theoreticalPeriod(lengthMeters: number, gravity: number = GRAVITY_STANDARD): number {
  if (!Number.isFinite(lengthMeters) || !Number.isFinite(gravity) || lengthMeters <= 0 || gravity <= 0) {
    return Number.NaN
  }
  return 2 * Math.PI * Math.sqrt(lengthMeters / gravity)
}

export function theoreticalFrequency(lengthMeters: number, gravity: number = GRAVITY_STANDARD): number {
  const period = theoreticalPeriod(lengthMeters, gravity)
  return Number.isFinite(period) && period > 0 ? 1 / period : Number.NaN
}

export function smallAngleCorrectedPeriod(
  lengthMeters: number,
  maxAngleDeg: number,
  gravity: number = GRAVITY_STANDARD,
): number {
  const base = theoreticalPeriod(lengthMeters, gravity)
  if (!Number.isFinite(base)) return Number.NaN
  const theta = (Math.abs(maxAngleDeg) * Math.PI) / 180
  return base * (1 + (theta * theta) / 16 + (11 * theta ** 4) / 3072)
}

export function observedPeriod(elapsedSeconds: number, oscillations: number): number | null {
  if (!Number.isFinite(elapsedSeconds) || !Number.isFinite(oscillations)) return null
  if (elapsedSeconds <= 0 || oscillations < 1) return null
  return elapsedSeconds / oscillations
}

export function percentageDeviation(observed: number, theoretical: number): DeviationMetrics | null {
  if (!Number.isFinite(observed) || !Number.isFinite(theoretical) || theoretical <= 0 || observed <= 0) {
    return null
  }
  const deltaSec = observed - theoretical
  const signedPct = (deltaSec / theoretical) * 100
  return {
    deltaSec,
    signedPct,
    absPct: Math.abs(signedPct),
  }
}

export function distancePx(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Angle in degrees measured from the downward vertical axis through the pivot.
 * 0° is straight down; positive is right of vertical; negative is left of vertical.
 */
export function angleFromVerticalDeg(pivot: Point2D, bob: Point2D): number {
  const dx = bob.x - pivot.x
  const dy = bob.y - pivot.y
  if (dx === 0 && dy === 0) return 0
  return (Math.atan2(dx, dy) * 180) / Math.PI
}

export function equilibriumPoint(pivot: Point2D, radiusPx: number): Point2D {
  return { x: pivot.x, y: pivot.y + Math.max(0, radiusPx) }
}

/**
 * Maps a point from an `object-fit: cover` viewport into source video/canvas pixel coordinates.
 */
export function mapCoverToSource(
  point: Point2D,
  viewW: number,
  viewH: number,
  srcW: number,
  srcH: number,
): Point2D {
  if (viewW <= 0 || viewH <= 0 || srcW <= 0 || srcH <= 0) return { x: 0, y: 0 }
  const scale = Math.max(viewW / srcW, viewH / srcH)
  const drawnW = srcW * scale
  const drawnH = srcH * scale
  const offsetX = (viewW - drawnW) / 2
  const offsetY = (viewH - drawnH) / 2
  return {
    x: (point.x - offsetX) / scale,
    y: (point.y - offsetY) / scale,
  }
}

/**
 * Inverse of `mapCoverToSource`: maps source video/canvas pixel coordinates to viewport coordinates.
 */
export function mapSourceToCover(
  point: Point2D,
  viewW: number,
  viewH: number,
  srcW: number,
  srcH: number,
): Point2D {
  if (viewW <= 0 || viewH <= 0 || srcW <= 0 || srcH <= 0) return { x: 0, y: 0 }
  const scale = Math.max(viewW / srcW, viewH / srcH)
  const drawnW = srcW * scale
  const drawnH = srcH * scale
  const offsetX = (viewW - drawnW) / 2
  const offsetY = (viewH - drawnH) / 2
  return {
    x: point.x * scale + offsetX,
    y: point.y * scale + offsetY,
  }
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = Math.max(0, Math.min(255, r)) / 255
  const gn = Math.max(0, Math.min(255, g)) / 255
  const bn = Math.max(0, Math.min(255, b)) / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min

  let h = 0
  if (delta > 1e-6) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6)
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2)
    } else {
      h = 60 * ((rn - gn) / delta + 4)
    }
    if (h < 0) h += 360
  }

  const s = max === 0 ? 0 : delta / max
  return { h, s, v: max }
}

export function hueDifferenceDeg(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2) % 360
  return diff > 180 ? 360 - diff : diff
}

/**
 * Returns a 0..1 similarity score between an RGB pixel and a target HSV color.
 * Rejects very dark or washed-out pixels when target color is chromatic.
 */
export function colorMatchScore(
  r: number,
  g: number,
  b: number,
  target: HsvColor,
  hueToleranceDeg: number = 24,
  minSat: number = 0.22,
  minVal: number = 0.16,
): number {
  const hsv = rgbToHsv(r, g, b)
  if (hsv.v < minVal) return 0

  // If target itself is low-saturation (e.g. white/gray bob), compare saturation + value distance
  if (target.s < 0.18) {
    if (hsv.s > 0.28) return 0
    const vDiff = Math.abs(hsv.v - target.v)
    return vDiff > 0.26 ? 0 : Math.max(0, 1 - vDiff / 0.26)
  }

  if (hsv.s < minSat) return 0
  const hueDiff = hueDifferenceDeg(hsv.h, target.h)
  if (hueDiff > hueToleranceDeg) return 0

  const satDiff = Math.abs(hsv.s - target.s)
  if (satDiff > 0.55) return 0

  const hueScore = 1 - hueDiff / hueToleranceDeg
  const satScore = 1 - satDiff / 0.55
  return hueScore * 0.78 + satScore * 0.22
}

export interface CycleSnapshot {
  count: number
  lastPeriodSec: number | null
  estimatedPeriodSec: number | null
  peakAngleDeg: number
  recentPeriodsSec: number[]
}

/**
 * Detects complete pendulum oscillations from a stream of timestamped angles (in degrees).
 * Uses hysteresis around 0° and linear zero-crossing interpolation for sub-frame precision.
 */
export class OscillationCycleDetector {
  private armedSide: 'negative' | 'positive' | null = null
  private prevAngle: number | null = null
  private prevTimeMs: number | null = null
  private lastCrossingMs: number | null = null
  private count = 0
  private periodsSec: number[] = []
  private peakAngleDeg = 0
  private readonly armThresholdDeg: number
  private readonly triggerThresholdDeg: number
  private readonly minPeriodSec: number
  private readonly maxPeriodSec: number

  constructor(options?: {
    armThresholdDeg?: number
    triggerThresholdDeg?: number
    minPeriodSec?: number
    maxPeriodSec?: number
  }) {
    this.armThresholdDeg = options?.armThresholdDeg ?? 2.5
    this.triggerThresholdDeg = options?.triggerThresholdDeg ?? 0.5
    this.minPeriodSec = options?.minPeriodSec ?? 0.25
    this.maxPeriodSec = options?.maxPeriodSec ?? 6.0
  }

  reset(): void {
    this.armedSide = null
    this.prevAngle = null
    this.prevTimeMs = null
    this.lastCrossingMs = null
    this.count = 0
    this.periodsSec = []
    this.peakAngleDeg = 0
  }

  push(timestampMs: number, angleDeg: number): CycleSnapshot {
    if (!Number.isFinite(timestampMs) || !Number.isFinite(angleDeg)) {
      return this.getSnapshot()
    }

    const absAngle = Math.abs(angleDeg)
    if (absAngle > this.peakAngleDeg) {
      this.peakAngleDeg = absAngle
    }

    if (angleDeg <= -this.armThresholdDeg) {
      this.armedSide = 'negative'
    } else if (this.armedSide === 'negative' && angleDeg >= this.triggerThresholdDeg) {
      let crossingMs = timestampMs
      if (this.prevAngle !== null && this.prevTimeMs !== null && angleDeg !== this.prevAngle) {
        const fraction = (0 - this.prevAngle) / (angleDeg - this.prevAngle)
        const clamped = Math.max(0, Math.min(1, fraction))
        crossingMs = this.prevTimeMs + clamped * (timestampMs - this.prevTimeMs)
      }

      if (this.lastCrossingMs !== null) {
        const periodSec = (crossingMs - this.lastCrossingMs) / 1000
        if (periodSec >= this.minPeriodSec && periodSec <= this.maxPeriodSec) {
          this.count += 1
          this.periodsSec.push(periodSec)
          if (this.periodsSec.length > 12) {
            this.periodsSec.shift()
          }
          this.lastCrossingMs = crossingMs
        } else if (periodSec > this.maxPeriodSec) {
          // Restart cycle baseline after a long pause or tracking loss
          this.lastCrossingMs = crossingMs
        }
      } else {
        this.lastCrossingMs = crossingMs
      }

      this.armedSide = 'positive'
    }

    this.prevAngle = angleDeg
    this.prevTimeMs = timestampMs
    return this.getSnapshot()
  }

  getSnapshot(): CycleSnapshot {
    const lastPeriodSec = this.periodsSec.length > 0 ? this.periodsSec[this.periodsSec.length - 1] : null
    let estimatedPeriodSec: number | null = null
    if (this.periodsSec.length > 0) {
      const sorted = [...this.periodsSec].sort((a, b) => a - b)
      const mid = Math.floor(sorted.length / 2)
      estimatedPeriodSec = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
    }
    return {
      count: this.count,
      lastPeriodSec,
      estimatedPeriodSec,
      peakAngleDeg: this.peakAngleDeg,
      recentPeriodsSec: [...this.periodsSec],
    }
  }
}

export interface ModelLimitation {
  title: string
  detail: string
}

export const IDEAL_PENDULUM_LIMITATIONS: ModelLimitation[] = [
  {
    title: 'Small-angle approximation (θ ≤ 15°)',
    detail: 'T = 2π√(L/g) assumes sin θ ≈ θ. Swinging wider than 15° increases the real period slightly.',
  },
  {
    title: 'Point-mass bob & center of mass',
    detail: 'Measure L from the pivot point to the center of mass of the bob, not just the string length.',
  },
  {
    title: 'Massless, stretch-free string',
    detail: 'Heavy twine, elastic ribbon, or slipping knots change the effective length L during motion.',
  },
  {
    title: 'Air resistance & pivot friction',
    detail: 'Real pendulums lose energy to air drag and rubbing at the support, damping amplitude over time.',
  },
  {
    title: 'Reaction time & perspective parallax',
    detail: 'Timing 10 oscillations instead of 1 divides human start/stop error by 10. Keep the camera square to the swing plane.',
  },
]
