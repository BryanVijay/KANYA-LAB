# Android build readiness

This is the original packaging assessment. It predates KANYA Lens and the retirement of bundled mentor audio from the publication build. The source publication contains no APK or native workspace.

The web build is ready for a packaging trial. It already emits a static `dist/` folder with `index.html`, JavaScript, styles and local assets. The hash routes are suitable for an embedded WebView. The audit did not scaffold an Android project or build an APK. Capacitor's existing-project workflow copies the production web directory into the native project. [Installing Capacitor](https://capacitorjs.com/docs/getting-started) · [Capacitor Android](https://capacitorjs.com/docs/android)

## App identity and packaging contract

Use display name **KANYA_LAB**, application ID **com.kanyalab.app**, and **dist** as the web directory. Use the default Android local HTTPS origin. Leave live-reload URL and cleartext options unset for packaged builds. The application must open on first launch in airplane mode with the Mac powered off. Use the APK's bundled assets and leave the current service worker for the web deployment. In the native packaging phase, explicitly gate web-only worker registration on the runtime so a previously cached WebView shell cannot shadow a packaged update. [Capacitor configuration](https://capacitorjs.com/docs/config)

Proposed configuration for the packaging phase:

```ts
export default {
  appId: 'com.kanyalab.app',
  appName: 'KANYA_LAB',
  webDir: 'dist',
}
```

## Host readiness

| Tool or artifact | Observed on the audit Mac |
| --- | --- |
| Node and npm | Node 26.13.1 and npm 11.20.0. Both built the current web application. |
| Android Studio | 2026.2 installed, with bundled JBR 25.0.4.1. |
| Java on PATH | Corretto 11.0.31. Select a compatible JDK in Android Studio and for command-line Gradle. Java 11 cannot run Gradle 9. |
| Android SDK | `~/Library/Android/sdk` contains Android 17 platform API 37.0, Build Tools 36.0.0, Platform Tools 37.0.3 and Emulator 37.3.10. The SDK variables were unset. `adb` is available by full path. |
| Emulator | An API 37.0 ARM64 image and Medium Phone AVD were present by the end of the audit. ADB listed no connected device or booted emulator. |
| CLI and project | No standalone `gradle` or `sdkmanager` on PATH, no repository Gradle wrapper, and no Capacitor packages, configuration, `android/` project or signing setup. Use Android Studio SDK Manager if the CLI tools remain unavailable. Check SDK/build-tool versions once the native template exists. |

The current Capacitor support policy lists v9 as active with API 26 minimum. The v9 toolchain documentation lists Node 24+, Android Studio 2026.1.4+, compile/target API 37, Android Gradle Plugin 9.4.1 and Gradle wrapper 9.8.2. The installed JBR 25 is within Gradle 9.8.2's documented Java range. Pin one compatible release for core, CLI and Android after confirming the intended device. Versioned v8 documentation lists API 24 minimum if coverage of Android 7 matters. The minimum Android OS alone does not establish that the application works with the installed WebView. [Capacitor support policy](https://capacitorjs.com/docs/main/reference/support-policy) · [Capacitor environment setup](https://capacitorjs.com/docs/getting-started/environment-setup) · [v9 Android toolchain](https://capacitorjs.com/docs/updating/9-0#android) · [v8 Android support](https://capacitorjs.com/docs/v8/android#android-support) · [Gradle Java compatibility](https://docs.gradle.org/current/userguide/compatibility.html#java_runtime)

## Feature compatibility

| Capability | APK decision or validation |
| --- | --- |
| Experiments, keypad and career rules | They run in the shared web bundle. Verify cold launch, hash navigation, system Back, state re-entry and rotation. In this baseline Vite resolves a Chromium 111 build target, while Capacitor lists a lower host WebView minimum. Verify an updated WebView that supports the actual build, DOM, CSS and storage features. |
| Local Whisper | Currently served by Vite middleware and a Python subprocess with a Mac-local cached model. A static APK contains neither service. Confirm that capability detection hides or falls back from this path and the core UI works with typed/keypad input. An optional native recognizer is a later adapter. |
| Microphone | Didi-Pods recording, tutor speech input and spoken IVR answers are optional. Device validation must cover `RECORD_AUDIO` in the native manifest and runtime permission, and the WebView host's handling of audio capture for the packaged origin. Request permission on a recording action. Confirm deny, revoke and return-to-app behavior. The text and keypad paths stay usable. |
| Speech recognition | Browser Web Speech API depends on WebView support and service availability. Android on-device recognition requires a supported service and API level; language pack coverage must be checked for Kannada, Hindi and English. The first APK can use deterministic keypad/text plus packaged instructions even on a device without a recognizer. |
| Speech playback | Packaged M4A mentor clips play offline in the desktop baseline. Verify them and native audio controls in Android. Browser synthesis relies on installed voices and showed inconsistent results in baseline Chrome. Bundled lab prompts and captions provide a reliable fallback. |
| Camera | The initial physics experiment has no camera requirement. Keep camera permissions out of this phase. Assess camera access and consent separately for future KANYA Lens. |
| Data persistence | Test origin-scoped IndexedDB blobs and run data after app kill, reboot, app update and low storage. Uninstall or app-data clearing removes on-device data. A stable app origin and explicit schema migrations matter. Native Preferences is an option for small settings if needed. Use a repository suited to trials and media, and review Android backup rules before using real learner data. |
| Credentials and data | Package only production assets from `dist/`. Keep `.env.local`, Python runtimes, models and signing keys out of the APK. A future paid AI integration would use a server-side service and a restricted app credential, with no provider key in JavaScript or Android resources. |

[Capacitor Android permissions](https://capacitorjs.com/docs/android/configuration#setting-permissions) · [Android audio permissions](https://developer.android.com/media/platform/mediarecorder#requesting_permission_to_record_audio) · [Android WebView permission callback](https://developer.android.com/reference/android/webkit/WebChromeClient#onPermissionRequest(android.webkit.PermissionRequest)) · [Android SpeechRecognizer](https://developer.android.com/reference/android/speech/SpeechRecognizer) · [Android TextToSpeech](https://developer.android.com/reference/android/speech/tts/TextToSpeech#isLanguageAvailable(java.util.Locale)) · [Capacitor Preferences and local storage](https://capacitorjs.com/docs/apis/preferences)

## Planned local build and acceptance

1. Confirm the physical target's exact model, OS/API level, RAM, free storage and WebView version. Record which voice packs and codecs are available. Prefer a low-end device and a second API 37 test configuration.
2. On a dedicated branch, select and pin a stable compatible Capacitor release. Add core, CLI and Android packages, set the app identity, and create the native project. Choose the SDK and IDE Gradle JDK against the generated template.
3. Run the web build, use `npx cap sync android`, and build a local debug APK with Android Studio or `./gradlew assembleDebug` from `android/`. Verify the APK contains the matching web assets. The ordinary default debug output is `android/app/build/outputs/apk/debug/app-debug.apk`.
4. On the chosen target, test cold airplane-mode launch, the complete pendulum flow with no permission prompts, journal persistence after force-stop and update, localized content, audio with permission denied and granted, and existing routes. Test 320 and 360 CSS px, font scaling, system Back and edge-to-edge insets. Record cold-start time, storage use and responsiveness on that actual device.
5. Review signing, update path and mobile data handling only after the debug acceptance checks. Release packaging and distribution are separate work.

The intended physical handset model and OS/WebView versions were not supplied. The current audit used desktop Chromium, responsive emulation and a static web server, so native compatibility remains to be measured.
