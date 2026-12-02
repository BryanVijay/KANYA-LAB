import {
  PENDULUM_MODEL_VERSION,
  createTrial,
  failure,
  identifier,
  isRecord,
  success,
  summarizeTrials,
  theoreticalPeriod,
  timestamp,
  validateConfiguration,
  validatePrediction,
} from './pendulum.ts'
import type {
  Configuration, ConfigurationInput, ObservationInput, Prediction, Provenance,
  Result, ScientificIssue, Trial, TrialSummary,
} from './pendulum.ts'

export type Stage =
  | 'introduction' | 'prediction' | 'virtual-investigation' | 'physical-experiment'
  | 'measurement' | 'comparison' | 'reflection' | 'revision' | 'completion'

type Entry = { readonly id: string; readonly atMs: number }
export type RecordedPrediction = Entry & { readonly configuration: Configuration; readonly prediction: Prediction }
export type RecordedTrial = Trial & { readonly predictionId: string; readonly recordedAtMs: number }
export type Reflection = Entry & { readonly predictionId: string; readonly text: string }
export type Revision = Entry & {
  readonly reflectionId: string
  readonly prediction: Prediction
  readonly evidenceTrialIds: readonly string[]
}
export type Investigation = {
  readonly id: string
  readonly stage: Stage
  readonly modelVersion: typeof PENDULUM_MODEL_VERSION
  readonly createdAtMs: number
  readonly updatedAtMs: number
  readonly activePredictionId: string | null
  readonly activeReflectionId: string | null
  readonly predictions: readonly RecordedPrediction[]
  readonly trials: readonly RecordedTrial[]
  readonly reflections: readonly Reflection[]
  readonly revisions: readonly Revision[]
}
export type InvestigationAction =
  | { readonly type: 'advance' | 'repeat-trials' | 'begin-condition'; readonly atMs: number }
  | (Entry & { readonly type: 'record-prediction'; readonly configuration: ConfigurationInput; readonly prediction: Prediction })
  | (Entry & {
    readonly type: 'record-trial'
    readonly observation: ObservationInput
    readonly provenance: Provenance
    readonly measuredAtMs: number
  })
  | (Entry & { readonly type: 'record-reflection'; readonly text: string })
  | (Entry & { readonly type: 'record-revision'; readonly prediction: Prediction; readonly evidenceTrialIds: readonly string[] })

type StateIssue = {
  readonly field: string
  readonly code: 'invalid_transition' | 'prerequisite' | 'duplicate_id' | 'timestamp_order' | 'invalid_evidence'
}
export type InvestigationResult = Result<Investigation, ScientificIssue | StateIssue>

function stateFailure(field: string, code: StateIssue['code']): InvestigationResult {
  return { ok: false, issues: [{ field, code }] }
}

export function createInvestigation(input: unknown): InvestigationResult {
  if (!isRecord(input)) return failure('investigation', input === undefined ? 'missing' : 'malformed')
  const id = identifier(input.id, 'id')
  if (!id.ok) return id
  const instant = timestamp(input.createdAtMs, 'createdAtMs')
  if (!instant.ok) return instant
  return success({
    id: id.value,
    stage: 'introduction',
    modelVersion: PENDULUM_MODEL_VERSION,
    createdAtMs: instant.value,
    updatedAtMs: instant.value,
    activePredictionId: null,
    activeReflectionId: null,
    predictions: [],
    trials: [],
    reflections: [],
    revisions: [],
  })
}

function currentTrials(run: Investigation) {
  return run.trials.filter(trial => trial.predictionId === run.activePredictionId)
}

function entryId(run: Investigation, input: unknown): Result<string, ScientificIssue | StateIssue> {
  const id = identifier(input, 'id')
  if (!id.ok) return id
  const exists = [run.predictions, run.trials, run.reflections, run.revisions].some(entries =>
    entries.some(entry => entry.id === id.value),
  )
  return exists ? { ok: false, issues: [{ field: 'id', code: 'duplicate_id' }] } : id
}

function update(run: Investigation, atMs: number, changes: Partial<Investigation>): InvestigationResult {
  return success({ ...run, ...changes, updatedAtMs: atMs })
}

function advance(run: Investigation, atMs: number): InvestigationResult {
  switch (run.stage) {
    case 'introduction': return update(run, atMs, { stage: 'prediction' })
    case 'virtual-investigation': return update(run, atMs, { stage: 'physical-experiment' })
    case 'physical-experiment': return update(run, atMs, { stage: 'measurement' })
    case 'measurement':
      return currentTrials(run).length
        ? update(run, atMs, { stage: 'comparison' })
        : stateFailure('trials', 'prerequisite')
    case 'comparison': return update(run, atMs, { stage: 'reflection' })
    case 'revision':
      return run.revisions.some(revision => revision.reflectionId === run.activeReflectionId)
        ? update(run, atMs, { stage: 'completion' })
        : stateFailure('revisions', 'prerequisite')
    default: return stateFailure('stage', 'invalid_transition')
  }
}

function reviewedResults(stage: Stage) {
  return stage === 'comparison' || stage === 'reflection' || stage === 'revision' || stage === 'completion'
}

/** Apply a guided action without mutating the supplied run or its histories. */
export function applyInvestigationAction(run: Investigation, action: InvestigationAction): InvestigationResult {
  if (!isRecord(action)) return failure('action', 'malformed')
  const instant = timestamp(action.atMs, 'atMs')
  if (!instant.ok) return instant
  const atMs = instant.value
  if (atMs < run.updatedAtMs) return stateFailure('atMs', 'timestamp_order')
  if (run.stage === 'completion') return stateFailure('stage', 'invalid_transition')

  switch (action.type) {
    case 'advance': return advance(run, atMs)
    case 'begin-condition':
    case 'repeat-trials': {
      if (!reviewedResults(run.stage)) return stateFailure('stage', 'invalid_transition')
      const newCondition = action.type === 'begin-condition'
      return update(run, atMs, {
        stage: newCondition ? 'prediction' : 'measurement',
        activePredictionId: newCondition ? null : run.activePredictionId,
        activeReflectionId: null,
      })
    }
    case 'record-prediction': {
      if (run.stage !== 'prediction') return stateFailure('stage', 'invalid_transition')
      const id = entryId(run, action.id)
      if (!id.ok) return id
      const configuration = validateConfiguration(action.configuration)
      if (!configuration.ok) return configuration
      const theory = theoreticalPeriod(configuration.value)
      if (!theory.ok) return theory
      const prediction = validatePrediction(action.prediction)
      if (!prediction.ok) return prediction
      return update(run, atMs, {
        stage: 'virtual-investigation',
        activePredictionId: id.value,
        predictions: [...run.predictions, { id: id.value, atMs, configuration: configuration.value, prediction: prediction.value }],
      })
    }
    case 'record-trial': {
      if (run.stage !== 'measurement') return stateFailure('stage', 'invalid_transition')
      const prediction = run.predictions.find(entry => entry.id === run.activePredictionId)
      if (!prediction) return stateFailure('prediction', 'prerequisite')
      const id = entryId(run, action.id)
      if (!id.ok) return id
      const measured = timestamp(action.measuredAtMs, 'measuredAtMs')
      if (!measured.ok) return measured
      if (measured.value < prediction.atMs || measured.value > atMs) return stateFailure('measuredAtMs', 'timestamp_order')
      const trial = createTrial({
        id: id.value,
        configuration: prediction.configuration,
        prediction: prediction.prediction,
        observation: action.observation,
        provenance: action.provenance,
        measuredAtMs: measured.value,
      })
      if (!trial.ok) return trial
      return update(run, atMs, {
        trials: [...run.trials, { ...trial.value, predictionId: prediction.id, recordedAtMs: atMs }],
      })
    }
    case 'record-reflection': {
      if (run.stage !== 'reflection') return stateFailure('stage', 'invalid_transition')
      if (!run.activePredictionId) return stateFailure('prediction', 'prerequisite')
      const id = entryId(run, action.id)
      if (!id.ok) return id
      const text = identifier(action.text, 'reflection.text')
      if (!text.ok) return text
      return update(run, atMs, {
        stage: 'revision',
        activeReflectionId: id.value,
        reflections: [...run.reflections, { id: id.value, atMs, predictionId: run.activePredictionId, text: text.value }],
      })
    }
    case 'record-revision': {
      if (run.stage !== 'revision') return stateFailure('stage', 'invalid_transition')
      if (!run.activeReflectionId) return stateFailure('reflection', 'prerequisite')
      const id = entryId(run, action.id)
      if (!id.ok) return id
      const prediction = validatePrediction(action.prediction)
      if (!prediction.ok) return prediction
      const allowed = new Set(currentTrials(run).map(trial => trial.id))
      const evidence = action.evidenceTrialIds
      if (!Array.isArray(evidence) || !evidence.length || new Set(evidence).size !== evidence.length) {
        return stateFailure('evidenceTrialIds', 'invalid_evidence')
      }
      if ([...evidence].some(trialId => !allowed.has(trialId))) return stateFailure('evidenceTrialIds', 'invalid_evidence')
      return update(run, atMs, {
        revisions: [...run.revisions, { id: id.value, atMs, reflectionId: run.activeReflectionId, prediction: prediction.value, evidenceTrialIds: [...evidence] }],
      })
    }
    default: return failure('action.type', 'malformed')
  }
}

export type InvestigationFeedback = {
  readonly theoreticalPeriodSeconds: number
  readonly summaries: readonly TrialSummary[]
}

/** Adapters should use this gate for current-condition model and comparison feedback. */
export function investigationFeedback(run: Investigation): InvestigationFeedback | null {
  if (run.stage === 'introduction' || run.stage === 'prediction') return null
  const prediction = run.predictions.find(entry => entry.id === run.activePredictionId)
  if (!prediction) return null
  const theory = theoreticalPeriod(prediction.configuration)
  if (!theory.ok) return null
  return {
    theoreticalPeriodSeconds: theory.value,
    summaries: reviewedResults(run.stage) ? summarizeTrials(currentTrials(run)) : [],
  }
}
