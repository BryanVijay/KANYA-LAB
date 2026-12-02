/** Deterministic small-angle model. Quantities stored here are never rounded for display. */
export const PENDULUM_MODEL_VERSION = 'simple-pendulum-small-angle-v1'
export const DEFAULT_GRAVITY_M_PER_S2 = 9.81
export const SMALL_ANGLE_LIMIT_DEGREES = 10
export const LARGE_DEVIATION_PERCENT = 25

export type Length = { readonly value: number; readonly unit: 'm' | 'cm' }
export type Duration = { readonly value: number; readonly unit: 's' | 'ms' }
export type ConfigurationInput = {
  readonly length: Length
  readonly gravityMPerS2?: number
  readonly releaseAngleDegrees?: number
}
export type Configuration = ConfigurationInput & {
  readonly lengthMetres: number
  readonly gravityMPerS2: number
}

export type ObservationInput = { readonly elapsed: Duration; readonly oscillations: number }
export type Observation = ObservationInput & { readonly elapsedSeconds: number; readonly periodSeconds: number }
export type Prediction = { readonly periodSeconds: number; readonly rationale?: string }
export type Provenance = {
  readonly channel: 'smartphone' | 'feature-phone' | 'didi-pod'
  readonly method: 'stopwatch' | 'video' | 'other'
}

type IssueCode =
  | 'missing' | 'malformed' | 'non_finite' | 'not_positive' | 'unsupported_unit'
  | 'not_whole_oscillations' | 'angle_out_of_range' | 'numeric_range'
export type ScientificIssue = { readonly field: string; readonly code: IssueCode }
export type Result<T, Issue = ScientificIssue> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly Issue[] }

export type Warning = 'zero_release_angle' | 'outside_small_angle' | 'large_deviation'
export type Comparison = {
  readonly theoreticalPeriodSeconds: number
  readonly observedPeriodSeconds: number
  readonly signedDeviationSeconds: number
  readonly absoluteDeviationSeconds: number
  /** Absolute deviation divided by theory, expressed as a percent. Null if it exceeds numeric range. */
  readonly percentageDeviation: number | null
}
export type TrialInput = {
  readonly id: string
  readonly configuration: ConfigurationInput
  readonly prediction: Prediction
  readonly observation: ObservationInput
  readonly provenance: Provenance
  readonly measuredAtMs: number
}
export type Trial = Omit<TrialInput, 'configuration' | 'observation' | 'provenance'> & {
  readonly configuration: Configuration
  readonly observation: Observation
  readonly provenance: Provenance & { readonly origin: 'reported-physical' }
  readonly modelVersion: typeof PENDULUM_MODEL_VERSION
  readonly comparison: Comparison
  readonly warnings: readonly Warning[]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function success<T>(value: T): Result<T, never> {
  return { ok: true, value }
}

export function failure(field: string, code: IssueCode): Result<never> {
  return { ok: false, issues: [{ field, code }] }
}

function missingOrMalformed(value: unknown, field: string) {
  return failure(field, value === undefined ? 'missing' : 'malformed')
}

function finiteNumber(value: unknown, field: string): Result<number> {
  if (typeof value !== 'number') return missingOrMalformed(value, field)
  return Number.isFinite(value) ? success(value) : failure(field, 'non_finite')
}

function positiveNumber(value: unknown, field: string): Result<number> {
  const result = finiteNumber(value, field)
  return result.ok && result.value <= 0 ? failure(field, 'not_positive') : result
}

export function identifier(value: unknown, field: string): Result<string> {
  if (typeof value !== 'string' || !value.trim()) return missingOrMalformed(value, field)
  return success(value.trim())
}

export function timestamp(value: unknown, field: string): Result<number> {
  const result = finiteNumber(value, field)
  if (!result.ok) return result
  return Number.isSafeInteger(result.value) && result.value >= 0 ? result : failure(field, 'malformed')
}

function checkOscillations(value: unknown): Result<number> {
  const result = positiveNumber(value, 'oscillations')
  return result.ok && !Number.isSafeInteger(result.value) ? failure('oscillations', 'not_whole_oscillations') : result
}

function finitePositiveResult(value: number, field: string): Result<number> {
  return Number.isFinite(value) && value > 0 ? success(value) : failure(field, 'numeric_range')
}

function decimalScale(value: number, shift: number) {
  // Shift the shortest decimal form so equivalent entries such as 33.3 cm and 0.333 m share a condition.
  const [coefficient, exponent = '0'] = value.toString().split('e')
  return Number(`${coefficient}e${Number(exponent) + shift}`)
}

function parseLength(input: unknown): Result<{ length: Length; lengthMetres: number }> {
  if (!isRecord(input)) return missingOrMalformed(input, 'length')
  const value = positiveNumber(input.value, 'length.value')
  const unit = input.unit
  if (!value.ok) return value
  if (unit !== 'm' && unit !== 'cm') return failure('length.unit', unit === undefined ? 'missing' : 'unsupported_unit')
  const canonical = finitePositiveResult(unit === 'm' ? value.value : decimalScale(value.value, -2), 'lengthMetres')
  return canonical.ok ? success({ length: { value: value.value, unit }, lengthMetres: canonical.value }) : canonical
}

function parseDuration(input: unknown): Result<{ elapsed: Duration; elapsedSeconds: number }> {
  if (!isRecord(input)) return missingOrMalformed(input, 'elapsed')
  const value = positiveNumber(input.value, 'elapsed.value')
  const unit = input.unit
  if (!value.ok) return value
  if (unit !== 's' && unit !== 'ms') return failure('elapsed.unit', unit === undefined ? 'missing' : 'unsupported_unit')
  const canonical = finitePositiveResult(unit === 's' ? value.value : decimalScale(value.value, -3), 'elapsedSeconds')
  return canonical.ok ? success({ elapsed: { value: value.value, unit }, elapsedSeconds: canonical.value }) : canonical
}

export function validateConfiguration(input: unknown): Result<Configuration> {
  if (!isRecord(input)) return missingOrMalformed(input, 'configuration')
  const length = parseLength(input.length)
  if (!length.ok) return length
  const gravity = positiveNumber(input.gravityMPerS2 === undefined ? DEFAULT_GRAVITY_M_PER_S2 : input.gravityMPerS2, 'gravityMPerS2')
  if (!gravity.ok) return gravity
  if (input.releaseAngleDegrees === undefined) return success({ ...length.value, gravityMPerS2: gravity.value })
  const angle = finiteNumber(input.releaseAngleDegrees, 'releaseAngleDegrees')
  if (!angle.ok) return angle
  if (angle.value < 0 || angle.value > 180) return failure('releaseAngleDegrees', 'angle_out_of_range')
  return success({ ...length.value, gravityMPerS2: gravity.value, releaseAngleDegrees: angle.value })
}

function periodFromConfiguration(configuration: Configuration): Result<number> {
  // Separate square roots avoid overflow of L/g when the period itself is representable.
  const period = (Math.sqrt(configuration.lengthMetres) / Math.sqrt(configuration.gravityMPerS2)) * (2 * Math.PI)
  return finitePositiveResult(period, 'theoreticalPeriodSeconds')
}

export function theoreticalPeriod(configuration: unknown): Result<number> {
  const result = validateConfiguration(configuration)
  return result.ok ? periodFromConfiguration(result.value) : result
}

export function predictedDuration(configuration: unknown, oscillations: unknown): Result<number> {
  const count = checkOscillations(oscillations)
  if (!count.ok) return count
  const period = theoreticalPeriod(configuration)
  return period.ok ? finitePositiveResult(period.value * count.value, 'predictedDurationSeconds') : period
}

export function validateObservation(input: unknown): Result<Observation> {
  if (!isRecord(input)) return missingOrMalformed(input, 'observation')
  const count = checkOscillations(input.oscillations)
  if (!count.ok) return count
  const elapsed = parseDuration(input.elapsed)
  if (!elapsed.ok) return elapsed
  const period = finitePositiveResult(elapsed.value.elapsedSeconds / count.value, 'observedPeriodSeconds')
  return period.ok ? success({ ...elapsed.value, oscillations: count.value, periodSeconds: period.value }) : period
}

export function observedPeriod(observation: unknown): Result<number> {
  const result = validateObservation(observation)
  return result.ok ? success(result.value.periodSeconds) : result
}

function comparisonFor(theory: number, observed: number): Comparison {
  const signedDeviationSeconds = observed - theory
  const absoluteDeviationSeconds = Math.abs(signedDeviationSeconds)
  const percent = (absoluteDeviationSeconds / theory) * 100
  return {
    theoreticalPeriodSeconds: theory,
    observedPeriodSeconds: observed,
    signedDeviationSeconds,
    absoluteDeviationSeconds,
    percentageDeviation: Number.isFinite(percent) ? percent : null,
  }
}

export function comparePeriods(theoreticalSeconds: unknown, observedSeconds: unknown): Result<Comparison> {
  const theory = positiveNumber(theoreticalSeconds, 'theoreticalPeriodSeconds')
  if (!theory.ok) return theory
  const observed = positiveNumber(observedSeconds, 'observedPeriodSeconds')
  return observed.ok ? success(comparisonFor(theory.value, observed.value)) : observed
}

export function validatePrediction(input: unknown): Result<Prediction> {
  if (!isRecord(input)) return missingOrMalformed(input, 'prediction')
  const period = positiveNumber(input.periodSeconds, 'prediction.periodSeconds')
  if (!period.ok) return period
  if (input.rationale === undefined) return success({ periodSeconds: period.value })
  if (typeof input.rationale !== 'string') return failure('prediction.rationale', 'malformed')
  return success({ periodSeconds: period.value, rationale: input.rationale.trim() })
}

function validateProvenance(input: unknown): Result<Trial['provenance']> {
  if (!isRecord(input)) return missingOrMalformed(input, 'provenance')
  const { channel, method } = input
  if (channel !== 'smartphone' && channel !== 'feature-phone' && channel !== 'didi-pod') {
    return missingOrMalformed(channel, 'provenance.channel')
  }
  if (method !== 'stopwatch' && method !== 'video' && method !== 'other') {
    return missingOrMalformed(method, 'provenance.method')
  }
  return success({ channel, method, origin: 'reported-physical' })
}

export function createTrial(input: unknown): Result<Trial> {
  if (!isRecord(input)) return missingOrMalformed(input, 'trial')
  const id = identifier(input.id, 'id')
  if (!id.ok) return id
  const configuration = validateConfiguration(input.configuration)
  if (!configuration.ok) return configuration
  const prediction = validatePrediction(input.prediction)
  if (!prediction.ok) return prediction
  const observation = validateObservation(input.observation)
  if (!observation.ok) return observation
  const provenance = validateProvenance(input.provenance)
  if (!provenance.ok) return provenance
  const measuredAt = timestamp(input.measuredAtMs, 'measuredAtMs')
  if (!measuredAt.ok) return measuredAt
  const theory = periodFromConfiguration(configuration.value)
  if (!theory.ok) return theory

  const comparison = comparisonFor(theory.value, observation.value.periodSeconds)
  const warnings: Warning[] = []
  const angle = configuration.value.releaseAngleDegrees
  if (angle === 0) warnings.push('zero_release_angle')
  if (angle !== undefined && angle > SMALL_ANGLE_LIMIT_DEGREES) warnings.push('outside_small_angle')
  if (comparison.percentageDeviation === null || comparison.percentageDeviation >= LARGE_DEVIATION_PERCENT) warnings.push('large_deviation')
  return success({
    id: id.value,
    configuration: configuration.value,
    prediction: prediction.value,
    observation: observation.value,
    provenance: provenance.value,
    measuredAtMs: measuredAt.value,
    modelVersion: PENDULUM_MODEL_VERSION,
    comparison,
    warnings,
  })
}

export type TrialSummary = {
  readonly condition: Pick<Configuration, 'lengthMetres' | 'gravityMPerS2' | 'releaseAngleDegrees'>
  readonly modelVersion: Trial['modelVersion']
  readonly method: Provenance['method']
  readonly trialIds: readonly string[]
  readonly count: number
  readonly meanPeriodSeconds: number
  readonly minPeriodSeconds: number
  readonly maxPeriodSeconds: number
  /** Spread of repeated observations. Null when there are fewer than two trials. */
  readonly sampleStandardDeviationSeconds: number | null
  readonly comparison: Comparison
}

/** Summarize engine-validated trials by physical configuration, measurement method and model version. */
export function summarizeTrials(trials: readonly Trial[]): readonly TrialSummary[] {
  const groups = new Map<string, Trial[]>()
  for (const trial of trials) {
    const { lengthMetres, gravityMPerS2, releaseAngleDegrees } = trial.configuration
    const key = JSON.stringify([lengthMetres, gravityMPerS2, releaseAngleDegrees, trial.provenance.method, trial.modelVersion])
    const group = groups.get(key)
    if (group) group.push(trial)
    else groups.set(key, [trial])
  }

  return [...groups.values()].map(group => {
    const first = group[0]
    const { lengthMetres, gravityMPerS2, releaseAngleDegrees } = first.configuration
    const periods = group.map(trial => trial.observation.periodSeconds)
    const max = periods.reduce((a, b) => Math.max(a, b))
    const min = periods.reduce((a, b) => Math.min(a, b))
    const scaled = periods.map(period => period / max)
    const scaledMean = scaled.reduce((a, b) => a + b, 0) / periods.length
    const mean = scaledMean * max
    const sumOfSquares = scaled.reduce((sum, period) => sum + (period - scaledMean) ** 2, 0)
    return {
      condition: { lengthMetres, gravityMPerS2, releaseAngleDegrees },
      modelVersion: first.modelVersion,
      method: first.provenance.method,
      trialIds: group.map(trial => trial.id),
      count: periods.length,
      meanPeriodSeconds: mean,
      minPeriodSeconds: min,
      maxPeriodSeconds: max,
      sampleStandardDeviationSeconds: periods.length > 1 ? Math.sqrt(sumOfSquares / (periods.length - 1)) * max : null,
      comparison: comparisonFor(first.comparison.theoreticalPeriodSeconds, mean),
    }
  })
}
