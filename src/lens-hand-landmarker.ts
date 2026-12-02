import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import type { NormalizedLandmark2D } from './lens-gesture'

export type HandModelStatus = 'unloaded' | 'loading' | 'ready' | 'error'

export interface HandDetectionSample {
  detected: boolean
  confidence: number
  landmarks: ReadonlyArray<NormalizedLandmark2D>
}

export class LocalHandLandmarkerService {
  private landmarker: HandLandmarker | null = null
  private status: HandModelStatus = 'unloaded'
  private errorMessage = ''
  private initPromise: Promise<boolean> | null = null
  private lastVideoTime = -1
  private lastTimestampMs = -1

  getStatus(): HandModelStatus {
    return this.status
  }

  getErrorMessage(): string {
    return this.errorMessage
  }

  async ensureInitialized(): Promise<boolean> {
    if (this.status === 'ready' && this.landmarker) return true
    if (this.initPromise) return this.initPromise

    this.status = 'loading'
    this.errorMessage = ''

    this.initPromise = (async () => {
      try {
        const base = import.meta.env.BASE_URL || '/'
        const wasmRoot = `${base}mediapipe/wasm`
        const modelPath = `${base}mediapipe/hand_landmarker.task`
        const vision = await FilesetResolver.forVisionTasks(wasmRoot)

        const createWithDelegate = async (delegate: 'GPU' | 'CPU') =>
          HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 1,
            minHandDetectionConfidence: 0.52,
            minHandPresenceConfidence: 0.52,
            minTrackingConfidence: 0.52,
          })

        try {
          this.landmarker = await createWithDelegate('GPU')
        } catch {
          this.landmarker = await createWithDelegate('CPU')
        }

        this.status = 'ready'
        return true
      } catch (err) {
        this.status = 'error'
        this.errorMessage =
          err instanceof Error && err.message
            ? `Hand model unavailable (${err.message}). Touch controls remain active.`
            : 'Hand model failed to initialize. Touch controls remain active.'
        this.landmarker = null
        return false
      } finally {
        this.initPromise = null
      }
    })()

    return this.initPromise
  }

  detectFrame(video: HTMLVideoElement, nowPerfMs: number): HandDetectionSample | null {
    if (this.status !== 'ready' || !this.landmarker) return null
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) return null

    // Only run inference when a new decoded video frame is available
    if (video.currentTime === this.lastVideoTime) return null
    this.lastVideoTime = video.currentTime

    // MediaPipe requires strictly increasing integer millisecond timestamps
    const ts = Math.max(Math.round(nowPerfMs), this.lastTimestampMs + 1)
    this.lastTimestampMs = ts

    let result: HandLandmarkerResult
    try {
      result = this.landmarker.detectForVideo(video, ts)
    } catch {
      return { detected: false, confidence: 0, landmarks: [] }
    }

    const landmarks = result.landmarks?.[0]
    if (!landmarks || landmarks.length < 21) {
      return { detected: false, confidence: 0, landmarks: [] }
    }

    const score = result.handedness?.[0]?.[0]?.score ?? 0.8
    return {
      detected: true,
      confidence: score,
      landmarks,
    }
  }

  dispose(): void {
    try {
      this.landmarker?.close()
    } catch {
      // Ignore close errors
    }
    this.landmarker = null
    this.status = 'unloaded'
    this.lastVideoTime = -1
    this.lastTimestampMs = -1
  }
}
