# Agent 00 baseline and verification

This record refers to the original local checkout and its private checkpoint IDs. See the [project README](README.md#verification) for current checks on the published tree.

The audit ran on December 2, 2026 on an arm64 Mac with Node 26.13.1 and npm 11.20.0. It used the existing local Vite server and isolated headless Chrome profiles. A separate Vite production preview and a plain static server were used for offline and portability checks. Controlled speech input exercised recording and transcription without using a physical microphone.

## Recoverable source checkpoint

- Local branch `checkpoint/agent-00-prototype` points to `f5634fc50afd6de83e651e3be904e183bd3f7296`.
- Parent `567061e919579e9d9ce36d485092874933a9e4fd` remains the tip of the active `main` branch. It followed the initial prototype commit `3253391`.
- An alternate index captured the existing tracked edits, untracked Daily Lab and Didi-Pods source, and twelve bundled audio assets. It left the original worktree contents and staging area as they were. The checkpoint includes 42 files and excludes `.env.local`, `node_modules/`, `dist/`, credential and signing-key patterns, local Python/site packages, and model files. A targeted credential-pattern scan found no matching source files. There is no remote configured.
- Agent 00 adds the six documentation files in the current worktree. The checkpoint represents the pre-audit application.

Inspect or run the checkpoint in a separate directory. Use a path that does not already exist.

```sh
git show --stat checkpoint/agent-00-prototype
git worktree add --detach ../kanya-lab-baseline checkpoint/agent-00-prototype
cd ../kanya-lab-baseline
npm ci
npm run build
npm run dev -- --host 127.0.0.1 --port 5180 --strictPort
```

The optional local Whisper service needs a compatible Python runtime with Faster-Whisper, PyAV and NumPy, plus a locally cached model. Supply those paths in an ignored local environment file as `STEMBRIDGE_WHISPER_PYTHON` and `STEMBRIDGE_WHISPER_MODEL`. The source checkpoint runs independently of that configuration for its text, keypad and experimental features.

## Command results

| Check | Result |
| --- | --- |
| `./node_modules/.bin/tsc --noEmit` | Passed. |
| `npm run build` | Passed. Type checking and Vite built 24 modules into `dist/`. Main output was 137.63 kB JS and 35.41 kB CSS before gzip. |
| `git diff --check` | Passed for tracked working changes. The alternate-index checkpoint also passed `git diff --cached --check` during capture. |
| `node --check public/sw.js`, `node --check vite.config.mjs`, Python AST parse | Passed. |
| Lint and test scripts | Repository defines only `dev`, `build` and `preview`. No lint command, test command, tracked suite or CI workflow exists. |
| Server readiness | Vite returned HTTP 200 at `http://127.0.0.1:5173/`. Its local voice status was `ready`. A separate static-only preview returned 404 for that endpoint and the typed tutor still worked. |
| Android tooling check | ADB 37.0.3 ran and listed no connected device or booted emulator. An API 37.0 AVD is configured. No APK or native device smoke test ran. |

## Browser smoke results

| Scenario | Baseline evidence |
| --- | --- |
| Smartphone profile and roadmap | Loaded the sample, generated a pathway and displayed skill connections from completed missions. |
| Pocket Lab | Closed the switch and verified 0.75 W at 3 V and 3.00 W at 6 V. Tested the typed circuit tutor from the lab. |
| Daily STEM Lab | Tried a wrong answer, completed water filtration, and completed phone solar and grain challenges by voice or keypad. Progress was visible in the smartphone lab and roadmap. After completion, the three smartphone answer controls were disabled. |
| Basic Phone | Verified call welcome, language selection, localized Kannada and Hindi mission prompts, keypad flow, spoken English option via local Whisper, and end call. The call and transcript are browser state. |
| Didi-Pods | Verified the five-person sample group, offline mentor audio in English, Kannada and Hindi, topic switch stopping playback, and typed and recorded questions surviving offline reload. Recording used a controlled browser audio stream and released the track after capture. |
| Tutor | Three English turns transcribed from controlled audio and reused study context for funding advice. Denied microphone permission and typed fallback were handled. The fake-microphone-input run reported “No audible speech was detected.” In the three-turn run, browser synthesis reported cancellation and logged no starts. The static preview session also logged no English synthesis start. These are baseline voice limitations in the test environment, distinct from bundled audio playback. |
| Offline and static | Vite preview confirmed offline reload with local media and persistence. A plain HTTP server serving only `dist/` confirmed the typed tutor without the Whisper route and mission completion after an offline reload. This confirms a web build boundary, with actual Android cold startup still unverified. |
| Desktop and mobile | Visited all seven routes at 1440, 1280, 1024, 920, 820, 760, 541, 540, 390, 360 and 320 CSS px. The first ten widths had no measured horizontal overflow or navigation label collision. At 320 px all seven routes overflowed horizontally by 18 px. The 292 px header grid has approximately 324 px of intrinsic width from the brand, badge and gap. |
| Runtime failures | Smoke scripts recorded no uncaught browser exceptions. The 320 px overflow and speech caveats above are baseline findings. Physical mic accuracy, WebView behavior and assistive technology compatibility remain open. |

The browser checks used existing session-local harnesses for the prototype and Didi-Pods plus temporary layout and static-host probes for this audit. They are excluded from the repository. Use the manual checks below for reproduction until the suite is tracked.

## Manual checks and future test baseline

1. Run `npm run build` and launch `npm run dev`. From Home, restore the sample profile and generate a roadmap. Open Pocket Lab and compare open/closed behavior and readings at 3 V and 6 V.
2. In Daily STEM Lab, choose one wrong and one correct water answer. In Basic Phone, choose **Call → 2 → 4 → 2** for the English solar mission, then press **2** or speak “Option two.” Verify progress and roadmap after switching surfaces. End the call and check that the UI returns to idle.
3. Open Didi-Pods and play a reply in each language. Save a sample text question and one short non-sensitive recording. Change topics during playback, then reload and check that the saved entries and replay controls persist.
4. In a fresh browser profile use `npm run preview`, visit once online and wait for service-worker activation. Disable the network and reload. Check the labs, keypad flow, sample audio and saved data. For a static-only check, serve `dist/` with any local static server and use the typed tutor with the voice API absent.
5. Test all routes at 1440, 390 and 320 CSS px. Verify focus, keyboard operation, text scaling, reduced motion and denied permissions. Preserve the 320 px overflow as a known baseline until addressed.
6. Agent 01 should add tracked pure calculation and run-state tests and a repeatable browser smoke suite. If the target device can be supplied, add its exact OS, WebView and permissions to the native acceptance record. See [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) and [ANDROID_BUILD.md](ANDROID_BUILD.md).

## Agent 01A scientific verification

Use Node 22.6 or newer for built-in TypeScript syntax stripping, along with the repository's Vite Node requirements. The checks ran on Node 26.13.1.

```sh
npm test
./node_modules/.bin/tsc --noEmit
npm run build
```

The **17 Node tests** in `tests/pendulum.test.mjs` and `tests/investigation.test.mjs` passed. They cover independently calculated reference periods, unit conversion, malformed and unrepresentable numbers, discrepancies, sample spread, grouping by experimental condition, and the gated investigation flow. They also verify prediction and evidence preservation, duplicate ID rejection, sequencing, and JSON serialization. Type checking and the production build passed.

Agent 01A adds no browser routes. Its checks cover the independent engine and production compilation. Agent 01B should verify the rendered investigation, offline storage, and baseline browser routes after integration. No storage migration, instrument uncertainty input, or device test was added by Agent 01A.

The local recovery branch is `checkpoint/agent-01a-twinlab`, based on the Agent 00 checkpoint. Inspect the result with `git show --stat checkpoint/agent-01a-twinlab`.
