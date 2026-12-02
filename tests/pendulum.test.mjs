import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_GRAVITY_M_PER_S2, PENDULUM_MODEL_VERSION, comparePeriods, createTrial, observedPeriod,
  predictedDuration, summarizeTrials, theoreticalPeriod, validateConfiguration, validateObservation,
} from '../src/experiments/pendulum.ts'

const m = value => ({ length: { value, unit: 'm' } })
const cm = value => ({ length: { value, unit: 'cm' } })
const timed = (value, oscillations = 1, unit = 's') => ({ elapsed: { value, unit }, oscillations })

function value(result) {
  assert.equal(result.ok, true, JSON.stringify(result))
  return result.value
}

function fails(result, field, code) {
  assert.deepEqual(result, { ok: false, issues: [{ field, code }] })
}

function near(actual, expected, tolerance = 1e-12) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} differs from ${expected}`)
}

function trial(id, period, overrides = {}) {
  return createTrial({
    id,
    configuration: m(0.5),
    prediction: { periodSeconds: 1.4 },
    observation: timed(period * 10, 10),
    provenance: { channel: 'smartphone', method: 'stopwatch' },
    measuredAtMs: 1000,
    ...overrides,
  })
}

test('matches independent small-angle references and length scaling at g = 9.81', () => {
  assert.equal(DEFAULT_GRAVITY_M_PER_S2, 9.81)
  near(value(theoreticalPeriod(m(0.25))), 1.003033340355324)
  near(value(theoreticalPeriod(m(0.5))), 1.4185033534428876)
  near(value(theoreticalPeriod(m(1))), 2.006066680710648)
  near(value(theoreticalPeriod(m(1))) / value(theoreticalPeriod(m(0.5))), Math.SQRT2)
})

test('converts explicit length and time units and preserves the original input', () => {
  const converted = value(validateConfiguration(cm(33.3)))
  assert.deepEqual(converted.length, { value: 33.3, unit: 'cm' })
  assert.equal(converted.lengthMetres, 0.333)
  assert.equal(value(theoreticalPeriod(cm(33.3))), value(theoreticalPeriod(m(0.333))))
  assert.deepEqual(value(validateObservation(timed(14_000, 10, 'ms'))), {
    elapsed: { value: 14_000, unit: 'ms' }, elapsedSeconds: 14, oscillations: 10, periodSeconds: 1.4,
  })
})

test('honours explicit gravity and computes total and observed durations without display rounding', () => {
  near(value(theoreticalPeriod({ ...m(1), gravityMPerS2: 1 })), 2 * Math.PI)
  near(value(predictedDuration(m(0.5), 10)), 14.185033534428876)
  assert.equal(value(observedPeriod(timed(14, 10))), 1.4)
  assert.equal(value(observedPeriod(timed(10, 3))), 10 / 3)
})

test('returns field-level configuration errors for missing, wrong-type and invalid quantities', () => {
  fails(validateConfiguration(undefined), 'configuration', 'missing')
  fails(validateConfiguration([]), 'configuration', 'malformed')
  fails(validateConfiguration({}), 'length', 'missing')
  fails(validateConfiguration({ length: ['m', 1] }), 'length', 'malformed')
  fails(validateConfiguration({ length: { unit: 'm' } }), 'length.value', 'missing')
  fails(validateConfiguration({ length: { value: '1', unit: 'm' } }), 'length.value', 'malformed')
  fails(validateConfiguration({ length: { value: 1 } }), 'length.unit', 'missing')
  fails(validateConfiguration({ length: { value: 1, unit: 'in' } }), 'length.unit', 'unsupported_unit')
  for (const number of [0, -1]) {
    fails(validateConfiguration(m(number)), 'length.value', 'not_positive')
    fails(validateConfiguration({ ...m(1), gravityMPerS2: number }), 'gravityMPerS2', 'not_positive')
  }
  for (const number of [NaN, Infinity, -Infinity]) {
    fails(validateConfiguration(m(number)), 'length.value', 'non_finite')
    fails(validateConfiguration({ ...m(1), gravityMPerS2: number }), 'gravityMPerS2', 'non_finite')
  }
  fails(validateConfiguration({ ...m(1), gravityMPerS2: null }), 'gravityMPerS2', 'malformed')
})

test('rejects invalid oscillation counts, durations and unsupported timing units', () => {
  fails(observedPeriod(undefined), 'observation', 'missing')
  fails(observedPeriod({ oscillations: 1 }), 'elapsed', 'missing')
  fails(observedPeriod({ oscillations: 1, elapsed: { unit: 's' } }), 'elapsed.value', 'missing')
  fails(observedPeriod(timed('14')), 'elapsed.value', 'malformed')
  fails(observedPeriod(timed(1, 2, 'min')), 'elapsed.unit', 'unsupported_unit')
  fails(observedPeriod(timed(0)), 'elapsed.value', 'not_positive')
  fails(observedPeriod(timed(-2)), 'elapsed.value', 'not_positive')
  fails(observedPeriod(timed(NaN)), 'elapsed.value', 'non_finite')
  fails(observedPeriod(timed(Infinity)), 'elapsed.value', 'non_finite')
  fails(observedPeriod({ elapsed: { value: 1, unit: 's' } }), 'oscillations', 'missing')
  fails(observedPeriod(timed(1, '2')), 'oscillations', 'malformed')
  fails(predictedDuration(m(1), 0), 'oscillations', 'not_positive')
  fails(predictedDuration(m(1), -2), 'oscillations', 'not_positive')
  fails(predictedDuration(m(1), NaN), 'oscillations', 'non_finite')
  fails(predictedDuration(m(1), Infinity), 'oscillations', 'non_finite')
  fails(predictedDuration(m(1), 1.5), 'oscillations', 'not_whole_oscillations')
  fails(observedPeriod(timed(1, Number.MAX_SAFE_INTEGER + 1)), 'oscillations', 'not_whole_oscillations')
})

test('keeps normalized inputs within representable numerical range', () => {
  fails(validateConfiguration(cm(Number.MIN_VALUE)), 'lengthMetres', 'numeric_range')
  fails(observedPeriod(timed(Number.MIN_VALUE, 10)), 'observedPeriodSeconds', 'numeric_range')
  const extreme = { ...m(Number.MAX_VALUE), gravityMPerS2: 1e-300 }
  assert.ok(Number.isFinite(value(theoreticalPeriod(extreme))))
  fails(predictedDuration(extreme, Number.MAX_SAFE_INTEGER), 'predictedDurationSeconds', 'numeric_range')
})

test('computes signed, absolute and percentage deviations relative to the model', () => {
  assert.deepEqual(value(comparePeriods(2, 1.5)), {
    theoreticalPeriodSeconds: 2, observedPeriodSeconds: 1.5,
    signedDeviationSeconds: -0.5, absoluteDeviationSeconds: 0.5, percentageDeviation: 25,
  })
  assert.equal(value(comparePeriods(2, 2)).percentageDeviation, 0)
  assert.equal(value(comparePeriods(2, 2.5)).signedDeviationSeconds, 0.5)
  fails(comparePeriods(0, 1.5), 'theoreticalPeriodSeconds', 'not_positive')
  fails(comparePeriods(2, Infinity), 'observedPeriodSeconds', 'non_finite')
})

test('flags unusual valid observations and handles release-angle validation separately', () => {
  const unusual = value(trial('unexpected', 5, { configuration: { ...m(0.5), releaseAngleDegrees: 30 } }))
  assert.equal(unusual.observation.periodSeconds, 5)
  assert.ok(unusual.comparison.percentageDeviation > 200)
  assert.deepEqual(unusual.warnings, ['outside_small_angle', 'large_deviation'])
  assert.equal(unusual.modelVersion, PENDULUM_MODEL_VERSION)
  assert.equal(unusual.provenance.origin, 'reported-physical')
  assert.equal(unusual.measuredAtMs, 1000)
  assert.deepEqual(value(trial('no displacement', 1.4, { configuration: { ...m(0.5), releaseAngleDegrees: 0 } })).warnings, ['zero_release_angle'])
  near(value(theoreticalPeriod({ ...m(0.5), releaseAngleDegrees: 30 })), value(theoreticalPeriod(m(0.5))))
  fails(validateConfiguration({ ...m(0.5), releaseAngleDegrees: -5 }), 'releaseAngleDegrees', 'angle_out_of_range')
  fails(validateConfiguration({ ...m(0.5), releaseAngleDegrees: 181 }), 'releaseAngleDegrees', 'angle_out_of_range')
  fails(validateConfiguration({ ...m(0.5), releaseAngleDegrees: Infinity }), 'releaseAngleDegrees', 'non_finite')
  fails(validateConfiguration({ ...m(0.5), releaseAngleDegrees: '8' }), 'releaseAngleDegrees', 'malformed')
})

test('retains valid extreme discrepancies even when their percentage cannot be represented', () => {
  const result = value(trial('extreme', 0, { observation: timed(Number.MAX_VALUE) }))
  assert.equal(result.observation.periodSeconds, Number.MAX_VALUE)
  assert.equal(result.comparison.percentageDeviation, null)
  assert.deepEqual(result.warnings, ['large_deviation'])
})

test('requires each trial to name a prediction, source, time and identity', () => {
  fails(trial(' ', 1.4), 'id', 'malformed')
  fails(trial('t', 1.4, { prediction: undefined }), 'prediction', 'missing')
  fails(trial('t', 1.4, { prediction: { periodSeconds: 0 } }), 'prediction.periodSeconds', 'not_positive')
  fails(trial('t', 1.4, { provenance: { channel: 'ai', method: 'stopwatch' } }), 'provenance.channel', 'malformed')
  fails(trial('t', 1.4, { provenance: { channel: 'smartphone' } }), 'provenance.method', 'missing')
  fails(trial('t', 1.4, { measuredAtMs: -1 }), 'measuredAtMs', 'malformed')
})

test('aggregates comparable trials and returns sample spread, not an uncertainty estimate', () => {
  const trials = [value(trial('t1', 1.2)), value(trial('t2', 1.4)), value(trial('t3', 1.6))]
  const [summary] = summarizeTrials(trials)
  assert.deepEqual(summary.trialIds, ['t1', 't2', 't3'])
  assert.equal(summary.count, 3)
  near(summary.meanPeriodSeconds, 1.4)
  near(summary.minPeriodSeconds, 1.2)
  near(summary.maxPeriodSeconds, 1.6)
  near(summary.sampleStandardDeviationSeconds, 0.2)
  near(summary.comparison.percentageDeviation, 1.30442789563927, 1e-10)
  assert.equal(Object.hasOwn(summary, 'measurementUncertainty'), false)
  assert.equal(summarizeTrials([trials[0]])[0].sampleStandardDeviationSeconds, null)
  assert.deepEqual(summarizeTrials([]), [])
})

test('separates lengths, gravity, release angle and measurement method while pooling equivalent units', () => {
  const a = value(trial('cm', 1.15, { configuration: cm(33.3) }))
  const b = value(trial('m', 1.17, { configuration: m(0.333), provenance: { channel: 'feature-phone', method: 'stopwatch' } }))
  const others = [
    value(trial('longer', 1.3, { configuration: m(0.4) })),
    value(trial('almost equal', 1.3, { configuration: m(0.3330000000000001) })),
    value(trial('different g', 1.15, { configuration: { ...m(0.333), gravityMPerS2: 9.8 } })),
    value(trial('angle', 1.17, { configuration: { ...m(0.333), releaseAngleDegrees: 5 } })),
    value(trial('video', 1.16, { configuration: m(0.333), provenance: { channel: 'didi-pod', method: 'video' } })),
  ]
  const groups = summarizeTrials([a, b, ...others])
  assert.equal(groups.length, 6)
  assert.deepEqual(groups[0].trialIds, ['cm', 'm'])
  near(groups[0].meanPeriodSeconds, 1.16)
  assert.ok(groups.slice(1).every(group => group.count === 1))
})

test('keeps unexpected trials visible in grouped summaries', () => {
  const [summary] = summarizeTrials([value(trial('expected', 1.4)), value(trial('unexpected', 8))])
  assert.deepEqual(summary.trialIds, ['expected', 'unexpected'])
  near(summary.meanPeriodSeconds, 4.7)
  assert.ok(summary.comparison.percentageDeviation > 200)
})
