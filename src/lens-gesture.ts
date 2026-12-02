import type { Point2D } from './lens-physics'

export interface NormalizedLandmark2D {
  x: number
  y: number
  z?: number
}

export type JarvisGestureState = 'idle' | 'ready' | 'hover' | 'grabbed' | 'released' | 'hand-lost'

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

export interface PinchMetrics {
  midpointNorm: NormalizedLandmark2D
  normalizedPinchRatio: number
  palmScale: number
}

export function mapHandLandmarkToViewport(
  landmark: NormalizedLandmark2D,
  options: {
    viewW: number
    viewH: number
    srcW: number
    srcH: number
    mirroredX?: boolean
  },
): Point2D {
  const { viewW, viewH, srcW, srcH } = options
  if (viewW <= 0 || viewH <= 0 || srcW <= 0 || srcH <= 0) return { x: 0, y: 0 }
  const normX = options.mirroredX ? 1 - landmark.x : landmark.x
  const srcX = normX * srcW
  const srcY = landmark.y * srcH
  const scale = Math.max(viewW / srcW, viewH / srcH)
  const offsetX = (viewW - srcW * scale) / 2
  const offsetY = (viewH - srcH * scale) / 2
  return {
    x: srcX * scale + offsetX,
    y: srcY * scale + offsetY,
  }
}

/**
 * Computes thumb-index midpoint and pinch distance normalized by palm scale
 * so pinch detection stays consistent regardless of hand distance from camera.
 */
export function computeNormalizedPinchMetrics(
  landmarks: ReadonlyArray<NormalizedLandmark2D>,
): PinchMetrics | null {
  if (landmarks.length < 18) return null
  const wrist = landmarks[0]
  const thumbTip = landmarks[4]
  const indexMcp = landmarks[5]
  const indexTip = landmarks[8]
  const middleMcp = landmarks[9]
  const pinkyMcp = landmarks[17]

  const palmSpanA = Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y)
  const palmSpanB = Math.hypot(pinkyMcp.x - indexMcp.x, pinkyMcp.y - indexMcp.y)
  const palmScale = Math.max(palmSpanA, palmSpanB, 1e-4)

  const tipDist = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y)
  return {
    midpointNorm: {
      x: (thumbTip.x + indexTip.x) / 2,
      y: (thumbTip.y + indexTip.y) / 2,
    },
    normalizedPinchRatio: tipDist / palmScale,
    palmScale,
  }
}

export interface GestureFrameInput {
  nowMs: number
  handDetected: boolean
  confidence: number
  cursorView: Point2D | null
  normalizedPinchRatio: number | null
  bobView: Point2D
}

export interface GestureFrameOutput {
  state: JarvisGestureState
  cursorView: Point2D | null
  smoothedPinchRatio: number | null
  isPinching: boolean
  isHoveringBob: boolean
  shouldGrabBob: boolean
  shouldMoveGrabbedBob: boolean
  shouldReleaseBob: boolean
  releaseReason: 'pinch-open' | 'hand-lost' | null
}

export class JarvisGestureController {
  private readonly pinchEnterRatio: number
  private readonly pinchReleaseRatio: number
  private readonly grabRadiusPx: number
  private readonly minConfidence: number
  private readonly cursorAlpha: number
  private readonly ratioAlpha: number
  private readonly handLossGraceMs: number
  private readonly releaseDisplayMs: number

  private currentState: JarvisGestureState = 'idle'
  private smoothedCursor: Point2D | null = null
  private smoothedRatio: number | null = null
  private isPinching = false
  private prevPinching = false
  private lastValidHandMs: number | null = null
  private releasedAtMs: number | null = null

  constructor(options?: {
    pinchEnterRatio?: number
    pinchReleaseRatio?: number
    grabRadiusPx?: number
    minConfidence?: number
    cursorAlpha?: number
    ratioAlpha?: number
    handLossGraceMs?: number
    releaseDisplayMs?: number
  }) {
    this.pinchEnterRatio = options?.pinchEnterRatio ?? 0.44
    this.pinchReleaseRatio = options?.pinchReleaseRatio ?? 0.62
    this.grabRadiusPx = options?.grabRadiusPx ?? 64
    this.minConfidence = options?.minConfidence ?? 0.52
    this.cursorAlpha = options?.cursorAlpha ?? 0.42
    this.ratioAlpha = options?.ratioAlpha ?? 0.48
    this.handLossGraceMs = options?.handLossGraceMs ?? 260
    this.releaseDisplayMs = options?.releaseDisplayMs ?? 650
  }

  reset(): void {
    this.currentState = 'idle'
    this.smoothedCursor = null
    this.smoothedRatio = null
    this.isPinching = false
    this.prevPinching = false
    this.lastValidHandMs = null
    this.releasedAtMs = null
  }

  getState(): JarvisGestureState {
    return this.currentState
  }

  update(input: GestureFrameInput): GestureFrameOutput {
    const validHand =
      input.handDetected &&
      input.confidence >= this.minConfidence &&
      input.cursorView !== null &&
      input.normalizedPinchRatio !== null &&
      Number.isFinite(input.normalizedPinchRatio)

    if (!validHand) {
      // Tolerate brief single-frame MediaPipe dropouts while holding or hovering
      if (
        this.lastValidHandMs !== null &&
        input.nowMs - this.lastValidHandMs <= this.handLossGraceMs &&
        this.smoothedCursor !== null
      ) {
        return {
          state: this.currentState,
          cursorView: this.smoothedCursor,
          smoothedPinchRatio: this.smoothedRatio,
          isPinching: this.isPinching,
          isHoveringBob: this.currentState === 'hover',
          shouldGrabBob: false,
          shouldMoveGrabbedBob: false,
          shouldReleaseBob: false,
          releaseReason: null,
        }
      }

      const wasGrabbed = this.currentState === 'grabbed'
      this.smoothedCursor = null
      this.smoothedRatio = null
      this.isPinching = false
      this.prevPinching = false
      this.currentState = this.lastValidHandMs !== null ? 'hand-lost' : 'idle'

      return {
        state: this.currentState,
        cursorView: null,
        smoothedPinchRatio: null,
        isPinching: false,
        isHoveringBob: false,
        shouldGrabBob: false,
        shouldMoveGrabbedBob: false,
        shouldReleaseBob: wasGrabbed,
        releaseReason: wasGrabbed ? 'hand-lost' : null,
      }
    }

    this.lastValidHandMs = input.nowMs
    const rawCursor = input.cursorView!
    const rawRatio = input.normalizedPinchRatio!

    if (this.smoothedCursor === null) {
      this.smoothedCursor = { ...rawCursor }
    } else {
      this.smoothedCursor = {
        x: this.smoothedCursor.x + this.cursorAlpha * (rawCursor.x - this.smoothedCursor.x),
        y: this.smoothedCursor.y + this.cursorAlpha * (rawCursor.y - this.smoothedCursor.y),
      }
    }

    if (this.smoothedRatio === null) {
      this.smoothedRatio = rawRatio
    } else {
      this.smoothedRatio = this.smoothedRatio + this.ratioAlpha * (rawRatio - this.smoothedRatio)
    }

    // Pinch hysteresis
    this.prevPinching = this.isPinching
    if (!this.isPinching && this.smoothedRatio <= this.pinchEnterRatio) {
      this.isPinching = true
    } else if (this.isPinching && this.smoothedRatio >= this.pinchReleaseRatio) {
      this.isPinching = false
    }

    const pinchJustStarted = this.isPinching && !this.prevPinching
    const pinchJustEnded = !this.isPinching && this.prevPinching
    const distToBob = Math.hypot(
      input.bobView.x - this.smoothedCursor.x,
      input.bobView.y - this.smoothedCursor.y,
    )
    const isNearBob = distToBob <= this.grabRadiusPx

    let shouldGrabBob = false
    let shouldMoveGrabbedBob = false
    let shouldReleaseBob = false
    let releaseReason: 'pinch-open' | 'hand-lost' | null = null

    if (this.currentState === 'grabbed') {
      if (pinchJustEnded || !this.isPinching) {
        this.currentState = 'released'
        this.releasedAtMs = input.nowMs
        shouldReleaseBob = true
        releaseReason = 'pinch-open'
      } else {
        shouldMoveGrabbedBob = true
      }
    } else if (pinchJustStarted && isNearBob) {
      this.currentState = 'grabbed'
      this.releasedAtMs = null
      shouldGrabBob = true
      shouldMoveGrabbedBob = true
    } else if (
      this.currentState === 'released' &&
      this.releasedAtMs !== null &&
      input.nowMs - this.releasedAtMs <= this.releaseDisplayMs
    ) {
      // Keep brief 'released' feedback visible before returning to hover/ready
    } else {
      this.currentState = isNearBob ? 'hover' : 'ready'
    }

    return {
      state: this.currentState,
      cursorView: this.smoothedCursor,
      smoothedPinchRatio: this.smoothedRatio,
      isPinching: this.isPinching,
      isHoveringBob: this.currentState === 'hover',
      shouldGrabBob,
      shouldMoveGrabbedBob,
      shouldReleaseBob,
      releaseReason,
    }
  }
}
