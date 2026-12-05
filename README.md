# KANYA_LAB 2.0

**Turning everyday life into a STEM laboratory.**

KANYA_LAB is a prototype developed for an IEEE Women in Engineering competition. It is designed for girls in rural and underserved Indian communities who may share a device, have intermittent internet access, or have limited access to school laboratories. A learner can make a prediction on screen and test it with a string, a small weight, and a ruler.

## Authorship and acknowledgments

- **Project creation and technical development.** Bryan Vijay is the original creator and primary developer of KANYA_LAB. He conceived the project, led the research and product design, and carried out the AI-assisted engineering, integration, and prototype testing.
- **Competition presentation.** A competition teammate contributed to the oral presentation at the IEEE Women in Engineering competition.
- **Tools and technology.** OpenAI Codex assisted development. The prototype uses third-party technologies including TypeScript, Vite, MediaPipe, Capacitor, and optional Faster-Whisper. [Third-party notices](public/licenses/THIRD_PARTY_NOTICES.md)

## Explore the prototype

| Experience | What you can try | Status |
| --- | --- | --- |
| **TwinLab** | Predict the duration of one full oscillation, change the pendulum length in the simulation, and time a physical pendulum. Enter readings by hand, compare repeat trials with the small-angle model, and record a reflection. | Implemented. The interface distinguishes the learner's prediction, model results, and manually reported measurements. |
| **SkillProof** | Open the journal entries that support competencies such as recording a prediction, repeating trials, comparing results, and revising an explanation. | Implemented as local evidence links for the pendulum activity. Educational validation and portable credentials are proposed. |
| **KANYA Lens** | Place a simulated pendulum over a live camera view and pull and release it. Try touch controls or JARVIS-inspired hover, pinch, drag, and release gestures. Virtual Bench provides a camera-free mode. | Experimental. The augmented view is a screen-space overlay. Gesture inference runs on device through MediaPipe. Compatibility on physical Android handsets is unverified. |
| **Physical Track** | Calibrate a pivot and bob on the camera view. Time swings manually or sample the bob's color to track oscillations. Compare the result with theory and save the observation locally. | Experimental. The automated suite uses synthetic motion to check cycle detection. Accuracy on physical setups is unverified, and Lens observations are saved separately from TwinLab journals. |
| **Pocket Lab and Daily STEM Lab** | Control a virtual electrical circuit or work through challenges about water filtration, household solar energy, and grain storage. | Implemented. The core simulations and lessons are available offline after the web app's initial cache is prepared. |
| **Career roadmap and voice tutor** | Explore a pathway based on a sample or locally saved learner profile. Ask questions using text or supported speech input. | Rule-based guidance and curated tutor replies. Several learning flows offer English, Kannada, and Hindi. Speech input and playback depend on the device and available services. |
| **Didi Pods** | Read a fictional group discussion, listen to prerecorded mentor replies, and save text or short voice questions on the device. | Simulated mentorship. Screened mentors, school supervision, and delayed voice delivery are proposed. |
| **Call-to-Lab** | Use the browser's simulated basic phone to navigate spoken prompts and keypad menus for lessons, quizzes, and career guidance. | Simulated calls. The pendulum-by-phone investigation and a real telephone service are proposed. |
| **Android** | Install the debug APK to try the bundled web experiences in a Capacitor WebView. | Packaged. The APK includes the web assets and uses no development-server URL. Camera, gestures, and speech still need physical-device checks. |

## Run locally

Use Node.js **24 or newer** and npm. The release checks used Node 26 and npm 11. Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Start with **TwinLab** on the home page, or open **KANYA Lens** to try the camera lab. Camera access requires permission and a secure context such as localhost or HTTPS.

Build and preview the production app to try the service worker.

```sh
npm run build
npm run preview
```

You can also extract the prepared web ZIP and serve its contents over localhost or HTTPS. To try the debug APK, install Android Platform Tools, connect an Android 8.0 or newer device with USB debugging enabled, and run the command from the APK's directory.

```sh
adb install -r KANYA_LAB-2.0-FINAL.apk
```

Android 8.0 is the APK's minimum OS level. Experience compatibility also depends on the device's WebView. The native project used to package the debug APK is separate from the tracked web source.

## Technology and architecture

- **Application.** Vite, strict TypeScript, HTML, and CSS. The main app uses hash routes. KANYA Lens has its own entry point at `lens.html`.
- **Experiments.** TwinLab's typed investigation state and deterministic pendulum calculations live in `src/experiments/`. Its reference model uses `T = 2π√(L/g)` for small angles. Lens renders to Canvas, detects colored bob motion locally, and uses a separate local observation log.
- **Computer vision.** Bundled MediaPipe Tasks Vision, a float16 Hand Landmarker model, and WebAssembly process hand landmarks on device. The app overlays the virtual pendulum and handles gestures locally. Google's package documentation describes possible usage metrics. [MediaPipe package privacy notice](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.2.3)
- **Storage and offline.** A production service worker caches the main web app, and browser storage keeps progress on the same device. Didi Pods uses IndexedDB for saved voice notes. Android packages the web assets inside the APK.
- **Speech.** Text and keypad controls are available. Supported browsers can use device speech synthesis or browser speech recognition. The local Vite setup can use an optional Python/Faster-Whisper worker and a cached model. The static web and Android packages omit that worker.

## Verification

```sh
npm test
npx --no-install tsc --noEmit
npm run build
```

**30 automated tests passed**, covering pendulum physics, trial validation and grouping, investigation stages, camera fallbacks, gesture transitions, observation storage, and synthetic cycle detection. TypeScript and the production build passed. These checks establish software behavior in the tested cases. The prototype has no classroom outcome data or physical-device compatibility matrix.

## Known limitations and roadmap

- **Camera and offline coverage.** Lighting, background colors, camera angle, and permissions affect physical tracking. Use Virtual Bench if camera access fails. The web service worker precaches the main app. Offline KANYA Lens and MediaPipe availability on the web is outside that guarantee.
- **Data and language.** Journals and voice notes stay in device-local storage. Shared devices need learner-level controls before school use. Language coverage varies across screens, and browser speech recognition may require a connection.
- **Next steps.** Validate Lens and microphone behavior on physical Android devices, compare tracked periods against stopwatch trials under different lighting, review translations and accessibility, and refine the SkillProof rubric with teachers. Explore school-supervised Didi Pods and a shared phone number only after consent and safeguarding workflows are in place.

The recommended release status is **prototype pre-release** while physical Android AR and gesture compatibility are under evaluation. See the [release notes](RELEASE_NOTES.md) and [third-party notices](public/licenses/THIRD_PARTY_NOTICES.md).
