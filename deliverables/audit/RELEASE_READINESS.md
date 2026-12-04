# Submission and downloadable-app readiness audit

**Latest video (v7):** the owner liked v6. The [v7 cut](../demo-v7/README.md) makes only the requested unique-Tomas-reply and animated-reunion changes, retaining 2:59.5. Exact-export technical checks passed; final owner review and public release/store requirements remain separate.

**Final video (04 Dec 2026).** The [v7 cut](../demo-v7/README.md) and its [technical review](../demo-v7/technical-checks.json) are included here. The earlier demo findings below describe prior edits. Final owner watch/listen approval and the public YouTube upload are tracked in the submission checklist.

Audited 2026-12-04 against the repository, existing release evidence and current official submission/store documentation. **Verdict: neither the current demo package nor a store-downloadable app is ready for release approval.** The game has substantial browser verification; that does not establish the missing hosting, installer, native-runtime or store requirements.

The dated earlier-version audits remain in the original development checkout.

## Hackathon submission blockers

| ID | Priority | Current evidence / missing result | Completion condition |
|---|---|---|---|
| S01 | Critical | The demo is technically playable but editorially inconsistent. Its action/narration pairings and sequence fail review. | Resolve the video findings; review the exact final picture, captions and audio continuously; save new hashes. |
| S02 | Critical | No public app URL is recorded or verified. Existing release evidence is loopback Chrome; Docker/Coolify and public-network duels are untested. | Host a frozen candidate over HTTPS; test a fresh visitor, Story, Practice, media and two genuinely separate clients on the public duel service. Record the URL and keep judge access available through January 29, 2027. |
| S03 | Critical | The supplied GitHub repository is private. Public GitHub access is required for the submission. | Publish all required source/assets/instructions with the root licence and tracked, nonignored root Kiro folder. Check the actual public repository and a fresh-clone run. |
| S04 | Critical | No public YouTube demo URL exists in the submission materials. | Upload the approved sub-three-minute demo as Public and check the actual playback URL. |
| S05 | High | Solo student status is owner-declared; LinkedIn, institution, year, degree and private student email are missing. | Complete the private Devpost fields and any requested enrollment evidence; make only accurate eligibility declarations. |
| S06 | High | Social and blog files are drafts, with no qualifying published URLs. | Publish reviewed versions during the eligible period; social starts with the required hashtag and explains the Kiro experience, blog identifies Kiroween 2026. Add their actual public URLs. |
| S07 | Critical | The project's own third-party notice explicitly leaves generated-media commercial/redistribution terms unconfirmed. Credits and provenance exist, but they are not confirmation of permission. | Resolve and record applicable rights for media, music, voices and public redistribution before publishing/submitting; preserve font/literary/dependency notices. This is a missing owner confirmation, not a finding that a particular asset infringes. |
| S08 | High | Devpost fields, links, selected categories and final Submit have no completion evidence. Several drafts contain URL placeholders. | Fill actual URLs, select Costume Contest and the intended bonuses, exclude Crew, review the public/private fields and submit before the deadline. |

The official rules require a working-app URL, public GitHub repository, public YouTube demonstration, Kiro evidence and category selection. The video should stay below three minutes and show the intended device. These requirements were rechecked against the [official rules](https://kiroween.devpost.com/rules). An app-store listing is a separate distribution goal, rather than a condition stated in these hackathon submission requirements.

## Downloadable app / store blockers

The requested target stores/devices are still awaiting the owner's answer. Desktop is the best fit to the currently implemented physical-keyboard game. Mobile readiness cannot be inferred from phone-width layout checks. No packaging framework or storefront is selected by this audit.

| ID | Priority | Confirmed gap | Work required |
|---|---|---|---|
| A01 | Critical | No agreed target OS/store or distribution scope. | Confirm macOS/Windows, iOS/Android or both, supported OS/architectures, and whether the immediate deliverable is a downloadable beta or a store submission. |
| A02 | Critical | No native project, packaging configuration, installable executable/bundle or store upload artifact was found. The app is React/Vite plus a Node server. | Add a suitable packaging layer through the Kiro implementation workflow, with an explicit bundled-assets/runtime strategy. Produce actual target artifacts and hashes. A source ZIP is not an installer. |
| A03 | High | Current first launch requires a developer workflow: install Node/dependencies, build and run a server. | Provide installation and launch without Node/npm/terminal setup. Handle asset paths, clean shutdown, duplicate launches, local-port conflicts and missing/corrupt media. |
| A04 | Critical | Duel transport derives `ws(s)://<current host>/ws`. A bare file-based wrapper has no web host for this URL. A different-origin wrapper also changes the server's allowed-origin assumptions. | Decide hosted WSS versus a deliberately bundled local server. Configure explicit, validated endpoints/origins; preserve server authority. Verify both installed clients together. Do not assume file:// packaging preserves multiplayer. |
| A05 | High | Rooms live in one server process and end on restart; no public-host operational test is recorded. Installing two isolated local servers would not put friends in the same room service. | Make the user-facing online/offline boundary explicit; keep shared duels reachable, configure TLS/origins and test interruption/restart/error behavior. |
| A06 | High | No install/offline/update contract. No PWA web manifest/service worker was found, either. | Choose native-bundled offline Story/Practice assets or a proper installed-web route. Define save persistence, update/migration, uninstall/reinstall and unavailable-network behavior. A service worker is relevant if choosing PWA, not a requirement imposed on every native package. |
| A07 | Critical for mobile | The typing mapper uses keyboard `keydown`; beforeinput/paste/composition are blocked. The README explicitly requires a physical keyboard. | For mobile, design a complete supported typing/input experience and test it on real devices, including software keyboards/composition and lifecycle changes. For desktop, retain and clearly state the keyboard requirement. A touch layout alone does not solve this. |
| A08 | High | No store identity, app icon set, bundle/package identifiers, build-number pipeline, signing configuration or upload artifact is present in this project. Developer-account access is not established by this audit. | Establish the selected store identities/accounts, packaging/signing settings, permissions and applicable sandbox requirements; generate the actual signed submission build. No signing credentials were inspected or changed. |
| A09 | High | No published product privacy policy or support destination is supplied. Existing privacy QA does not cover a new wrapper, updater or production host. | Prepare accurate policy/support pages and store privacy declarations for the actual build: local saves/settings, duel traffic, host logs, and any added SDKs. Verify rather than automatically declaring “no data collected.” |
| A10 | High | No completed store age/content rating, target-audience declaration, territory/monetization decision or resolved generated-media redistribution terms. | Complete the selected store questionnaires using the actual horror, combat, dialogue and online features. Confirm the media/dependency/font rights and include shipped notices. Do not invent an age rating. |
| A11 | High | Current marketing files are hackathon materials, not validated storefront assets. The 2:55 video is too long for an Apple App Preview; editorial graphics and technical slides are not the native-app capture itself. | Produce target-size screenshots of the installed app, appropriate icon/artwork, accurate feature/keyboard/offline descriptions and a separate optional store preview where wanted. Keep development-evidence content in the hackathon video. |
| A12 | Critical | Verification covers headless Chrome on the web candidate, not an installed application on its supported operating systems. | Test clean install → launch → Story/training/practice → all media → save/relaunch → update/uninstall; keyboard/focus, audio permissions, display scaling, suspend/resume and online duels on the real packaged runtime. Sign and hash the exact candidate that passed. |

## Store-source checks

- Apple previews are optional and run **15–30 seconds**; target-specific media specifications also apply. The current 175-second, 192 kbps AAC hackathon master is not an upload-ready Apple preview. [Apple preview specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/app-preview-specifications/).
- Apple requires metadata/previews to represent the actual product; previews use app screen captures with explanatory narration/overlays permitted. A wrapper still needs an app-like product experience; packaging alone does not establish approval. [App Review Guidelines, 2.3 and 4.2](https://developer.apple.com/app-store/review/guidelines/).
- Microsoft supports several submission routes, including MSIX, MSI/EXE and PWA; the package choice determines the submission path. [Microsoft publishing overview](https://learn.microsoft.com/en-us/windows/apps/publish/). If PWA is selected, the existing site needs the corresponding manifest/icons and HTTPS preparation. [Microsoft PWA guide](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/pwa/turn-your-website-pwa).
- Google Play preparation includes a developer account/app bundle and content/privacy declarations; its privacy-policy requirement applies even without sensitive-data access. [Google Play review preparation](https://support.google.com/googleplay/android-developer/answer/9859455?hl=en-EN).

These are current-source checkpoints, not a promise of store acceptance or a substitute for selecting and testing the actual distribution route.

## Repair order

1. Correct the submission status now: v2 is an editorial draft that needs revision. Preserve its existing technical checks and failures.
2. Freeze the intended web candidate, capture event-complete evidence, and rebuild the edit around visible actions. Keep the existing theme; reduce competing graphics and repeated animations. The replacement edit's acceptance conditions are in the demo audit.
3. Complete the hackathon hosting, public repository/video URLs, rights confirmation, private student fields and bonus publications.
4. Once stores/devices are confirmed, give Kiro one bounded packaging task with the A01–A12 acceptance conditions appropriate to that target. No unrelated gameplay changes are needed just to package the app.
5. Validate the installed candidate and prepare separate store listing media, then perform the chosen store upload/review flow. Do not label an unsigned development build or web test run “app-store ready.”

## Evidence reviewed

[Production record](../demo-v7/production.json), [shot timeline](../demo-v7/timeline.json), [current game package](../../midnight-shelter-kiro/package.json), [input implementation](../../midnight-shelter-kiro/src/services/input.ts), [duel URL and transport](../../midnight-shelter-kiro/src/screens/DuelSlot.tsx), [server lifecycle](../../midnight-shelter-kiro/server/index.ts), [game support limits](../../midnight-shelter-kiro/README.md), [deployment handoff](../../DEPLOYMENT.md), [media terms boundary](../../THIRD_PARTY_NOTICES.md), [v7 browser verification](../../evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md), [submission checklist](../../SUBMISSION_CHECKLIST.md).
