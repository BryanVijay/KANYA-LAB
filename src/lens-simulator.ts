import { cmToMeters, MAX_PENDULUM_LENGTH_CM, MIN_PENDULUM_LENGTH_CM } from './lens-physics.ts'
import type { Point2D } from './lens-physics.ts'

const SIM_GRAVITY = 9.81

export interface RenderApparatusOptions {
  showBackdrop?: boolean
  pivotOverride?: Point2D | null
  isGrabbed?: boolean
}

/**
 * Interactive virtual pendulum physics engine and renderer.
 * Integrates the nonlinear pendulum ODE d²θ/dt² = -(g/L)sin(θ) - damping*dθ/dt
 * and renders either over a standalone classroom backdrop (Virtual Bench) or
 * transparently over a live camera feed (AR Virtual Lab).
 */
export class PendulumSimulator {
  private thetaRad = (14 * Math.PI) / 180
  private omegaRad = 0
  private lengthMeters = 0.5
  private initialAngleDeg = 14
  private damping = 0.015
  private running = true
  private bobColor = '#e6512c'
  private customPivot: Point2D | null = null

  setLengthMeters(lengthMeters: number): void {
    this.lengthMeters = Math.max(cmToMeters(MIN_PENDULUM_LENGTH_CM), Math.min(cmToMeters(MAX_PENDULUM_LENGTH_CM), lengthMeters))
  }

  getLengthMeters(): number {
    return this.lengthMeters
  }

  setRunning(running: boolean): void {
    this.running = running
  }

  isRunning(): boolean {
    return this.running
  }

  setCustomPivot(pivot: Point2D | null): void {
    this.customPivot = pivot ? { x: pivot.x, y: pivot.y } : null
  }

  getCustomPivot(): Point2D | null {
    return this.customPivot
  }

  setAngleDeg(angleDeg: number, keepPaused: boolean = true): void {
    const clamped = Math.max(-65, Math.min(65, angleDeg))
    this.initialAngleDeg = clamped
    this.thetaRad = (clamped * Math.PI) / 180
    this.omegaRad = 0
    if (keepPaused) {
      this.running = false
    }
  }

  getAngleDeg(): number {
    return (this.thetaRad * 180) / Math.PI
  }

  getInitialAngleDeg(): number {
    return this.initialAngleDeg
  }

  releaseFromCurrentAngle(): void {
    this.initialAngleDeg = this.getAngleDeg()
    this.omegaRad = 0
    this.running = true
  }

  releaseFromAngle(angleDeg: number): void {
    const clamped = Math.max(-65, Math.min(65, angleDeg))
    this.initialAngleDeg = clamped
    this.thetaRad = (clamped * Math.PI) / 180
    this.omegaRad = 0
    this.running = true
  }

  getBobColor(): string {
    return this.bobColor
  }

  step(dtSec: number): void {
    if (!this.running) return
    const clampedDt = Math.min(0.04, Math.max(0.001, dtSec))
    const subSteps = 4
    const h = clampedDt / subSteps
    const gOverL = SIM_GRAVITY / this.lengthMeters

    for (let i = 0; i < subSteps; i += 1) {
      const accel = -gOverL * Math.sin(this.thetaRad) - this.damping * this.omegaRad
      this.omegaRad += accel * h
      this.thetaRad += this.omegaRad * h
    }

    // Keep gentle demonstration motion alive if heavily damped
    if (Math.abs(this.thetaRad) < 0.015 && Math.abs(this.omegaRad) < 0.02) {
      this.thetaRad = (this.initialAngleDeg * Math.PI) / 180
      this.omegaRad = 0
    }
  }

  getPivotAndBob(
    width: number,
    height: number,
    pivotOverride?: Point2D | null,
  ): { pivot: Point2D; bob: Point2D; radiusPx: number } {
    const minDim = Math.min(width, height)
    const normalizedL = Math.max(0.15, Math.min(1.5, this.lengthMeters))
    const radiusPx = Math.round(minDim * (0.28 + 0.22 * ((normalizedL - 0.15) / 1.35)))

    const rawPivot = pivotOverride ?? this.customPivot ?? { x: width * 0.5, y: height * 0.2 }
    const pivot = {
      x: Math.max(36, Math.min(width - 36, rawPivot.x)),
      y: Math.max(48, Math.min(height - Math.min(radiusPx * 0.55, 110), rawPivot.y)),
    }

    const bob = {
      x: pivot.x + radiusPx * Math.sin(this.thetaRad),
      y: pivot.y + radiusPx * Math.cos(this.thetaRad),
    }
    return { pivot, bob, radiusPx }
  }

  renderApparatus(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    options: RenderApparatusOptions = {},
  ): { pivot: Point2D; bob: Point2D; radiusPx: number } {
    const showBackdrop = options.showBackdrop ?? false

    if (showBackdrop) {
      const bg = ctx.createLinearGradient(0, 0, 0, height)
      bg.addColorStop(0, '#162922')
      bg.addColorStop(0.62, '#1f362d')
      bg.addColorStop(1, '#12201b')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, width, height)

      ctx.save()
      ctx.strokeStyle = 'rgba(218, 232, 214, 0.06)'
      ctx.lineWidth = 1
      const step = 36
      for (let x = (width % step) / 2; x < width; x += step) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
        ctx.stroke()
      }
      for (let y = (height % step) / 2; y < height; y += step) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
        ctx.stroke()
      }
      ctx.restore()
    }

    const { pivot, bob, radiusPx } = this.getPivotAndBob(width, height, options.pivotOverride)

    ctx.save()

    // Subtle AR anchor halo around support
    if (!showBackdrop) {
      const anchorGlow = ctx.createRadialGradient(pivot.x, pivot.y - 6, 4, pivot.x, pivot.y - 6, 68)
      anchorGlow.addColorStop(0, 'rgba(87, 197, 138, 0.25)')
      anchorGlow.addColorStop(1, 'rgba(87, 197, 138, 0)')
      ctx.fillStyle = anchorGlow
      ctx.beginPath()
      ctx.arc(pivot.x, pivot.y - 6, 68, 0, Math.PI * 2)
      ctx.fill()
    }

    // Lab support clamp bar & vertical bracket arm
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)'
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 3

    ctx.strokeStyle = '#4e3b2b'
    ctx.lineWidth = 12
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(pivot.x - 76, pivot.y - 8)
    ctx.lineTo(pivot.x + 76, pivot.y - 8)
    ctx.stroke()

    // Metallic top bevel highlight
    ctx.shadowColor = 'transparent'
    ctx.strokeStyle = '#9b7b59'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(pivot.x - 72, pivot.y - 10)
    ctx.lineTo(pivot.x + 72, pivot.y - 10)
    ctx.stroke()

    // Brass clamp collar + pivot pin
    ctx.fillStyle = '#c9a259'
    ctx.strokeStyle = '#fff3d1'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.roundRect(pivot.x - 11, pivot.y - 15, 22, 16, 5)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#f2d388'
    ctx.beginPath()
    ctx.arc(pivot.x, pivot.y, 5.5, 0, Math.PI * 2)
    ctx.fill()

    // Braided string with subtle dark outline so it reads clearly on bright & dark camera scenes
    ctx.strokeStyle = 'rgba(10, 20, 16, 0.55)'
    ctx.lineWidth = 4.5
    ctx.beginPath()
    ctx.moveTo(pivot.x, pivot.y)
    ctx.lineTo(bob.x, bob.y)
    ctx.stroke()

    ctx.strokeStyle = '#f4efe0'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(pivot.x, pivot.y)
    ctx.lineTo(bob.x, bob.y)
    ctx.stroke()

    // 3D-shaded spherical pendulum bob
    const bobRadius = Math.max(16, Math.min(25, Math.min(width, height) * 0.038))

    // Drop shadow behind bob for AR depth over camera feed
    ctx.save()
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)'
    ctx.beginPath()
    ctx.arc(bob.x + 3, bob.y + 5, bobRadius * 0.98, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // Grab halo when user is displacing the bob
    if (options.isGrabbed) {
      ctx.strokeStyle = 'rgba(229, 190, 103, 0.9)'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(bob.x, bob.y, bobRadius + 7, 0, Math.PI * 2)
      ctx.stroke()
    }

    const grad = ctx.createRadialGradient(
      bob.x - bobRadius * 0.32,
      bob.y - bobRadius * 0.32,
      bobRadius * 0.14,
      bob.x,
      bob.y,
      bobRadius,
    )
    grad.addColorStop(0, '#ff9d73')
    grad.addColorStop(0.5, this.bobColor)
    grad.addColorStop(1, '#8c1f09')

    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(bob.x, bob.y, bobRadius, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = 'rgba(255, 248, 236, 0.65)'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // Top loop eyelet on bob
    ctx.fillStyle = '#e5be67'
    ctx.beginPath()
    ctx.arc(
      bob.x - Math.sin(this.thetaRad) * (bobRadius - 1),
      bob.y - Math.cos(this.thetaRad) * (bobRadius - 1),
      3,
      0,
      Math.PI * 2,
    )
    ctx.fill()

    ctx.restore()

    return { pivot, bob, radiusPx }
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): { pivot: Point2D; bob: Point2D } {
    const { pivot, bob } = this.renderApparatus(ctx, width, height, { showBackdrop: true })
    return { pivot, bob }
  }
}
