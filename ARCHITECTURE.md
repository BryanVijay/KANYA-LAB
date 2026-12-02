# Proposed experimental learning architecture

Build one framework-free TypeScript engine used by the web and Android interfaces. Keep model results, evidence and assessment independent of the current DOM, microphone, Vite server and any AI.

## Agent 01A engine

| Module | Contract |
| --- | --- |
| `src/experiments/pendulum.ts` | Validates input and calculates period, duration, deviations and grouped trial statistics. `createTrial` returns a versioned physical observation with its prediction and source. |
| `src/experiments/investigation.ts` | Creates a plain-data run, applies guarded actions, and gates model or comparison feedback. One state can be consumed by smartphone, feature-phone and Didi Pod adapters. |

### Measurement and model

- `configuration.length` records a numeric value with `m` or `cm`. Validation preserves the original quantity and converts it to metres. Omitted gravity defaults to **9.81 m/s²**. Optional release angle is the displacement magnitude in degrees, from 0 to 180.
- `observation.elapsed` records a numeric value with `s` or `ms`, and `observation.oscillations` is a positive safe integer counting complete cycles. The model preserves the original entry and derives elapsed seconds and observed period. Missing units, malformed values, non-finite numbers and non-positive lengths, times, cycle counts or gravity return field-level issues.
- A trial includes its unique ID within a run, setup, original prediction, measurement time, reporting channel and method, model version, comparison and warnings. When a trial is recorded in an investigation, it also includes the prediction ID and recording time. Timestamps are caller-supplied epoch milliseconds. A trial represents a reported physical observation.
- The equations are `T_theory = 2π√(L/g)`, `t_predicted = N × T_theory`, `T_observed = elapsed_seconds / N`, `signed_deviation = T_observed − T_theory`, and `percentage_deviation = |signed_deviation| / T_theory × 100`. The last value is `null` if it exceeds finite numeric range. UI adapters should round for display.
- The ideal model assumes a point bob, a light inextensible string, a fixed pivot, uniform gravity, negligible drag, planar oscillation and small release angles. Release above 10° receives an outside-small-angle warning. Zero receives a warning because release from rest at equilibrium gives no swing. A discrepancy of 25% or more receives an investigation flag. The thresholds guide review and carry no accuracy or grading claim. Every valid observation remains available.
- `summarizeTrials` expects validated, unique trial records. It groups them by SI length, gravity, recorded angle, timing method and model version. Equivalent length units pool, distinct lengths stay separate, and the recording channel can vary. The caller still needs to hold unrecorded conditions constant. The grouped mean, extrema and sample standard deviation describe the observations. The deviation is absent for a single trial, and the engine produces no measurement uncertainty estimate.

### State and adapter use

Start with `createInvestigation({ id, createdAtMs })`. Use `applyInvestigationAction(run, action)` to advance, record a prediction, record an observation, reflect and revise. Each successful result is a replacement run. Failure results leave the prior run usable. Preserve run and trial IDs across adapters and use non-decreasing action timestamps.

The sequence runs through introduction, prediction, virtual investigation, physical experiment, measurement, comparison, reflection, revision and completion. `investigationFeedback` returns `null` until the current prediction is recorded. It reveals trial summaries at comparison. The adapter should render current feedback through this function. `repeat-trials` returns to measurement for the same prediction. `begin-condition` requests a fresh prediction and retains earlier conditions and evidence in history. A revision cites one or more trials from the current prediction, and completion requires a revision for the current reflection.

The implementation exposes serializable state and leaves storage, shell integration, learner-visible instructions, rubric, and UI to later work. The broader design below describes those future layers.

```mermaid
flowchart LR
  A["TwinLab web and Android UI"] --> C["Investigation actions and validation"]
  B["Browser Call-to-Lab adapter"] --> C
  D["Versioned experiment definitions"] --> C
  C --> E["Deterministic models and analysis"]
  C --> F["Local investigation store"]
  E --> G["Journal and comparisons"]
  F --> G
  G --> H["SkillProof rubric"]
  G --> I["Reviewed hints and optional mentor"]
```

## Proposed modules

| Area | Responsibilities |
| --- | --- |
| `src/experiments/domain/` | Types for definitions, quantities, run actions and evidence. Finite-value checks, allowed units, bounds, state transitions and ID-based idempotency. Pure imports suitable for Node tests. |
| `src/experiments/models/` | Explicit unit conversions, pendulum model, summary statistics and comparison. Numeric inputs and outputs with no DOM, storage, speech or network calls. Round in the interface. |
| `src/experiments/definitions/` | Versioned definitions, objectives, equipment, reviewed constraints, input bounds, variable descriptions, localized setup instructions, hints and rubric. |
| `src/experiments/persistence/` | Repository interface with an IndexedDB implementation for structured records and a memory test adapter. Persist an accepted action and its updated run in one transaction. |
| `src/experiments/adapters/` | TwinLab UI and browser Call-to-Lab adapter. Translate sliders, forms, keypad entries and speech transcripts into the same typed actions. Confirm transcribed values and units before saving. |
| `src/experiments/assessment/` | Compute rubric outcomes from stored evidence IDs, record rubric/version provenance, and produce labels such as practised, partial or not evidenced. |
| `src/experiments/hints/` | Reviewed, localized hint sequences selected by run state. A later optional mentor receives redacted context, model outputs and the next permitted hint. |

Keep existing `src/main.ts`, `src/ivr.ts` and `src/phone.ts` as entry points. Add an explicit experiment route or menu option in a later phase after the engine works. The React-free architecture and hash routes already suit locally packaged assets.

## Definition and run contracts

- An **experiment definition** has an ID, revision, model revision, localizable learning target, material list, safety instructions, variables, allowable units and ranges, measurement procedure, recommended repeat count, comparison rules, progressive hints and evidence rubric. Pin the revisions in a run so an update preserves the meaning of past evidence.
- A **run** has an ID, definition and model revisions, language, status, timestamps and a local learner slot if needed. Model data, predictions, physical trials, journal entries and revisions each carry stable IDs and provenance. Input source records smartphone form, keypad or confirmed speech, and the value's origin records learner prediction, physical self-report or deterministic model.
- A **prediction** captures the learner's expected trend and rationale before collecting trials. Preserve revisions with links to the previous prediction and supporting observation IDs.
- A **physical trial** stores the original entered values and units, canonical SI values, the condition or group ID, measurement method, optional uncertainties, and optional contextual observations. Record length from pivot to the bob's center, release angle if measured, total elapsed time and whole cycle count. The model result is a distinct record. An invalid trial can be corrected or excluded with a reason while retaining the original record.
- An **action** carries a unique action ID, run ID, expected revision and validated payload. Examples include `StartRun`, `SavePrediction`, `AddTrial`, `ExcludeTrial`, `ShowHint` and `ReviseExplanation`. Repeating the same action ID returns the existing result. Transaction failures preserve the last committed run.
- A **journal** combines the learner's prediction, setup, raw trials, comparison and reflection. A competency links to the particular actions that support it. Keep a local prototype export shareable without personally identifying fields.

Use an explicit sequence from setup acknowledgment to prediction, trial collection, comparison and revision. Permit resuming a partially completed run and collecting additional trials after a comparison. Save locally before changing between surfaces.

## Flagship experiment — simple pendulum

Use a fixed pivot, lightweight soft bob, string, ruler and a timer. For the initial model, approximate the bob as a point mass, the string as light and inextensible, and motion as planar at a small release angle. The engine uses the labelled reference gravity `g = 9.81 m/s²` by default. Actual local gravity and real apparatus can differ.

```text
Model period  T_model = 2π sqrt(L / g)        L in metres, g in m/s²
Trial period  T_obs   = elapsed_seconds / number_of_full_cycles
Residual      delta   = mean(T_obs) − T_model
```

The learner records a length and predicts how increasing it will affect the period, times several complete cycles, repeats each condition, and then changes only the length. A first lesson can request two lengths, three trials per length and 10 full cycles per trial. These are teaching defaults for review. Allow fewer valid trials and mark their evidence as partial. Show the warning when a release angle exceeds the small-angle teaching limit, and interpret the ideal result accordingly.

Group trials by fixed condition and display the mean and observed spread with their units and repeat count. Use sample standard deviation when there are at least two trials. If reporting uncertainty of the estimated mean, expose the repeatability contribution `s/√n` and the instrument or timing contribution separately, and explain their assumptions. Whole-cycle count is an exact input after confirmation. With elapsed-time uncertainty `u_t`, the per-trial contribution is `u_t/N`. With reference gravity fixed, the model's first-order length contribution is `T_model × u_L/(2L)`. Unknown uncertainty stays unknown. Combine independent terms only when the assumptions are documented. Avoid turning a residual or uncertainty band into a single right-or-wrong grade.

Show predicted and observed periods side by side with consistent units, raw timing entries and a residual. An optional small plot can show model and measurements versus length or compare `T²` with length. One common residual prompt is to check cycle counting, pivot-to-center measurement, release angle and timing variation. The learner decides what to try next and records the result.

## Shared state and safe defaults

The browser's two interfaces can reopen the same run from an origin-scoped local repository. An installed Android build has a separate origin and device store. A future telephone adapter must persist its own resumable run, validate keypad and audio input, and identify participants using a reviewed school-approved scheme. It would exchange versioned actions through a supervised service. The current simulator creates no telephone call.

First-line hints should work entirely from reviewed content, such as where to measure length, how to count full cycles, and how to compare repeats. Offer them progressively and record only hint-use events needed by the rubric. If an AI mentor is later authorized, give it structured model results and learner-provided observations, mark those sources, and enforce that it cannot invent measurements, recalculate authoritative results, or override reviewed safety restrictions. Keep the core investigation usable when the AI is unavailable.

Require an approved safety definition before offering a real experiment. Use age-appropriate materials, a stable mount, clearance around the swing and adult help when needed. Keep later electrical, chemical, heat or environmental activities under separate review. Every view must show the same approved constraints. Didi Pods support should be group-based and school-supervised, with no unsupervised contact channel.
