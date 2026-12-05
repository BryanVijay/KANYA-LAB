# KANYA_LAB 2.0 project context

This document records the original design direction. The [project README](README.md) lists the experiences now implemented.

**Turning everyday life into a STEM laboratory.**

KANYA_LAB began as an IEEE Women in Engineering competition prototype for rural girls in India. A judge found the general tutoring experience easy to reproduce with a general-purpose assistant and singled out virtual laboratories for further development. KANYA_LAB 2.0 puts the learner's own experimental work at the center.

A learner should be able to predict what will happen, use an interactive model, make physical measurements with accessible materials, compare the two sets of results, and revise an explanation. The design should work on a shared low-end Android device with intermittent connectivity. Core science, assessment and journaling run locally.

## Approved direction

| Component | Intended purpose |
| --- | --- |
| TwinLab | Connect a virtual model with a real investigation. The first experiment is a simple pendulum. |
| Call-to-Lab | Guide the same physical investigation through audio and keypad steps. Use the browser's phone simulator for the first integration. A live telephone service is a later phase. |
| SkillProof | Record demonstrable competencies from predictions, trials, observations and revisions. Keep the evidence linked to the record. |
| Didi Pods | Support school-supervised shared lab facilities, instruments, devices and facilitators. The current Didi-Pods demo is a group mentorship thread with fictional participants and local voice notes. |
| Scientific mentor | Offer progressive, contextual hints and prompts to reflect. Reviewed models calculate results locally. Optional AI may explain or ask questions using supplied experiment context. |
| Android app | Use Capacitor to package the same web build into an installable APK for low-end Android devices. |

Retain the existing multilingual, career and offline experience as the prototype evolves. Keep the current Pocket Lab available until the new engine has an equivalent, tested way to run its experiment.

## Learner safety and privacy

Use short, low-risk activities with reviewed materials, setup and stopping conditions. Learners enter their own observations. A journal should identify these as self-reported evidence and keep teacher-verified evidence distinct if verification is introduced. Minimize personally identifying data on shared devices. Treat school-supervised group access, screened adults and reviewed messages as requirements for any real mentorship rollout.

## Later phase — KANYA Lens

KANYA Lens is a Pokémon GO-inspired science discovery concept for investigating phenomena through a smartphone camera. A later phase can assess AR overlays and object recognition, camera consent, supervised use, and performance on target devices. This phase contains design notes only. The first pendulum investigation needs a ruler and timer, so the science engine and its Android trials can proceed without camera access.

## Agent 00 boundary

This pass records the existing prototype, verifies its baseline and proposes a development sequence. Implementation of TwinLab and creation of the Android project are subsequent work. See the [current-state audit](CURRENT_STATE.md), [proposed architecture](ARCHITECTURE.md), [development roadmap](DEVELOPMENT_ROADMAP.md), [Android assessment](ANDROID_BUILD.md), and [testing record](TESTING.md).
