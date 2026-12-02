import {
  colorMatchScore,
  distancePx,
  mapCoverToSource,
  mapSourceToCover,
  rgbToHsv,
} from './lens-physics'
import type { HsvColor, Point2D } from './lens-physics'

export interface TrackedColorTarget {
  rgb: [number, number, number]
  hsv: HsvColor
}

export interface TrackingFrameResult {
  found: boolean
  positionView: Point2D | null
  confidence: number // 0..100
  matchedPixels: number
  status: 'locked' | 'weak' | 'lost'
}

export class BobColorTracker {
  private readonly analysisCanvas: HTMLCanvasElement
  private readonly analysisCtx: CanvasRenderingContext2D
  private readonly maxAnalysisWidth = 192
  private target: TrackedColorTarget | null = null
  private lastKnownSourcePos: Point2D | null = null
  private hueToleranceDeg = 26

  constructor() {
    this.analysisCanvas = document.createElement('canvas')
    const ctx = this.analysisCanvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      throw new Error('Unable to initialize 2D analysis context for motion tracking.')
    }
    this.analysisCtx = ctx
  }

  getTarget(): TrackedColorTarget | null {
    return this.target
  }

  setHueTolerance(deg: number): void {
    this.hueToleranceDeg = Math.max(10, Math.min(50, deg))
  }

  getHueTolerance(): number {
    return this.hueToleranceDeg
  }

  clearTarget(): void {
    this.target = null
    this.lastKnownSourcePos = null
  }

  private drawSourceToAnalysis(
    source: HTMLVideoElement | HTMLCanvasElement,
  ): { srcW: number; srcH: number; analysisW: number; analysisH: number } | null {
    const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.width
    const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.height
    if (srcW <= 0 || srcH <= 0) return null

    const scale = Math.min(1, this.maxAnalysisWidth / srcW)
    const analysisW = Math.max(64, Math.round(srcW * scale))
    const analysisH = Math.max(64, Math.round(srcH * scale))

    if (this.analysisCanvas.width !== analysisW || this.analysisCanvas.height !== analysisH) {
      this.analysisCanvas.width = analysisW
      this.analysisCanvas.height = analysisH
    }

    this.analysisCtx.drawImage(source, 0, 0, analysisW, analysisH)
    return { srcW, srcH, analysisW, analysisH }
  }

  /**
   * Samples a small 5x5 patch around the tapped viewport coordinate to lock onto the bob's color.
   */
  sampleColorAtViewPoint(
    source: HTMLVideoElement | HTMLCanvasElement,
    viewPoint: Point2D,
    viewW: number,
    viewH: number,
  ): TrackedColorTarget | null {
    const dims = this.drawSourceToAnalysis(source)
    if (!dims) return null

    const srcPoint = mapCoverToSource(viewPoint, viewW, viewH, dims.srcW, dims.srcH)
    const ax = Math.round((srcPoint.x / dims.srcW) * dims.analysisW)
    const ay = Math.round((srcPoint.y / dims.srcH) * dims.analysisH)

    const radius = 2
    const x0 = Math.max(0, ax - radius)
    const y0 = Math.max(0, ay - radius)
    const x1 = Math.min(dims.analysisW - 1, ax + radius)
    const y1 = Math.min(dims.analysisH - 1, ay + radius)
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    if (w <= 0 || h <= 0) return null

    const data = this.analysisCtx.getImageData(x0, y0, w, h).data
    let rSum = 0
    let gSum = 0
    let bSum = 0
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      rSum += data[i]
      gSum += data[i + 1]
      bSum += data[i + 2]
      count += 1
    }
    if (count === 0) return null

    const rgb: [number, number, number] = [
      Math.round(rSum / count),
      Math.round(gSum / count),
      Math.round(bSum / count),
    ]
    const hsv = rgbToHsv(rgb[0], rgb[1], rgb[2])
    this.target = { rgb, hsv }
    this.lastKnownSourcePos = { x: ax, y: ay }
    return this.target
  }

  /**
   * Finds the bob centroid in the current frame, prioritizing the annular region around the pivot
   * at the calibrated string radius to reject background distractions of a similar color.
   */
  trackFrame(
    source: HTMLVideoElement | HTMLCanvasElement,
    viewW: number,
    viewH: number,
    pivotView: Point2D | null,
    calibratedRadiusView: number | null,
  ): TrackingFrameResult {
    if (!this.target) {
      return { found: false, positionView: null, confidence: 0, matchedPixels: 0, status: 'lost' }
    }
    const dims = this.drawSourceToAnalysis(source)
    if (!dims) {
      return { found: false, positionView: null, confidence: 0, matchedPixels: 0, status: 'lost' }
    }

    const { srcW, srcH, analysisW, analysisH } = dims
    const img = this.analysisCtx.getImageData(0, 0, analysisW, analysisH).data

    let pivotAnalysis: Point2D | null = null
    let radiusAnalysis: number | null = null
    if (pivotView && calibratedRadiusView && calibratedRadiusView > 16) {
      const pSrc = mapCoverToSource(pivotView, viewW, viewH, srcW, srcH)
      pivotAnalysis = {
        x: (pSrc.x / srcW) * analysisW,
        y: (pSrc.y / srcH) * analysisH,
      }
      const scaleViewToSrc = Math.max(viewW / srcW, viewH / srcH)
      radiusAnalysis = ((calibratedRadiusView / scaleViewToSrc) / srcW) * analysisW
    }

    const runSearch = (useConstraint: boolean) => {
      let weightedX = 0
      let weightedY = 0
      let weightSum = 0
      let matched = 0

      // Restrict bounding box around expected pendulum swing if calibrated
      let minX = 0
      let maxX = analysisW - 1
      let minY = 0
      let maxY = analysisH - 1
      const radialMargin = radiusAnalysis ? Math.max(18, radiusAnalysis * 0.34) : 0

      if (useConstraint && pivotAnalysis && radiusAnalysis) {
        const reach = radiusAnalysis + radialMargin
        minX = Math.max(0, Math.floor(pivotAnalysis.x - reach))
        maxX = Math.min(analysisW - 1, Math.ceil(pivotAnalysis.x + reach))
        minY = Math.max(0, Math.floor(pivotAnalysis.y - reach * 0.35))
        maxY = Math.min(analysisH - 1, Math.ceil(pivotAnalysis.y + reach))
      }

      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          if (useConstraint && pivotAnalysis && radiusAnalysis) {
            const distFromPivot = Math.hypot(x - pivotAnalysis.x, y - pivotAnalysis.y)
            if (Math.abs(distFromPivot - radiusAnalysis) > radialMargin) continue
            // Reject points well above the pivot unless swinging nearly horizontal
            if (y < pivotAnalysis.y - radialMargin * 0.5) continue
          }

          const idx = (y * analysisW + x) * 4
          const score = colorMatchScore(
            img[idx],
            img[idx + 1],
            img[idx + 2],
            this.target!.hsv,
            this.hueToleranceDeg,
          )
          if (score <= 0.15) continue

          // Spatial continuity boost near last known position
          let continuityBoost = 1
          if (this.lastKnownSourcePos) {
            const jump = distancePx({ x, y }, this.lastKnownSourcePos)
            if (jump < 26) continuityBoost = 1.45
          }

          const weight = score * continuityBoost
          weightedX += x * weight
          weightedY += y * weight
          weightSum += weight
          matched += 1
        }
      }

      return { weightedX, weightedY, weightSum, matched }
    }

    let search = runSearch(Boolean(pivotAnalysis && radiusAnalysis))
    if (search.matched < 6 && pivotAnalysis && radiusAnalysis) {
      // Fallback: full-frame search in case learner stepped slightly closer/further
      search = runSearch(false)
    }

    if (search.matched < 6 || search.weightSum <= 0) {
      return { found: false, positionView: null, confidence: 0, matchedPixels: search.matched, status: 'lost' }
    }

    const cxAnalysis = search.weightedX / search.weightSum
    const cyAnalysis = search.weightedY / search.weightSum
    this.lastKnownSourcePos = { x: cxAnalysis, y: cyAnalysis }

    const srcPoint: Point2D = {
      x: (cxAnalysis / analysisW) * srcW,
      y: (cyAnalysis / analysisH) * srcH,
    }
    const positionView = mapSourceToCover(srcPoint, viewW, viewH, srcW, srcH)

    // Confidence scales cleanly with matched cluster size and average match strength
    const avgStrength = search.weightSum / search.matched
    const sizeScore = Math.min(1, search.matched / 42)
    const confidence = Math.round(Math.min(100, (sizeScore * 0.58 + Math.min(1, avgStrength) * 0.42) * 100))
    const status = confidence >= 55 ? 'locked' : confidence >= 25 ? 'weak' : 'lost'

    return {
      found: status !== 'lost',
      positionView,
      confidence,
      matchedPixels: search.matched,
      status,
    }
  }
}
