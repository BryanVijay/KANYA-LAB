# KANYA_LAB v2.0.0 — The Laboratory Without Walls

**Recommended status is prototype pre-release.** The integration checkpoint is `c876b86`, tagged locally as `kanya-lab-2.0-final`.

KANYA_LAB brings physical and virtual STEM investigations together in an offline-capable learning prototype designed for girls in rural and underserved Indian communities.

## What’s in this release

- **KANYA Lens** places an interactive pendulum over a live camera feed. Control it by touch or try the experimental JARVIS-inspired pinch, drag, and release interaction with on-device MediaPipe hand tracking.
- **Physical Track** offers a stopwatch and manual counter alongside experimental color-based tracking of a physical pendulum bob. **Virtual Bench** keeps the lab available when the camera cannot be used.
- **TwinLab and SkillProof** turn a prediction into a repeatable experiment with physical timing, an observed-versus-theoretical comparison, percentage deviation, a journal, and links from competencies to their evidence.
- **Pocket Lab, Daily STEM Lab, the career roadmap, the curated voice tutor, and Didi Pods** remain available. The Call-to-Lab basic-phone experience runs as a browser simulation. Mentor accounts and replies are fictional demo content.

## Release assets

| File | Contents |
| --- | --- |
| `KANYA_LAB-2.0-FINAL-web.zip` | Static web app. Extract it and serve the folder on localhost or HTTPS. Browser offline use of the main app requires initial caching. |
| `KANYA_LAB-2.0-FINAL.apk` | Debug-signed Android demo, application ID `com.kanyalab.app`, for Android 8.0 or later. The bundled app loads without a development server. |

## Verification and limitations

All **30 automated tests** passed, along with TypeScript checking and the production build. The test suite verifies the scientific calculations and simulated camera and gesture inputs. Physical Android camera access, gesture performance, tracking accuracy, and voice behavior await device testing. The browser phone demo creates no real telephone calls, and the APK excludes the optional desktop Whisper worker.

## Credits

**Bryan Vijay** created KANYA_LAB and is its primary developer. His work covered the original concept, research, product design, AI-assisted engineering, integration, and prototype testing. A competition teammate contributed to the oral presentation.

Development used OpenAI Codex for assistance. Third-party technologies include TypeScript, Vite, MediaPipe, Capacitor, and optional Faster-Whisper. See `public/licenses/THIRD_PARTY_NOTICES.md` in the source for bundled component notices.
