# Development roadmap

This document records the original delivery plan and handoffs. The [current roadmap](README.md#prototype-limits-and-roadmap) reflects the implemented Lens and TwinLab work.

## Delivery sequence

1. **Agent 00 — Audit and preserve.** Capture the working prototype, establish baseline evidence and document the design and Android readiness.
2. **Agent 01A and 01B — TwinLab.** Agent 01A implements the pendulum domain, calculations, guided state and scientific tests. Agent 01B connects the engine to local persistence and a narrow browser investigation flow. Keep all existing routes available.
3. **Call-to-Lab.** Add a keypad-first pendulum flow to the existing browser simulator using the same run actions. Confirm each value and unit, support resume, and play reviewed instructions in English, Kannada and Hindi where available. Real telephone integration needs a separate service, privacy and operational review.
4. **SkillProof and journals.** Validate the rubric with teachers. Show how each competency links to evidence, uncertainty and revision. Add a privacy-reviewed way to share a learner-selected record with a facilitator.
5. **Didi Pods and scientific mentoring.** Pilot supervised shared lab access, materials and facilitator instructions. Use deterministic progressive hints first and assess any optional AI explanation layer on those same learning outcomes.
6. **Android packaging.** Produce a local debug APK, verify the core experiment in airplane mode on the intended low-end device, and measure load time and memory before adding optional native integrations.
7. **KANYA Lens.** Consider camera-assisted AR investigations only after the offline investigation workflow is proven and camera privacy and device performance have been reviewed.

## Agent 01 handoff

### Deliverables in order

1. **Work from the preserved prototype.** Use the baseline checkpoint in [TESTING.md](TESTING.md) to compare behavior. Choose module boundaries from [ARCHITECTURE.md](ARCHITECTURE.md). Leave the existing circuit, missions, IVR and tutor implementation operational while adding the engine.
2. **Define the pendulum data and validations.** Establish versioned definition and run types. Use a closed unit vocabulary for length and time, bounded positive lengths, finite elapsed time and integer cycle counts. Describe the allowed angle/setup. Keep displayed values, raw entries and canonical measurements distinguishable.
3. **Implement and test pure calculations first.** Convert centimetres to metres, compute reference period, trial period, the mean, sample spread, uncertainty contributions and signed residual. Use explicit errors or typed missing results. Test empty, single and repeated trial groups. Ensure the scientific modules load with no DOM, storage, speech or network.
4. **Implement run transitions and the repository.** Require a saved prediction before physical trial collection in the guided flow, preserve the original prediction and measurements, and add append-only explanation revisions. Apply each action and updated run in one local IndexedDB transaction with an in-memory test adapter. Include stale-revision, retry and failed-write tests.
5. **Add a minimal, accessible investigation.** Introduce a pendulum view in the existing application. Guide setup and collect a prediction. Let the learner change model length and see the calculated period before recording physical trials. Show the comparison and allow a revision backed by observations. If the pendulum is animated, derive its period from the same model and provide a reduced-motion view. Include keyboard controls, explicit unit labels and text summaries. Use strings keyed by locale and ship a tested fallback for missing translations.
6. **Connect evidence and hints.** Derive a first evidence-only rubric for prediction, repeatable measurement, comparing with a model and revising an explanation. Teach with deterministic hints scoped to the current step. Link every awarded competency to its supporting action IDs. Keep phone-adapter and optional AI work in subsequent phases.
7. **Verify and hand off.** Run the pure tests and production build. Rehearse one offline end-to-end pendulum session, interrupt/reload it, and confirm history survives. Re-run existing phone, Pocket Lab, Daily STEM Lab, roadmap, Didi-Pods and tutor checks. Record measured limitations in [TESTING.md](TESTING.md).

### Suggested first tests

- Validate reference periods at lengths such as 0.25 m, 0.50 m and 1.00 m to a documented tolerance. Confirm that doubling length increases period by a factor of √2.
- Confirm `14 seconds / 10 cycles = 1.4 seconds` with unit conversion fixtures for centimetres and milliseconds. Reject zero cycles, negative lengths and non-finite input.
- Cover multiple trial groups, excluded trials, one observation with no sample deviation, and uncertainty fields left blank. Compare unrounded values.
- Reject an action with a missing prerequisite or stale revision. Replaying a previously saved action leaves one trial in the journal. Reopening the same run produces the same model result and rubric evidence.
- Verify a short explanation revision cites a real measurement or observation. A run with only a virtual result cannot earn physical measurement evidence.
- On a 320–390 px touch viewport, test entry, result readability and resume. On Android, repeat the test on the intended device after the packaging phase.

Agent 01 should end with one complete physical–virtual investigation and its tests. A full platform redesign, real telephone or mentor services, APK distribution and KANYA Lens remain later milestones.

## Agent 01B handoff

1. Use `checkpoint/agent-01a-twinlab` and the Agent 01A test commands in [TESTING.md](TESTING.md). Start from the actual module contracts in [ARCHITECTURE.md](ARCHITECTURE.md).
2. Add a small investigation adapter that collects quantities with explicit units, submits typed actions and renders feedback through `investigationFeedback`. Present disagreements as observations to investigate and show warnings alongside their numbers. Preserve the learner's unrounded data.
3. Save serialized runs with version checks and atomic IndexedDB writes, with a memory fallback when storage is unavailable. On resume, check the saved schema and model version before rendering. Make the same run available to a later Call-to-Lab adapter.
4. Verify a full offline run with two lengths, a repeat, a reflection and a revision. Confirm exact record preservation after reload. Keep the existing routes available and treat device, Android and telemetry work as separate phases.
