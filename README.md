# KANYA_LAB

**A development prototype for hands-on STEM learning in rural India. Created by Bryan Vijay.**

KANYA_LAB began as an IEEE Women in Engineering competition project for girls who may share a phone, have intermittent internet access, or attend a school with limited laboratory equipment. The original idea was to turn familiar materials into experiments. With a pendulum made from string and a small weight, a learner can predict the period, explore a model, collect physical readings, and revise an explanation using their own evidence.

## KANYA Lens

KANYA Lens is the flagship experiment. Its **AR Virtual Lab** puts a simulated pendulum over the live camera preview using a screen-space overlay. The learner can move the pivot and pull and release the bob by touch. On supported devices, MediaPipe tracks a live hand so the learner can hover, pinch to grab, drag, and open the pinch to release.

**Privacy Mode** replaces the visible camera preview with an opaque grid while the camera continues to feed on-device hand tracking. The app draws the apparatus and tracked hand landmarks over the grid. Use the in-app toggle or open `lens.html?privacy=1`. For a camera-free session, open `lens.html?mode=sim` to use **Virtual Bench**.

**Physical Track** supports manual timing and experimental colour-based bob tracking. Lens compares the observed and theoretical periods and stores each trial locally with its length, source and timing method.

![KANYA Lens Privacy Mode showing the rendered pendulum, hidden camera preview and measurement controls](docs/screenshots/lens-privacy.webp)

*Captured in the running prototype using Chrome's synthetic camera. The visible scene is rendered by the app.*

## TwinLab and SkillProof

TwinLab takes the learner through a prediction, a virtual model, a physical stopwatch experiment, comparison, reflection and revision. The journal distinguishes predictions, model calculations and self-reported measurements. It groups comparable repeats and reports their mean and sample spread. **SkillProof** links prototype competency indicators directly to journal entries such as the prediction, repeat measurement or revised explanation.

![TwinLab showing a pendulum comparison and evidence from repeated sample trials](docs/screenshots/twinlab.webp)

*Captured in the running prototype with sample measurements.*

## Accessibility and language

Core activities use short instructions, units shown beside inputs, and options for learners who have limited equipment or connectivity. Several flows offer English, Kannada and Hindi. The browser-based Basic Phone Mode uses a keypad and can read prompts where device voices are available. Pocket Lab, Daily STEM Lab, the career roadmap, curated tutor and fictional Didi Pods discussions provide additional learning paths. Didi Pods includes multilingual text examples and device-local recording of learner voice notes where supported.

## Technical architecture

| Component | Implementation |
| --- | --- |
| Web app | Vite and strict TypeScript. Hash routes for the main app and a separate `lens.html` entry. |
| Lens | Canvas rendering, on-device MediaPipe Tasks Vision and WebAssembly, colour matching and cycle detection, and a separate observation log. |
| TwinLab | A deterministic investigation state machine and pendulum model in `src/experiments/`. IndexedDB commits journal updates in revision-checked transactions across tabs and imports compatible legacy journals. |
| Offline | After an initial online visit to the production app, the service worker caches the main and Lens entries and their bundles. Virtual Bench and TwinLab run with the server offline. Hand-model files are outside the precache. |
| Speech | Typed and keypad paths work without speech. Browser speech capabilities vary. An optional local Vite/Python worker can use a separately installed Faster-Whisper model. |

[Architecture notes](ARCHITECTURE.md) · [Third-party notices](public/licenses/THIRD_PARTY_NOTICES.md)

## Scientific validation

The small-angle reference is **T = 2π√(L/g)** with **g = 9.81 m/s²**. The software computes observed period from elapsed time divided by complete oscillations or estimates it from tracked cycles. At fixed gravity, increasing length from 25 cm to 100 cm quadruples length and doubles the theoretical period from **1.003 s** to **2.006 s**.

Tests check unit conversion, known reference periods, synthetic waveform detection, simulator behavior and the scientific investigation stages. They also check that changing length or measurement source clears timing data so an old observation cannot be saved under the new condition. Physical-camera timing accuracy and classroom outcomes still need validation.

## Run locally

Use Node.js **24 or newer** and npm. After cloning the repository, install dependencies and start the development server.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Camera access requires permission and localhost or HTTPS. To test the offline experience, build and preview the production app. Open Home online once so its service worker can install.

```sh
npm run build
npm run preview
```

## Verification

**6 December 2026** — 31 automated tests, 6 Chrome browser tests, TypeScript and the production web build passed. Browser checks covered Lens measurement provenance, the discovery explanation, the privacy cover with a running synthetic camera and MediaPipe, concurrent TwinLab journals, and offline Lens and multilingual Didi Pods text. Earlier prototype testing exercised hover, pinch, drag and release with a real hand. The current automated gesture suite exercises the gesture state transitions with controlled inputs.

```sh
npm test
npm run test:browser
```

The browser suite starts a local preview of a temporary build and requires Chrome. Set `CHROME_BIN` for a non-default Chrome or Chromium path.

## Development milestones

| Milestone | Work completed |
| --- | --- |
| Competition prototype | Multilingual learning flows, browser-simulated phone, Pocket Lab and career guidance |
| TwinLab and SkillProof | Scientific engine, physical–virtual investigation and evidence-linked journal |
| KANYA Lens | Pendulum Vision, touch interaction and experimental live-hand gestures |
| Reliability and publication | Privacy Mode, measurement provenance, atomic journal writes, offline Lens and a source-only repository |

Earlier commit IDs changed in this publication history when media without verified redistribution permission and a local recovery record were removed. Original authorship, dates, commit messages and merge structure were retained. The original repository remains private.

## Prototype limits and roadmap

- Validate camera, hand tracking, audio and cold offline launch on physical Android devices. Compare camera-derived periods against stopwatch readings in different conditions.
- Review translations and shared-device privacy, and validate the SkillProof rubric with teachers. SkillProof currently links local evidence. It does not issue credentials.
- Connect the simulated Call-to-Lab keypad to TwinLab's investigation workflow. Real telephone service and supervised mentorship are future work.
- This initial publication contains web source and documentation. The archived APK and web ZIP predate the current Privacy Mode and scientific fixes.

[Development roadmap](DEVELOPMENT_ROADMAP.md) · [Prototype release notes](RELEASE_NOTES.md)

## Authorship and acknowledgments

**Bryan Vijay** is the original creator and primary developer. He led conceptualization, research, product direction and scientific design, and carried out AI-assisted engineering, integration and prototype testing. **OpenAI Codex** assisted development.

A competition teammate contributed separately to the oral presentation at the IEEE Women in Engineering competition. Upstream components retain their own licenses and notices. KANYA_LAB has no project-wide open-source license.

[Third-party licenses and notices](public/licenses/THIRD_PARTY_NOTICES.md)
