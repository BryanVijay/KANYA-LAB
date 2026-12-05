# Original prototype audit

This is the competition-era baseline. The [project README](README.md) describes the current application and publication media.

This audit covers `f5634fc` on `checkpoint/agent-00-prototype`. Agent 01A subsequently added a standalone pendulum engine and scientific tests. Contracts, test evidence and recovery instructions are in [ARCHITECTURE.md](ARCHITECTURE.md) and [TESTING.md](TESTING.md).

## Repository and runtime

| Area | Current implementation |
| --- | --- |
| Web | Vite 8.4.0 with strict TypeScript 7.0.2, plain DOM and CSS. `index.html` loads `src/main.ts`. Hash routing reads and validates fragments, replaces the content region and disposes active phone or pod sessions. |
| Packages | `package.json` and lockfile use the historical internal name `stembridge`. Top-level packages are Vite and TypeScript. There is no frontend framework, hosted AI SDK, Capacitor package, native project, or lint/test script. |
| Optional local speech | `vite.config.mjs` adds a same-origin status/transcription route to dev and preview. Python runs `local/whisper_worker.py` as a long-lived subprocess using cached Faster-Whisper, PyAV and NumPy. The existing local runtime is configured by the ignored `.env.local`. |
| Assets | One local student photo, twelve M4A mentor clips covering four topics in three languages, and inline SVG icons and circuit drawing. No remote fonts or scripts. The production build is about 2.1 MB on disk, including roughly 1.2 MB of mentor audio. |
| Offline | `public/sw.js` registers on production builds, caches the initial shell, bundle, local photo and mentor audio, and handles byte ranges for bundled audio. A connected first visit is needed for the web cache. |
| External resources | The survey citation and official scholarship or vocational links are user-initiated navigation. Core rules, figures and lessons are bundled. Browser recognition can use its browser vendor's speech service. |

## Routes and feature inventory

| Route | Functional now | Demonstration limits |
| --- | --- | --- |
| `#home` | Navigation to Daily STEM Lab, Basic Phone, student flow and other routes. | Fictional Asha profile/photo, concept framing and rural telecom statistics as supplied explanatory content. |
| `#profile` | Editable class, language, interests, connectivity, resources and budget. Profile validation, sample reset and local persistence. | One device-local profile initialized from Asha. There are no learner accounts or school records. |
| `#lab` | One SVG circuit with a switch, 1–9 V slider in 0.5 V increments, reset, current, power and visual brightness. The fixed 12 Ω model computes `I = V/R` and `P = VI` while closed. | Switch and voltage are in-memory controls. Brightness is a visual scaling of power. There are no learner predictions, physical readings, trials or uncertainty. |
| `#daily` | Water filtration, household solar load and smart grain storage questions. Answer validation, retry feedback, explanation, locally saved completion and associated career skills. | Curated multiple-choice lessons with fixed scenarios. Every correct option currently occupies the second position. Skill labels indicate completion, with no underlying experimental evidence. |
| `#phone` | Browser handset, numeric keypad and keyboard, language menu, call timer, transcript and replay. Menus for careers, circuits quiz, funding and Daily STEM Lab. Mission answer numbers can use speech. | There is no telephone integration. Call state and the transcript are session-only. The simulator shares mission completion with the web app, while its career choices and call state stay separate from the student profile. |
| `#roadmap` | Rule-based pathway based on the saved profile with study routes, practical skills, general funding guidance and suggestions from completed missions. | Stage copy and career suggestions are curated. There is no admissions, scholarship eligibility or outcomes matching service. |
| `#pods` | Four example discussions, prerecorded mentor responses in three languages, local text/voice questions, and a recording preview. | Ananya and the five learners are fictional. Messages stay in the current browser. There is no sync, actual screening or moderation service, membership, or lab facility booking. School supervision and ordinary-call access are proposed. |
| Voice dialog | Text input, short recordings, local Whisper or browser-recognition fallback, and device speech synthesis. A small conversation context can carry a selected track into follow-ups. | Responses come from keyword classification and curated text. There is no LLM API. The tutor gives scripted explanations and links, and has no live experiment context or progressive hints. |

## Language and persistence

- English, Kannada and Hindi content exists for circuit explanations, missions, IVR, tutor replies and Didi-Pods. The global shell, roadmap and profile remain mostly English. Several operational messages are also English. Preferences are set per surface. The phone chooses language per call and the Daily Lab and Didi-Pods selections are held in memory.
- The profile and mission completion IDs are stored in `localStorage` under `stembridge-profile-v1` and `kanya-lab-missions-v1`. The circuit controls, voice conversation and simulated call do not survive a page reload. Profile and mission data do not sync or export.
- Didi-Pods uses the `messages` object store in IndexedDB database `kanya-lab-didi-pods`. It saves text and audio blobs, with an in-memory fallback. The interface caps saved notes at 32 and recordings at 16 seconds and 2 MiB. Notes do not upload and there is no UI for deleting a saved note.
- The browser service worker cache and browser data are origin-specific. There is no app manifest or defined install flow. The packaged Android build will need its own persistence and app lifecycle tests.

## Baseline findings and technical risks

| Priority | Finding | Evidence and next decision |
| --- | --- | --- |
| High | Header overflows at 320 CSS px on all seven routes. | Headless Chrome measured 18 px of document overflow. The 292 px content width is smaller than the combined intrinsic brand and prototype badge widths plus their grid gap. The wider tested viewports fit. Adjust the shared navigation in a small follow-up and add a 320 px check. |
| High | Device speech behavior varies. | Controlled English audio transcribed correctly. The harness's fake microphone returned silence and English browser speech synthesis reported cancellation in the baseline run. Bundled Didi-Pods audio worked offline. Kannada local decoding is phonetic and speech quality on a physical microphone remains unverified. Retain text/keypad and assess each language on target hardware. |
| High | Shared-device privacy needs work before a pilot. | Profile, progress and raw pod voice notes share one browser profile. There is no per-learner access separation, retention policy, saved-note deletion or facilitator review. A normal reload preserves voice blobs. A deployment needs supervised roles, access limits and user-controlled data management. |
| Medium | Completed smartphone missions are read-only. | In Chrome, a correct answer disabled all three choices. Reopening shows the explanation but provides no retry. Decide how to preserve credit and still allow practice as part of the investigation design. |
| Medium | Offline updates use a manually set cache generation. | A new build with unchanged worker bytes can keep its existing cached shell and files offline. New assets are inferred from HTML links or listed explicitly. Add an update/version test and use build-derived cache versioning before distribution. |
| Medium | Voice worker is a local prototype service. | It processes one request at a time, enforces an accepted body size and inference timeout, and has origin checks for browser requests. A timeout or crash stops the worker. There is no automatic restart or production authentication, per-client rate limit or service monitoring. Requests are drained before the size rejection. Keep this service loopback-only. |
| Medium | Browser input and speech cross distinct trust boundaries. | User text and displayed transcripts are inserted with text nodes. Existing HTML templates interpolate curated content. Preserve that trust boundary when experiment text or synced journal content is introduced. Raw Didi-Pods recordings differ from transient tutor audio. Browser recognition may use a remote service and should remain optional with a clear notice. |
| Medium | Test and target coverage is thin. | Type checking and an ad hoc Chrome suite are available here. There is no tracked test suite, CI or supported device matrix. Before native rollout, verify persistence, voice permissions, accessibility and performance on a real low-end Android device. |
| Medium | The present progress model cannot support SkillProof. | Mission IDs are completion flags and can be overwritten across concurrent tabs or lost with browser storage. Replace experimental evidence with versioned local records and atomic writes as proposed in [ARCHITECTURE.md](ARCHITECTURE.md). |

Keyboard controls, language metadata in several panels, live status notices and reduced-motion CSS are present. Full screen-reader, language review and physical touch-device testing were outside this baseline. The credential-pattern check found no matches in checkpointed sources. This was a bounded source scan, with dependency vulnerability and privacy policy review still open.
