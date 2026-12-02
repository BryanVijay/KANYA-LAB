import assert from 'node:assert/strict'
import test from 'node:test'
import { applyInvestigationAction, createInvestigation, investigationFeedback } from '../src/experiments/investigation.ts'
import { PENDULUM_MODEL_VERSION, summarizeTrials } from '../src/experiments/pendulum.ts'

const configuration = (value = 50, unit = 'cm') => ({ length: { value, unit }, releaseAngleDegrees: 5 })
const prediction = (id = 'prediction-1', atMs = 3, setup = configuration()) => ({
  type: 'record-prediction', atMs, id, configuration: setup,
  prediction: { periodSeconds: 1.3, rationale: 'A longer swing should take more time.' },
})
const trial = (id = 'trial-1', atMs = 7, elapsed = 14, channel = 'smartphone') => ({
  type: 'record-trial', atMs, id, measuredAtMs: atMs,
  observation: { elapsed: { value: elapsed, unit: 's' }, oscillations: 10 },
  provenance: { channel, method: 'stopwatch' },
})

function value(result) {
  assert.equal(result.ok, true, JSON.stringify(result))
  return result.value
}

function step(run, action) {
  return value(applyInvestigationAction(run, action))
}

function advance(run, atMs) {
  return step(run, { type: 'advance', atMs })
}

function fails(result, field, code) {
  assert.deepEqual(result, { ok: false, issues: [{ field, code }] })
}

function newRun() {
  return value(createInvestigation({ id: 'run', createdAtMs: 1 }))
}

function measuring() {
  const predicted = step(advance(newRun(), 2), prediction())
  return advance(advance(predicted, 4), 5)
}

test('follows the nine stages and gates feedback while retaining the prediction and physical reading', () => {
  const initial = newRun()
  assert.equal(initial.modelVersion, PENDULUM_MODEL_VERSION)
  assert.equal(initial.stage, 'introduction')
  assert.equal(investigationFeedback(initial), null)
  const waiting = advance(initial, 2)
  assert.equal(waiting.stage, 'prediction')
  assert.equal(investigationFeedback(waiting), null)
  assert.equal(initial.stage, 'introduction')

  const virtual = step(waiting, prediction())
  assert.equal(virtual.stage, 'virtual-investigation')
  assert.deepEqual(virtual.predictions[0].prediction, prediction().prediction)
  assert.ok(investigationFeedback(virtual).theoreticalPeriodSeconds > 1.4)
  const physical = advance(virtual, 4)
  assert.equal(physical.stage, 'physical-experiment')
  const measure = advance(physical, 5)
  assert.equal(measure.stage, 'measurement')

  const observed = step(measure, trial())
  assert.equal(observed.stage, 'measurement')
  assert.deepEqual(investigationFeedback(observed).summaries, [])
  assert.equal(observed.trials[0].observation.periodSeconds, 1.4)
  assert.equal(observed.trials[0].measuredAtMs, 7)
  assert.equal(observed.trials[0].recordedAtMs, 7)
  assert.equal(observed.trials[0].predictionId, 'prediction-1')
  const compared = advance(observed, 8)
  assert.equal(compared.stage, 'comparison')
  assert.deepEqual(investigationFeedback(compared).summaries[0].trialIds, ['trial-1'])
  const reflect = advance(compared, 9)
  assert.equal(reflect.stage, 'reflection')
  const revise = step(reflect, { type: 'record-reflection', atMs: 10, id: 'reflection-1', text: 'My estimate was below the observed period.' })
  assert.equal(revise.stage, 'revision')
  const revised = step(revise, {
    type: 'record-revision', atMs: 11, id: 'revision-1',
    prediction: { periodSeconds: 1.4 }, evidenceTrialIds: ['trial-1'],
  })
  const complete = advance(revised, 12)
  assert.equal(complete.stage, 'completion')
  assert.equal(complete.updatedAtMs, 12)
  assert.equal(complete.predictions[0].prediction.periodSeconds, 1.3)
  assert.deepEqual(complete.revisions[0].evidenceTrialIds, ['trial-1'])
  assert.equal(complete.revisions[0].reflectionId, 'reflection-1')
  assert.equal(complete.revisions[0].prediction.periodSeconds, 1.4)
  assert.equal(complete.trials[0].observation.periodSeconds, 1.4)
  assert.deepEqual(JSON.parse(JSON.stringify(complete)), complete)
  fails(applyInvestigationAction(complete, { type: 'repeat-trials', atMs: 13 }), 'stage', 'invalid_transition')
})

test('rejects skipped stages, invalid input and premature comparison or completion', () => {
  fails(createInvestigation({ id: '' }), 'id', 'malformed')
  fails(createInvestigation({ id: 'run' }), 'createdAtMs', 'missing')
  fails(createInvestigation({ id: 'run', createdAtMs: NaN }), 'createdAtMs', 'non_finite')
  const initial = newRun()
  fails(applyInvestigationAction(initial, trial()), 'stage', 'invalid_transition')
  fails(applyInvestigationAction(initial, { type: 'unknown', atMs: 2 }), 'action.type', 'malformed')
  const awaiting = advance(initial, 2)
  fails(applyInvestigationAction(awaiting, { type: 'advance', atMs: 3 }), 'stage', 'invalid_transition')
  fails(applyInvestigationAction(awaiting, { ...prediction(), prediction: { periodSeconds: 0 } }), 'prediction.periodSeconds', 'not_positive')
  assert.equal(investigationFeedback(awaiting), null)
  const run = measuring()
  fails(applyInvestigationAction(run, { type: 'advance', atMs: 6 }), 'trials', 'prerequisite')
  fails(applyInvestigationAction(run, { ...trial(), observation: { elapsed: { value: 14, unit: 'seconds' }, oscillations: 10 } }), 'elapsed.unit', 'unsupported_unit')
  assert.deepEqual(run.trials, [])
  const reflect = advance(advance(step(run, trial()), 8), 9)
  fails(applyInvestigationAction(reflect, { type: 'record-reflection', atMs: 10, id: 'reflection', text: ' ' }), 'reflection.text', 'malformed')
  const revise = step(reflect, { type: 'record-reflection', atMs: 10, id: 'reflection', text: 'Timing could be noisy.' })
  fails(applyInvestigationAction(revise, { type: 'advance', atMs: 11 }), 'revisions', 'prerequisite')
  const action = { type: 'record-revision', atMs: 11, id: 'revision', prediction: { periodSeconds: 1.4 } }
  for (const evidenceTrialIds of [[], ['unknown trial'], ['trial-1', 'trial-1']]) {
    fails(applyInvestigationAction(revise, { ...action, evidenceTrialIds }), 'evidenceTrialIds', 'invalid_evidence')
  }
})

test('keeps several repeats and an unexpected reading, and rejects duplicate IDs or inconsistent timestamps', () => {
  const measure = measuring()
  const first = step(measure, trial())
  fails(applyInvestigationAction(first, trial(' trial-1 ', 8)), 'id', 'duplicate_id')
  fails(applyInvestigationAction(first, trial('prediction-1', 8)), 'id', 'duplicate_id')
  fails(applyInvestigationAction(first, trial('old', 6)), 'atMs', 'timestamp_order')
  fails(applyInvestigationAction(first, { ...trial('earlier', 8), measuredAtMs: 2 }), 'measuredAtMs', 'timestamp_order')
  fails(applyInvestigationAction(first, { ...trial('future', 8), measuredAtMs: 9 }), 'measuredAtMs', 'timestamp_order')
  const compare = advance(first, 8)
  const repeat = step(compare, { type: 'repeat-trials', atMs: 9 })
  assert.equal(repeat.stage, 'measurement')
  assert.deepEqual(investigationFeedback(repeat).summaries, [])
  const unusual = step(repeat, trial('trial-2', 10, 70, 'feature-phone'))
  assert.equal(unusual.trials[1].observation.periodSeconds, 7)
  assert.deepEqual(unusual.trials[1].warnings, ['large_deviation'])
  assert.equal(unusual.trials[1].provenance.channel, 'feature-phone')
  const again = advance(unusual, 11)
  assert.deepEqual(investigationFeedback(again).summaries[0].trialIds, ['trial-1', 'trial-2'])
  assert.equal(investigationFeedback(compare).summaries[0].count, 1)
  assert.deepEqual(measure.trials, [])
  assert.deepEqual(again.predictions, first.predictions)
})

test('starts a new condition without exposing old feedback or merging lengths', () => {
  const original = advance(step(measuring(), trial()), 8)
  const next = step(original, { type: 'begin-condition', atMs: 9 })
  assert.equal(next.stage, 'prediction')
  assert.equal(investigationFeedback(next), null)
  assert.equal(next.trials[0].id, 'trial-1')
  const virtual = step(next, prediction('prediction-2', 10, configuration(1, 'm')))
  const measure = advance(advance(virtual, 11), 12)
  const compared = advance(step(measure, trial('trial-2', 13, 20, 'didi-pod')), 14)
  assert.deepEqual(compared.predictions.map(item => item.configuration.lengthMetres), [0.5, 1])
  assert.deepEqual(compared.trials.map(item => item.predictionId), ['prediction-1', 'prediction-2'])
  assert.deepEqual(investigationFeedback(compared).summaries[0].trialIds, ['trial-2'])
  assert.deepEqual(summarizeTrials(compared.trials).map(group => group.condition.lengthMetres), [0.5, 1])
})
