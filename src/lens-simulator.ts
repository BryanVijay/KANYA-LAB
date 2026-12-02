import type { Point2D } from './lens-physics'

const SIM_GRAVITY = 9.81

/**
 * Interactive non-camera virtual lab bench simulator.
 * Integrates the nonlinear pendulum ODE d²θ/dt² = -(g/L)sin(θ) - damping*dθ/dt
 * and renders a realistic classroom setup with a bright colored bob so both manual timing
 * and P1 color tracking work without a physical camera.
 */
export class PendulumSimulator {
  private thetaRad = (14 * Math.PI) / 180
  private omegaRad = 0
  private lengthMeters = 0.5
  private initialAngleDeg = 14
  private damping = 0.015
  private running = true
  private bobColor = '#e6512c'

  setLengthMeters(lengthMeters: number): void {
    this.lengthMeters = Math.max(0.08, Math.min(3.5, lengthMeters))
  }

  setRunning(running: boolean): void {
    this.running = running
  }

  isRunning(): boolean {
    return this.running
  }

  releaseFromAngle(angleDeg: number): void {
    const clamped = Math.max(-45, Math.min(45, angleDeg))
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

  getPivotAndBob(width: number, height: number): { pivot: Point2D; bob: Point2D; radiusPx: number } {
    const pivot = { x: width * 0.5, y: height * 0.22 }
    // Visual string length scales perceptually with L while staying inside mobile/desktop viewports
    const minDim = Math.min(width, height)
    const normalizedL = Math.max(0.15, Math.min(1.5, this.lengthMeters))
    const radiusPx = Math.round(minDim * (0.28 + 0.22 * ((normalizedL - 0.15) / 1.35)))
    const bob = {
      x: pivot.x + radiusPx * Math.sin(this.thetaRad),
      y: pivot.y + radiusPx * Math.cos(this.thetaRad),
    }
    return { pivot, bob, radiusPx }
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): { pivot: Point2D; bob: Point2D } {
    // Warm sunlit rural classroom / home tabletop backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#162922')
    bg.addColorStop(0.62, '#1f362d')
    bg.addColorStop(1, '#12201b')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    // Subtle scientific grid background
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

    const { pivot, bob } = this.getPivotAndBob(width, height)

    // Wooden stand / support clamp at pivot
    ctx.save()
    ctx.strokeStyle = '#6c533c'
    ctx.lineWidth = 10
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(pivot.x - 90, pivot.y - 6)
    ctx.lineTo(pivot.x + 90, pivot.y - 6)
    ctx.stroke()

    ctx.fillStyle = '#d7b57c'
    ctx.beginPath()
    ctx.arc(pivot.x, pivot.y, 7, 0, Math.PI * 2)
    ctx.fill()

    // Cotton twine string
    ctx.strokeStyle = '#ede7d5'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(pivot.x, pivot.y)
    ctx.lineTo(bob.x, bob.y)
    ctx.stroke()

    // Brightly painted household bob (e.g., red/orange clay ball or bottle-cap weight) for P1 tracking
    const bobRadius = Math.max(15, Math.min(24, Math.min(width, height) * 0.036))
    const grad = ctx.createRadialGradient(
      bob.x - bobRadius * 0.3,
      bob.y - bobRadius * 0.3,
      bobRadius * 0.15,
      bob.x,
      bob.y,
      bobRadius,
    )
    grad.addColorStop(0, '#ff8d63')
    grad.addColorStop(0.55, this.bobColor)
    grad.addColorStop(1, '#9e260c')

    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(bob.x, bob.y, bobRadius, 0, Math.PI * 2)
    ctx.fill()

    ctx.strokeStyle = 'rgba(255, 248, 236, 0.45)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.restore()

    return { pivot, bob }
  }
}
