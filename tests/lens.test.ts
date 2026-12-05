import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GRAVITY_STANDARD,
  OscillationCycleDetector,
  angleFromVerticalDeg,
  cmToMeters,
  colorMatchScore,
  distancePx,
  mapCoverToSource,
  mapSourceToCover,
  observedPeriod,
  percentageDeviation,
  rgbToHsv,
  smallAngleCorrectedPeriod,
  theoreticalFrequency,
  theoreticalPeriod,
} from '../src/lens-physics.ts'
import {
  OBSERVATIONS_STORAGE_KEY,
  clearObservations,
  deleteObservation,
  loadObservations,
  saveObservation,
} from '../src/lens-storage.ts'
import {
  getActiveVideoTrackInfo,
  inferDefaultMirrorVideo,
  requestRearCamera,
  stopMediaStream,
} from '../src/lens-camera.ts'
import { PendulumSimulator } from '../src/lens-simulator.ts'
import {
  JarvisGestureController,
  computeNormalizedPinchMetrics,
  mapHandLandmarkToViewport,
} from '../src/lens-gesture.ts'
import type { NormalizedLandmark2D } from '../src/lens-gesture.ts'

class MemoryStorage implements Storage {
  private data = new Map<string, string>()

  get length(): number {
    return this.data.size
  }

  clear(): void {
    this.data.clear()
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }

  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null
  }

  removeItem(key: string): void {
    this.data.delete(key)
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
}

test('theoreticalPeriod computes T = 2π√(L/g) accurately', () => {
  const L = 1.0 // 100 cm
  const expected = 2 * Math.PI * Math.sqrt(1.0 / GRAVITY_STANDARD)
  const actual = theoreticalPeriod(L)
  assert.ok(Math.abs(actual - expected) < 1e-12)
  assert.ok(Math.abs(actual - 2.00606668) < 1e-6)

  // Quarter length halves the period
  const t25 = theoreticalPeriod(cmToMeters(25))
  assert.ok(Math.abs(t25 - actual / 2) < 1e-12)

  // Frequency is 1 / T
  assert.ok(Math.abs(theoreticalFrequency(L) - 1 / actual) < 1e-12)

  // Invalid inputs return NaN
  assert.ok(Number.isNaN(theoreticalPeriod(0)))
  assert.ok(Number.isNaN(theoreticalPeriod(-0.5)))
  assert.ok(Number.isNaN(theoreticalPeriod(1, 0)))
})

test('observedPeriod and percentageDeviation handle valid and edge inputs', () => {
  assert.equal(observedPeriod(14.2, 10), 1.42)
  assert.equal(observedPeriod(10, 0), null)
  assert.equal(observedPeriod(0, 5), null)
  assert.equal(observedPeriod(-2, 5), null)

  const dev = percentageDeviation(1.47, 1.4)
  assert.ok(dev !== null)
  assert.ok(Math.abs(dev.deltaSec - 0.07) < 1e-12)
  assert.ok(Math.abs(dev.signedPct - 5.0) < 1e-10)
  assert.ok(Math.abs(dev.absPct - 5.0) < 1e-10)

  const negDev = percentageDeviation(1.33, 1.4)
  assert.ok(negDev !== null)
  assert.ok(Math.abs(negDev.signedPct + 5.0) < 1e-10)
  assert.ok(Math.abs(negDev.absPct - 5.0) < 1e-10)

  assert.equal(percentageDeviation(0, 1.4), null)
})

test('smallAngleCorrectedPeriod reflects finite-amplitude increase', () => {
  const t0 = theoreticalPeriod(0.5)
  const t10 = smallAngleCorrectedPeriod(0.5, 10)
  const t30 = smallAngleCorrectedPeriod(0.5, 30)
  assert.ok(t10 > t0)
  assert.ok(t30 > t10)
  // At 30 deg (~0.5236 rad), correction is ~1.74%
  const ratio = t30 / t0 - 1
  assert.ok(ratio > 0.016 && ratio < 0.019)
})

test('geometry, angleFromVerticalDeg, and object-fit cover mapping are consistent', () => {
  const pivot = { x: 200, y: 100 }
  assert.ok(Math.abs(angleFromVerticalDeg(pivot, { x: 200, y: 300 }) - 0) < 1e-9)
  assert.ok(Math.abs(angleFromVerticalDeg(pivot, { x: 300, y: 200 }) - 45) < 1e-9)
  assert.ok(Math.abs(angleFromVerticalDeg(pivot, { x: 100, y: 200 }) + 45) < 1e-9)
  assert.equal(distancePx(pivot, { x: 203, y: 104 }), 5)

  // Round-trip cover coordinate mapping (1280x720 source inside 390x844 mobile portrait viewport)
  const pt = { x: 195, y: 422 }
  const src = mapCoverToSource(pt, 390, 844, 1280, 720)
  const back = mapSourceToCover(src, 390, 844, 1280, 720)
  assert.ok(Math.abs(back.x - pt.x) < 1e-9)
  assert.ok(Math.abs(back.y - pt.y) < 1e-9)
})

test('rgbToHsv and colorMatchScore match target hue and reject unrelated colors', () => {
  const orangeHsv = rgbToHsv(230, 81, 44)
  assert.ok(orangeHsv.h >= 8 && orangeHsv.h <= 18)
  assert.ok(orangeHsv.s > 0.7)

  // Similar bright orange-red under slightly dimmer lighting still matches
  const shadedOrangeScore = colorMatchScore(180, 62, 34, orangeHsv, 24)
  assert.ok(shadedOrangeScore > 0.6)

  // Blue background should score 0
  const blueScore = colorMatchScore(30, 90, 210, orangeHsv, 24)
  assert.equal(blueScore, 0)

  // Very dark shadow should score 0
  const darkScore = colorMatchScore(10, 5, 4, orangeHsv, 24)
  assert.equal(darkScore, 0)
})

test('OscillationCycleDetector measures period accurately from synthetic pendulum waveform', () => {
  const detector = new OscillationCycleDetector()
  const truePeriodSec = 1.42
  const omega = (2 * Math.PI) / truePeriodSec

  // Sample at 30 fps for 8 seconds
  let snap = detector.getSnapshot()
  for (let ms = 0; ms <= 8000; ms += 33) {
    const t = ms / 1000
    const angleDeg = 14 * Math.sin(omega * t)
    snap = detector.push(ms, angleDeg)
  }

  assert.ok(snap.count >= 4)
  assert.ok(snap.estimatedPeriodSec !== null)
  assert.ok(Math.abs(snap.estimatedPeriodSec! - truePeriodSec) < 0.015)
  assert.ok(snap.peakAngleDeg > 13.5 && snap.peakAngleDeg <= 14.01)
})

test('observation storage saves, loads, filters invalid data, deletes, and clears', () => {
  const storage = new MemoryStorage()
  assert.deepEqual(loadObservations(storage), [])

  saveObservation(
    {
      lengthCm: 50,
      gravity: 9.81,
      oscillations: 10,
      elapsedSec: 14.2,
      observedPeriodSec: 1.42,
      theoreticalPeriodSec: 1.419,
      deviationPct: 0.07,
      sourceMode: 'camera',
      timingMethod: 'manual',
    },
    storage,
  )

  const loaded = loadObservations(storage)
  assert.equal(loaded.length, 1)
  assert.equal(loaded[0].lengthCm, 50)
  assert.equal(loaded[0].sourceMode, 'camera')

  // Inject corrupt entry into storage and ensure invalid records are filtered out safely
  const raw = JSON.parse(storage.getItem(OBSERVATIONS_STORAGE_KEY)!)
  raw.push({ bad: true })
  storage.setItem(OBSERVATIONS_STORAGE_KEY, JSON.stringify(raw))
  assert.equal(loadObservations(storage).length, 1)

  deleteObservation(loaded[0].id, storage)
  assert.equal(loadObservations(storage).length, 0)

  saveObservation(
    {
      lengthCm: 80,
      gravity: 9.81,
      oscillations: 5,
      elapsedSec: 8.95,
      observedPeriodSec: 1.79,
      theoreticalPeriodSec: 1.794,
      deviationPct: -0.22,
      sourceMode: 'simulation',
      timingMethod: 'auto-track',
    },
    storage,
  )
  assert.equal(loadObservations(storage).length, 1)
  clearObservations(storage)
  assert.equal(loadObservations(storage).length, 0)
})

test('camera permission, insecure context, fallback, and stream track cleanup', async () => {
  // 1. Insecure HTTP LAN context (Android constraint)
  const insecureRes = await requestRearCamera({ isSecureContext: false, mediaDevices: null })
  assert.equal(insecureRes.ok, false)
  assert.equal(insecureRes.status, 'insecure')
  assert.match(insecureRes.message, /HTTPS/i)

  // 2. Missing mediaDevices
  const missingRes = await requestRearCamera({ isSecureContext: true, mediaDevices: null })
  assert.equal(missingRes.ok, false)
  assert.equal(missingRes.status, 'unavailable')

  // 3. Permission denied (NotAllowedError) does not mask denial with retry
  const deniedRes = await requestRearCamera({
    isSecureContext: true,
    mediaDevices: {
      getUserMedia: async () => {
        const err = new Error('Permission denied')
        err.name = 'NotAllowedError'
        throw err
      },
    },
  })
  assert.equal(deniedRes.ok, false)
  assert.equal(deniedRes.status, 'denied')
  assert.match(deniedRes.message, /denied/i)

  // 4. Constraint fallback (rear fails with OverconstrainedError -> generic video succeeds)
  let stoppedCount = 0
  const fakeStream = {
    getTracks: () => [
      { stop: () => { stoppedCount += 1 } },
      { stop: () => { stoppedCount += 1 } },
    ],
  } as unknown as MediaStream

  let calls = 0
  const fallbackRes = await requestRearCamera({
    isSecureContext: true,
    mediaDevices: {
      getUserMedia: async constraints => {
        calls += 1
        if (calls === 1) {
          assert.ok(typeof constraints?.video === 'object')
          const err = new Error('Overconstrained')
          err.name = 'OverconstrainedError'
          throw err
        }
        return fakeStream
      },
    },
  })
  assert.equal(fallbackRes.ok, true)
  assert.equal(fallbackRes.status, 'active')
  assert.equal(calls, 2)

  // 5. Cleanup stops every MediaStreamTrack
  stopMediaStream(fallbackRes.stream)
  assert.equal(stoppedCount, 2)
})

test('PendulumSimulator integrates accurate period matching T = 2π√(L/g)', () => {
  const sim = new PendulumSimulator()
  sim.setLengthMeters(0.5)
  sim.releaseFromAngle(12)
  const detector = new OscillationCycleDetector()

  const width = 390
  const height = 420
  let snap = detector.getSnapshot()
  const dt = 1 / 60
  for (let i = 0; i <= 60 * 10; i += 1) {
    sim.step(dt)
    const { pivot, bob } = sim.getPivotAndBob(width, height)
    const angle = angleFromVerticalDeg(pivot, bob)
    snap = detector.push(i * dt * 1000, angle)
  }

  const expectedT = theoreticalPeriod(0.5)
  assert.ok(snap.count >= 5)
  assert.ok(snap.estimatedPeriodSec !== null)
  assert.ok(Math.abs(snap.estimatedPeriodSec! - expectedT) < 0.03)
})

test('PendulumSimulator uses the measured length throughout the Lens input range', () => {
  const simulator = new PendulumSimulator()
  for (const lengthCm of [5, 500]) {
    simulator.setLengthMeters(cmToMeters(lengthCm))
    assert.equal(simulator.getLengthMeters(), cmToMeters(lengthCm))
  }
})

test('PendulumSimulator supports custom pivot placement, touch displacement, and ar-virtual storage', () => {
  const sim = new PendulumSimulator()
  sim.setLengthMeters(0.8)
  sim.setCustomPivot({ x: 140, y: 120 })
  sim.setAngleDeg(28, true)

  assert.equal(sim.isRunning(), false)
  assert.ok(Math.abs(sim.getAngleDeg() - 28) < 1e-6)

  const posBefore = sim.getPivotAndBob(390, 844)
  assert.equal(posBefore.pivot.x, 140)
  assert.equal(posBefore.pivot.y, 120)
  assert.ok(posBefore.bob.x > posBefore.pivot.x)

  sim.releaseFromCurrentAngle()
  assert.equal(sim.isRunning(), true)
  sim.step(0.05)
  assert.ok(sim.getAngleDeg() < 28)

  const storage = new MemoryStorage()
  const saved = saveObservation(
    {
      lengthCm: 80,
      gravity: 9.81,
      oscillations: 4,
      elapsedSec: 7.2,
      observedPeriodSec: 1.8,
      theoreticalPeriodSec: theoreticalPeriod(0.8),
      deviationPct: 0.3,
      sourceMode: 'ar-virtual',
      timingMethod: 'ar-sim',
    },
    storage,
  )
  assert.equal(saved.length, 1)
  assert.equal(saved[0].sourceMode, 'ar-virtual')
  assert.equal(saved[0].timingMethod, 'ar-sim')
})

function makeHandLandmarks(opts: {
  wrist: [number, number]
  middleMcp: [number, number]
  thumbTip: [number, number]
  indexTip: [number, number]
}): NormalizedLandmark2D[] {
  const arr: NormalizedLandmark2D[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }))
  arr[0] = { x: opts.wrist[0], y: opts.wrist[1] }
  arr[4] = { x: opts.thumbTip[0], y: opts.thumbTip[1] }
  arr[5] = { x: opts.middleMcp[0] - 0.04, y: opts.middleMcp[1] }
  arr[8] = { x: opts.indexTip[0], y: opts.indexTip[1] }
  arr[9] = { x: opts.middleMcp[0], y: opts.middleMcp[1] }
  arr[17] = { x: opts.middleMcp[0] + 0.04, y: opts.middleMcp[1] + 0.01 }
  return arr
}

test('computeNormalizedPinchMetrics is scale-invariant and mapHandLandmarkToViewport handles mirroring', () => {
  // Near hand (palm span = 0.20, tip distance = 0.06 -> ratio = 0.30)
  const nearHand = makeHandLandmarks({
    wrist: [0.5, 0.7],
    middleMcp: [0.5, 0.5],
    thumbTip: [0.47, 0.45],
    indexTip: [0.53, 0.45],
  })
  const nearMetrics = computeNormalizedPinchMetrics(nearHand)!
  assert.ok(Math.abs(nearMetrics.normalizedPinchRatio - 0.3) < 1e-6)
  assert.ok(Math.abs(nearMetrics.midpointNorm.x - 0.5) < 1e-6)
  assert.ok(Math.abs(nearMetrics.midpointNorm.y - 0.45) < 1e-6)

  // Far hand (half size: palm span = 0.10, tip distance = 0.03 -> same ratio = 0.30)
  const farHand = makeHandLandmarks({
    wrist: [0.5, 0.6],
    middleMcp: [0.5, 0.5],
    thumbTip: [0.485, 0.45],
    indexTip: [0.515, 0.45],
  })
  const farMetrics = computeNormalizedPinchMetrics(farHand)!
  assert.ok(Math.abs(farMetrics.normalizedPinchRatio - 0.3) < 1e-6)

  // Cover mapping + X mirror test (1280x720 source in 390x844 mobile portrait)
  const normalPt = mapHandLandmarkToViewport(
    { x: 0.25, y: 0.5 },
    { viewW: 390, viewH: 844, srcW: 1280, srcH: 720, mirroredX: false },
  )
  const mirroredPt = mapHandLandmarkToViewport(
    { x: 0.25, y: 0.5 },
    { viewW: 390, viewH: 844, srcW: 1280, srcH: 720, mirroredX: true },
  )
  assert.ok(Math.abs(normalPt.x + mirroredPt.x - 390) < 1e-6)
  assert.ok(Math.abs(normalPt.y - 422) < 1e-6)
})

test('JarvisGestureController handles hover, pinch hysteresis, grab/drag, release, and hand-loss safety', () => {
  const controller = new JarvisGestureController({
    pinchEnterRatio: 0.44,
    pinchReleaseRatio: 0.62,
    grabRadiusPx: 60,
    minConfidence: 0.52,
    cursorAlpha: 1, // direct for deterministic assertion
    ratioAlpha: 1,
    handLossGraceMs: 200,
    releaseDisplayMs: 500,
  })
  const bob = { x: 200, y: 300 }

  // 1. Hand far from bob -> ready
  let out = controller.update({
    nowMs: 100,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 40, y: 80 },
    normalizedPinchRatio: 0.9,
    bobView: bob,
  })
  assert.equal(out.state, 'ready')
  assert.equal(out.shouldGrabBob, false)

  // 2. Pinching far from bob should NOT grab
  out = controller.update({
    nowMs: 140,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 40, y: 80 },
    normalizedPinchRatio: 0.3,
    bobView: bob,
  })
  assert.equal(out.state, 'ready')
  assert.equal(out.shouldGrabBob, false)

  // 3. Open hand approaches bob -> hover highlight
  out = controller.update({
    nowMs: 200,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 195, y: 295 },
    normalizedPinchRatio: 0.85,
    bobView: bob,
  })
  assert.equal(out.state, 'hover')
  assert.equal(out.isHoveringBob, true)

  // 4. Pinch near bob -> grabbed
  out = controller.update({
    nowMs: 250,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 205, y: 302 },
    normalizedPinchRatio: 0.35,
    bobView: bob,
  })
  assert.equal(out.state, 'grabbed')
  assert.equal(out.shouldGrabBob, true)
  assert.equal(out.shouldMoveGrabbedBob, true)

  // 5. Ratio rises slightly to 0.52 (inside hysteresis band 0.44..0.62) -> remains grabbed
  out = controller.update({
    nowMs: 300,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 270, y: 280 },
    normalizedPinchRatio: 0.52,
    bobView: bob,
  })
  assert.equal(out.state, 'grabbed')
  assert.equal(out.shouldMoveGrabbedBob, true)
  assert.equal(out.shouldReleaseBob, false)

  // 6. Open pinch >= 0.62 -> released cleanly
  out = controller.update({
    nowMs: 350,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 275, y: 280 },
    normalizedPinchRatio: 0.78,
    bobView: bob,
  })
  assert.equal(out.state, 'released')
  assert.equal(out.shouldReleaseBob, true)
  assert.equal(out.releaseReason, 'pinch-open')

  // 7. Re-grab and lose hand beyond grace period -> safe hand-lost release
  controller.update({
    nowMs: 1000,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 200, y: 300 },
    normalizedPinchRatio: 0.85,
    bobView: bob,
  })
  controller.update({
    nowMs: 1040,
    handDetected: true,
    confidence: 0.9,
    cursorView: { x: 200, y: 300 },
    normalizedPinchRatio: 0.32,
    bobView: bob,
  })
  assert.equal(controller.getState(), 'grabbed')

  // Brief dropout within grace (1100ms - 1040ms = 60ms <= 200ms) -> stays grabbed
  out = controller.update({
    nowMs: 1100,
    handDetected: false,
    confidence: 0,
    cursorView: null,
    normalizedPinchRatio: null,
    bobView: bob,
  })
  assert.equal(out.state, 'grabbed')
  assert.equal(out.shouldReleaseBob, false)

  // Prolonged loss (> 200ms) -> transitions to hand-lost and releases safely
  out = controller.update({
    nowMs: 1320,
    handDetected: false,
    confidence: 0,
    cursorView: null,
    normalizedPinchRatio: null,
    bobView: bob,
  })
  assert.equal(out.state, 'hand-lost')
  assert.equal(out.shouldReleaseBob, true)
  assert.equal(out.releaseReason, 'hand-lost')
})

test('inferDefaultMirrorVideo keeps rear cameras un-mirrored and mirrors front/desktop webcams', () => {
  assert.equal(inferDefaultMirrorVideo({ facingMode: 'environment' }, 'Mozilla/5.0 (Linux; Android 14)'), false)
  assert.equal(inferDefaultMirrorVideo({ facingMode: 'user' }, 'Mozilla/5.0 (Linux; Android 14)'), true)
  assert.equal(inferDefaultMirrorVideo({ label: 'camera2 0, facing back' }, 'Mozilla/5.0 (Linux; Android 14)'), false)
  assert.equal(inferDefaultMirrorVideo({ label: 'FaceTime HD Camera' }, 'Mozilla/5.0 (Macintosh; Intel Mac OS X)'), true)
  assert.equal(inferDefaultMirrorVideo({}, 'Mozilla/5.0 (Linux; Android 14; SM-A146B)'), false)
  assert.equal(inferDefaultMirrorVideo({}, 'Mozilla/5.0 (Macintosh; Intel Mac OS X)'), true)

  const fakeStream = {
    getVideoTracks: () => [
      {
        label: 'Back Camera',
        getSettings: () => ({ facingMode: 'environment' }),
      },
    ],
  } as unknown as MediaStream
  assert.deepEqual(getActiveVideoTrackInfo(fakeStream), {
    facingMode: 'environment',
    label: 'Back Camera',
  })
})
