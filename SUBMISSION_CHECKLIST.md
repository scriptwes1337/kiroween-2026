# Submission checklist

**The entry has been submitted.** [View the Devpost project](https://devpost.com/software/the-midnight-shelter). The [v7 feedback record](deliverables/demo-v7/FEEDBACK_RECORD.md) records the sound-timing, full-seal and sequence repairs. The [submission/store report](deliverables/audit/RELEASE_READINESS.md) still governs publication and downloadable-app blockers.

Last updated 2026-12-05. Official rules: https://kiroween.devpost.com/rules (criteria are mapped in [SUBMISSION.md](SUBMISSION.md)); checked directly on 2026-12-04 for the revised submission pack.

**Deadline:** December 4, 2026 14:00 PST = **December 5, 2026 06:00 Asia/Singapore** (PST is UTC-8). **Judging ends January 29, 2027**, and the app must stay free and testable through then. Confirmed against the official rules page on 2026-12-04.

## Owner's selected entries and demo direction

- Main category: **Costume Contest**.
- **Best Student Project — Costume Contest:** The owner entered as a solo student and supplied academic details in Devpost. Eligibility is determined by the organizers.
- **Best Demo:** automatic consideration. The [v7 2:59.5 demo](deliverables/demo-v7/README.md) uses an 18-second filmed origin sequence and title, animated character dialogue/portraits, combat and penalties, all four wins, victory excerpts, private duels and Kiro proof. MiniMax narration/score and real automated capture are credited. [Public demo](https://youtu.be/iVM5B0O4i-g).
- **Social Blitz and Bonus Blog:** Both published URLs are in Devpost. [Social Blitz post](https://lnkd.in/p/g6H7YgDB) · [Bonus Blog article](https://www.linkedin.com/pulse/every-word-spell-building-midnight-shelter-kiro-wellesley-neoh--iauuc).

## Prepared materials

- [x] [V7 review exports](deliverables/demo-v7/README.md) exist: 2:59.5, 1080p30, restored full seal dialogue, controlled audio, final-build capture, two-client duel and captions.
- [ ] **Demo owner approval:** uninterrupted watch/listen review of the [v7 revised candidate](deliverables/demo-v7/README.md); the [repair record](deliverables/demo-v7/FEEDBACK_RECORD.md) keeps editorial choices and external gates explicit.
- [x] [Submission pack](deliverables/submission/README.md): YouTube copy, student fields, Social Blitz drafts, blog draft and judge guide.

- [x] The [README](README.md) points to the Midnight Shelter game and final demo.
- [x] Midnight Shelter specs, steering and hook included ([.kiro/README.md](.kiro/README.md)).
- [x] Devpost text: [SUBMISSION.md](SUBMISSION.md). Kiro write-up: [KIRO_USAGE.md](KIRO_USAGE.md). Demo script: [DEMO_SCRIPT.md](DEMO_SCRIPT.md).
- [x] Licence files: [LICENSE](LICENSE) (MIT, software), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- [x] Deployment handoff: [DEPLOYMENT.md](DEPLOYMENT.md).
- [x] Root launcher (`npm run install:game`, `build`, `start`, `test`, `typecheck`, `qa`) and its tests.
- [x] Stop hook written and its runner tested with fixtures ([docs](docs/MIDNIGHT_SHELTER_HOOK.md)).
- [x] Previous QA results copied to [evidence/midnight-shelter-rebuild/submission/preparation-before/](evidence/midnight-shelter-rebuild/submission/preparation-before/).

## Saved v7 candidate-2 verification

- [x] [v7 candidate-2 report](evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md): 585/585 Node tests, build including TypeScript check, provenance, 301 media files across 13 manifests, 33/33 Chrome entries and 1,369 passing checks **combined from aggregate run 2 plus the corrected Practice rerun**. This was not one uninterrupted aggregate; production bytes stayed unchanged for those reruns. Candidate: `index-B2dZBKql.js`. Prior failures remain recorded. No new release checks were run just to prepare the video/documents.

## Historical: final v5 verification (main owner's session)

- [x] On one production bundle (`index-BmiIFo_r.js`, SHA-256 `c2aa7871…4b76c3`): typecheck, 520 of 520 Node tests, build, 236 of 236 media files in `public/` and `dist/`, provenance, **24 of 24 Chrome suites, 1179 checks, 0 failures**. Record: [RELEASE-VERIFICATION.md](evidence/midnight-shelter-rebuild/submission/RELEASE-VERIFICATION.md). The earlier 23 of 24 run is kept as history.
- [x] `HOOK_PAUSED` removed; the live hook is active.
- [x] App README, steering and specs match the release (reviewed 2026-12-04): the app README links [v5/FINAL-VERIFICATION.md](evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md) and states 236 media files. The rebuild steering describes v5 as built with no seal accuracy gate. V5-T00 to V5-T09 are checked, CREDITS and in-game credits are consistent, and the v3 and v4 addenda carry dated final-status notes above their historical task lists.
- [x] `midnight-shelter-kiro/CREDITS.md` line 62 fixed by the main owner (rechecked 2026-12-04): one clean sentence ending "Publishing or submitting is the owner's decision." with no stale licence clause; `content/credits.json` has none either.

## Completed: independent hook observation

- [x] **Hook probe:** Codex observed the Stop hook firing in three fresh tool-free Kiro CLI 3.8.1 sessions on an isolated source copy: pass (53 of 53 focused tests) and failure (54 tests, 53 passed, 1 intentional failure), agent turns completing normally. Evidence: [hook-verification.md](evidence/midnight-shelter-rebuild/submission/hook-verification.md). Then, after the pause marker was removed, a fresh tool-free session in the live workspace also produced an automatic `Stop` line (typecheck passed, 53 of 53 tests; 0 tool calls). The isolated negative fixtures stay separate. Evidence: [live-hook-observation.json](evidence/midnight-shelter-rebuild/submission/live-hook-observation.json).
- [x] Root isolated tests: `npm run test:launcher` 18 of 18 ([record](evidence/midnight-shelter-rebuild/submission/local-preparation-verification.md)).

## Submission status

- [x] [Public game](https://kiroween2026.wneoh.com/) serves over HTTPS. Keep it available for free through January 29, 2027.
- [x] **Public GitHub repository.** [kiroween-2026](https://github.com/scriptwes1337/kiroween-2026) is accessible without signing in.
  - it is public and holds all source, assets and run instructions (the root [README](README.md) commands work from a fresh clone);
  - the repository includes a root [MIT license](LICENSE);
  - the root `.kiro/` folder is present and tracked, including `specs/`, `steering/` and `hooks/`. `.kiro` and its subfolders are not ignored by any `.gitignore` (checked 2026-12-04: no ignore rule matches them).
- [ ] **Demo video content review:** confirm the published video contains no third-party trademarks, music or other material you lack permission to show. The game's own media provenance is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); no clearance beyond that is claimed here.
- [x] **Public demo upload:** [YouTube demo](https://youtu.be/iVM5B0O4i-g) is Public in YouTube Studio. The source [captioned export](deliverables/demo-v7/midnight-shelter-demo-v7.mp4) is 179.533 seconds.
- [x] **Devpost entry:** [The Midnight Shelter](https://devpost.com/software/the-midnight-shelter) was submitted before the deadline.
- [x] **Bonus links and student details:** see the submitted links above and the private fields in Devpost. Requirements:
  - **Students:** solo student; complete [private field prompts](deliverables/submission/student-entry.md) with LinkedIn, student email, year, degree and school in Devpost.
  - **Startup:** founder, LinkedIn and website.
  - **Ghost:** registered in 2025, new for 2026 (as supplied; details are the owner's).
  - **Social:** a post that starts with `#KiroweenHackathon26` and describes the Kiro experience, with its URL given in the submission.
  - **Blog:** a public third-party post written during the contest period, explicitly mentioning Kiroween2026, with its URL.
  - **Best Demo:** automatic, no separate entry.
- [ ] **Generated-media terms:** the redistribution terms of the MiniMax and image-tool output have not been reviewed, and no conclusion is recorded. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- [ ] **Human playtest** (optional but unclaimed): none done. If done, record it before claiming it.

## Packaging notes

- Attach the supplied [gallery captures](deliverables/submission/gallery/README.md) and the [demo poster](deliverables/demo-v7/poster.png) if desired. Their capture sources and limits are documented.

- Root and game `.gitignore` already exclude `node_modules/` (root) and `node_modules/`, `dist/` (game). Do not commit `midnight-shelter-kiro/dist/`, `node_modules/`, `qa/results/previous/` or `qa/results/tmp/`.
- The repository carries generated media, evidence and demo exports. The two final MP4 masters are stored through Git LFS.
- Check no credentials or account paths were copied into documents before publishing (none were added by this preparation).
