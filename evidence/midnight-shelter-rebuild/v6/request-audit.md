# Request → implementation → evidence ledger (documentation audit, V6 in progress)

Author: Kiro CLI (audit session `sess_8b69bc28-ea66-462c-a580-54b2a92c2047`), documentation audit only. No app, QA, spec, test, media or build file was edited. No test, browser, build, server or Git write ran. Only this file was written.

## Snapshot labels

| Item | Value |
|---|---|
| Inspected | 2026-12-03T17:15Z to about 17:25Z (2026-12-04 01:15 to 01:25 Asia/Singapore) |
| Code snapshot | Working tree of branch `kiro/ux-v2`, HEAD `0f3ffa3`, nothing staged, no Git remote. `midnight-shelter-kiro/` is untracked. Line anchors below are for this snapshot only and will drift while root edits. |
| Is V6 code present? | No. At inspection time no file under `src/`, `server/`, `content/`, `tests/`, `qa/*.mjs` or `public/` was newer than `dist/index.html`. `public/v6/` does not exist. No V6 addendum exists in the spec folder. So the code described here is the V5 frozen source. |
| Build snapshot | `dist/assets/index-BmiIFo_r.js`, SHA-256 `c2aa787118f71a04948deeec1fdae77219537e0e9452f28e26a033e1cd4b76c3` (hashed during this audit). It equals the V5 frozen bundle recorded in [V5 final verification](../v5/FINAL-VERIFICATION.md). |
| Evidence snapshot | V5 only: 520 Node tests and 24/24 Chrome suites with 1179 checks, on `index-BmiIFo_r.js`, finished 2026-12-03T16:57:17Z ([run summary](../v5/raw/v5-root-17-run-all.json), [release record](../submission/RELEASE-VERIFICATION.md)). **HISTORICAL. It is not a full acceptance of the current requests.** Nothing in this audit re-ran it. |
| V6 evidence present | [story-media-plan.json](story-media-plan.json) (its own `status` field says "PLAN ONLY. No generation was run"), [raw/live-story.jsonl](raw/live-story.jsonl) (a root probe note, 2 lines) and an empty `shots/` folder. None of it proves a feature. |

Priority note: with the corrections in Supplement 1, the P0 list is H48, H49 and the live cast-panel copy in H46; the P1 list adds the Duel HUD pace gap.

Reading rule for the ledger: "implemented" means a reachable code path plus relevant V5 evidence. Unless a row says otherwise, "implemented" rows are verified only on the V5 build, and a current re-run is pending. A checked task box, a file on disk, a manifest line or an old test count is not treated as fulfilment.


## Supplement 1 (2026-12-03T17:26Z): corrections after root's live evidence

The snapshot below (2026-12-03T17:15Z) stays as the historical first pass. This supplement changes only what the new evidence or your direction corrected. Source is still moving: `battle.ts` already has about 16 more lines before `effectivePace` than at 17:15Z (it was line 818, now 834), so **line anchors into `battle:` may be off by that much**. New evidence read: [final-seal-audit](final-seal-audit.md) with [live story run](raw/live-story.jsonl), [live duel run](raw/live-duel.jsonl), [served bundle hashes](raw/served-bundle.txt) and [focused engine tests](raw/focused-engine-tests.txt) (30 of 30 pass, run by the gate worker, not by this audit).

- **H46 (corrected):** live on 4182 (bundle `index-BmiIFo_r.js`, fetched 2026-12-03T17:13:42Z) a Story seal at 85.1% accuracy and a Duel seal at 69.1% each won on first arrival, so the engine is ungated. [cast:42] ("It must arrive and your accuracy must pass.") is reachable and served ([screenshot](shots/story-final-open.png)). [bview:65] ("enough accuracy") ships in the bundle but is currently unreached: it renders only at stage `done` or `seal-flight`, which Story never enters under the hand-after-seal flow. My first-pass claim that both strings were reachable in every mode was wrong and is withdrawn. The legacy server on port 4181 still enforces 90/94/97 and a 94% duel gate. That is a separate app and not an excuse for the 4182 copy.
- **New P1, H28/H40:** the Duel HUD shows "Pace 0 WPM" for both players, because the duel battle is rebuilt from snapshots that omit the key log that `effectivePace` counts ([hud:32], [final-seal-audit §defects 5](final-seal-audit.md#defects-to-fix-root-or-ui-owner-not-edited-here)). The HUD calling the function does not show that the number works. Recommended fix: have the server send derived per-player metrics (recent WPM, accuracy) in the snapshot. Do not send raw typed-key logs; that would disclose the opponent's typing. No fix is recorded yet, so this stays not done.
- **H05/H06 provenance (corrected):** the direct request is that *player* typos damage the player and help the enemy (H05). The direct bot-related request is H06: a one-second panic face when the user *or the bot* makes a mistake. I do not claim a direct request for bot self-damage or opponent assist.
- **H09 (corrected):** you asked for a blurred background and arrows. No later user message supersedes that. The blur drop is an agent spec decision ([req:43]), not a user-approved change, so it is not listed as superseded below.
- **Approvals (corrected):** your earlier "push all changes" is an authorization for a private push. H54 is blocked by a missing remote destination, not by a new approval. Public code or video release, submission, testers and demo recording stay approval-bound. Private Coolify readiness is not public-approval-bound: it is not built, not deployed, and lacks a destination, access and actual verification.
- **H31, H30 and other semantic asset claims:** downgraded where only a file or a playing clip supports them (see rows).

## Answer: did I complete all the tasks?

**No.** The V5 record says every accuracy string was removed and the work was complete. Reading the source shows otherwise.

Prioritized gaps (observed in code unless marked):

**P0**
1. **H48 spell-casting feedback (your latest request) is mostly absent.** Choosing a spell emits an engine event ([battle:713]) but the audio director has no case for it ([dir:41-42] handles launch only), so there is no choose sound. The wizard has four poses (`idle`, `cast`, `hit`, `panic`, [painted:66]) and the painted images are normal and stress only. The "cast" pose is a 0.45 s CSS shake after launch ([fxev:63-69], [pwizcss:8]); [painted:67] says "no new art". No enemy has a choosing or release image ([stage:84] swaps only a stress image). Root is generating the 16 poses and the wiring. None of it exists yet.
2. **H49 cutscene characters are not in the cutscenes.** The ten story clips are the original files listed in `content/videos.json`, with no per-preset variant, and [cine:59] picks a clip by scene only. The player appears only as a live portrait in the dialogue dock ([cine:37]). The 40 character-integrated clips are a plan. No file, manifest or route exists. The eight V5 preset films cover only the seal-break and ultimate moments, not story cutscenes.
3. **H46 the accuracy requirement is not fully removed from the UI.** The engine is ungated (live: Story 85.1% and Duel 69.1% seals won first time; see [final-seal-audit](final-seal-audit.md)). The cast panel still says "It must arrive and your accuracy must pass." ([cast:42]), served now on port 4182. A second stale line, "enough accuracy" ([bview:65]), ships in the bundle but is currently unreached. No QA check covers either string. Root plans a copy fix and a rendered-text regression test; until a run proves it, H46 stays partial.

**P1**
4. **H43 phone ending overlay is still partial.** At 390 px the scene title and note sit over the top of the dawn reunion painting ([cinecss:6], [cinecss:8]). The phone media query ([cinecss:19-28]) has no rule for them. The V5 fix was reverted by the owner freeze ([cancelled run note](../v5/raw/v5-root-22-qa-full-final2.CANCELED.md)). This is a real gap, not a pending check.
5. **H46 documentation drift.** The baseline requirements, design and legacy steering still state gate numbers ([req:33], [req:49], [design:105], [steerlegacy:20], [steerlegacy:23]). Most baseline files carry a banner, the legacy steering does not. `content/chapters.json` line [chapters:135] keeps the old "97% accuracy" text as unused data.
6. **H06 bot mistakes.** You asked for a one-second panic face on a user or bot mistake. The bot never mistypes, so the boss panics only when hit. This is a real gap against H06. H05 (player typo costs) is implemented.
7. **H09 tutorial.** Highlight frames and Enter-to-continue exist. The blurred background and arrows you asked for are not implemented. The blur drop was an agent decision ([req:43]), not a user-approved change; I found no arrow graphic.
8. **H47 LAN and Coolify.** Files are prepared and local server checks passed. No container was ever built, no second machine was used and nothing was deployed. No Coolify destination or access is recorded.
9. **H28/H40 Duel HUD pace shows 0 WPM for both players** (snapshots omit the key log). Derived metrics are the fix; raw key logs should not be sent.

**P2**
10. A test still asserts a 94% result value after the gate was removed ([t_server:886]). Names and values are stale, not behaviour.
11. Human review is missing for art, voice and horror tone (no human listening or playtest is claimed anywhere).
12. Approval-bound items remain open: public repository, public judge URL, YouTube demo, submission, tester recruitment. A private push is already authorized but has no remote. Nothing was published or pushed.

## Coverage counts (derived from the ledger tables below)

| Level | Rows | implemented | partial | not done | needs approval |
|---|---|---|---|---|---|
| Inventory IDs (H01 to H54, roll-up status) | 54 | 34 | 18 | 1 | 1 |
| Child rows (suffix IDs) | 31 | 5 | 14 | 9 | 3 |

Counts recomputed after Supplement 1 (2026-12-03T17:26Z). Rows whose disposition names a user-superseded part: 4 (H03, H22, H24, H46). Rows with an agent-decided, not user-approved deviation (H09, H13) are flagged in their disposition text and are not counted as superseded. Roll-up rows and their children are counted at separate levels; do not add the two lines.

## How to read the table

- **Prov.**: DIRECT = visible user wording; RELAYED = a steer relayed by root, scope only, not verbatim; LATEST = your last three messages, verbatim.
- **Active/superseded**: "superseded" marks a deliberately replaced concept, so it is not an active bug.
- **Status**: implemented, partial, not done, needs approval. Roll-up rows (the `Hnn` row of a split request) are judged against the request as worded: partial if some part works, not done if no part satisfies it as stated.
- Code links are `file:line` for this snapshot. Test links point to the test or QA file line. Evidence links name the exact V5 suite result or the exact document.

Out of scope by your direction: Clippy, Myspace and Last Bus concepts. The legacy `midnight-shelter/`, `haunted-typewriter/` and Last Bus code is not part of this game. I did not audit it.

## Ledger A: build process and core game (H01 to H32)

| ID | Request | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H01 | Rebuild the whole app with authenticated Kiro CLI only; Codex makes no repository changes; keep existing media and credit real generators | DIRECT | active | partial | Game code, tests and QA live in `midnight-shelter-kiro/`. Credits name the generators ([credits.json](../../../midnight-shelter-kiro/content/credits.json)). Media is hashed in 7 manifests. | [KIRO_USAGE](../../../KIRO_USAGE.md) says logs are saved but "not every session is guaranteed to have one" ([ku:38]); [kiro-records](../submission/kiro-records/README.md); V5 media check 236/236 ([verify-media](../v5/raw/v5-root-14-verify-media.txt)) | Cannot prove from the repo alone that Codex wrote no repository lines. The claim rests on session logs with known holes. V6 must keep the same discipline. |
| H02 | Use as many parallel agents as possible and Kiro internal subagents; record what happened | DIRECT | active | partial | Several Kiro CLI sessions with file owners are described. One reviewer session records four read-only sub-agent audits ([activity:132](../activity.md)). | [KIRO_USAGE](../../../KIRO_USAGE.md), [activity.md](../activity.md) | No complete record of how many parallel sessions or subagents ran. Do not claim "as many as possible". |
| H03 | Story vs three increasingly difficult bots; longer text; no overall timer; fight bot WPM | DIRECT | active; "increasing accuracy" and any story countdown superseded (see H46) | implemented | Rival pace 32/40/48/120 ([balance:76-82]); Story config has no timer ([modes:18-21]). | V5 [story-wins.json](../v5/raw/results-final/story-wins.json) 22/0, [practice.json](../v5/raw/results-final/practice.json) 19/0 | Re-run pending on current source. |
| H04 | Words, phrases, paragraphs send attacks; longer text hits harder; typos must be corrected before moving on | DIRECT | active | implemented | Cards show stars and damage ([hand:9-27]); a wrong key costs Spirit and stays pending until Backspace ([battle:394-402]). | V5 [feedback.json](../v5/raw/results-final/feedback.json) 140/0, [battle-cards.json](../v5/raw/results-final/battle-cards.json) 16/0 | Re-run pending. |
| H05 | Every player typo damages the player and helps the enemy | DIRECT | active | implemented | Player typo: Spirit loss and 0.4 words of rival progress ([battle:402], [battle:166], [balance:10], [battle:556]). (The "bot mistakes" part of the earlier paraphrase is H06, not H05.) | [combat-v3-engine.md](../combat-v3-engine.md) lines 163 to 177 describe the bot as a pressure counter | None for H05. Anchors into `battle:` may have drifted (see Supplement 1). |
| H06 | Player and bot show a panic or stressed face for one second after mistakes (user or bot) | DIRECT | active | partial | `panicSeconds` is 1.0 ([balance:14]); a player typo sets it ([battle:164]); losing Spirit sets it for either side ([battle:153]). Boss stress image: [ptr:52]. The bot never mistypes, so the boss shows panic only when hit. | V5 feedback 140/0 | **P1 gap.** Needs a bot-mistake event (a real, decided mechanic) or your explicit acceptance that "hit" is enough. I do not claim a requested bot-damage mechanic. |
| H07 | Five visually engaging, meaningfully disruptive penalties | DIRECT | active | implemented | Five curses: ink, bones, swarm, mirror, storm ([types:7]); failed-curse cost scales 6/8/10/12 ([balance:76-82]); jinx rewrite is separate. | V5 [memory-curses.json](../v5/raw/results-final/memory-curses.json) 56/0 | Re-run pending. "Hard to escape" is a balance judgment, not human-tested. |
| H08 | Varied tasks beyond paragraph racing: complicated word pop-ups, memory challenges | DIRECT | active | implemented | Memory ward ([memory:8], [mempanel:29-30]), ordered-key and swarm curses ([curses:15-19]), word jinx. | V5 memory-curses 56/0 | Re-run pending. |
| H09 | First-use guided tutorial with boxes, arrows, blurred background, section-by-section text, visible Enter | DIRECT | active; blur and arrows were NOT superseded by you (agent spec decision [req:43] only) | partial | Training Hall: six steps, dashed gold frame on the target ([bvcss:15-21]), one sentence per lesson ([train:14-19]), Enter button. **No blur and no arrow graphic.** | V5 [tutorial.json](../v5/raw/results-final/tutorial.json) 38/0, [first-use.json](../v5/raw/results-final/first-use.json) 25/0 | Blur and arrows are not implemented. Implement them (without hiding the target) or get your explicit approval to drop them. |
| H10 | The travelling-spell explanation waits for explicit Enter | DIRECT | active | implemented | A lesson closes only after Enter, with a key-repeat guard ([train:48-56], [train:69]); lesson 1 done text covers the packet crossing. | V5 tutorial 38/0 (held-Enter cases) | Re-run pending. |
| H11 | Memory challenge announces memorising, locks typing, prominent word, keyboard peek | DIRECT | active | implemented | Announce and Enter to start ([mempanel:29-30]); Peek by Enter with real seconds ([mempanel:53]); typing locked while shown ([battle:622]). | V5 memory-curses 56/0 | Re-run pending. |
| H12 | Ghost names register as soon as fully spelled | DIRECT | active | implemented | "It clears on its last letter" ([curses:17]). | V5 memory-curses 56/0 | Re-run pending. |
| H13 | Ordered-key challenge restarts after a wrong key, shake and red gradient | DIRECT | active; ordinary-typo "restart" narrowed by an agent spec decision ([req:80]), not user-approved | implemented | A wrong key resets the index ([curses:71]); red flash and shake ≤ 400 ms per [req:80]. | V5 [feedback.json](../v5/raw/results-final/feedback.json) 140/0 | Re-run pending. Confirm with you that a typo need not restart the word. |
| H14 | Every important event gets a big title and concise instruction | DIRECT | active | partial | Curse titles and instructions ([curses:15-19]); urgent notices held 1.5 s ([stripEvent](../../../midnight-shelter-kiro/src/battle/stripEvent.ts)). No dedicated notice for choosing a spell to cast. | V5 feedback 140/0 | The casting notice is H48. |
| H15 | Packets travel along a bar both ways; effects only on arrival; opposing attacks counter | DIRECT | active | implemented | [lane:11-23]; damage on arrival ([battle:417-432]). | V5 [counters.json](../v5/raw/results-final/counters.json) 20/0, [v3-combat.json](../v5/raw/results-final/v3-combat.json) 37/0 | Re-run pending. |
| H16 | Spells include direct damage and word scrambling, clearly signalled | DIRECT | active | implemented | Opening attacks include damage, curse, jinx ([types:15]); jinx events are urgent ([stripEvent](../../../midnight-shelter-kiro/src/battle/stripEvent.ts)). | V5 memory-curses 56/0, feedback 140/0 | Re-run pending. |
| H17 | Spectacular cinematic ultimate, RPG cut-in | DIRECT | active | implemented | 3.0 s cut-in with film ([cutin:21-36]). | V5 [v4-cinematics.json](../v5/raw/results-final/v4-cinematics.json) 56/0 | No human approval of spectacle. |
| H18 | Larger fonts; default laptop viewport with no scroll | DIRECT | active | implemented | Layout measured at 1280×720 and 1366×768. | V5 [layout.json](../v5/raw/results-final/layout.json) 102/0 | The dawn scene on phones is H43. |
| H19 | Spell choices show difficulty and damage with text, colour, icons, later card graphics with stars | DIRECT | active | implemented | Cards with stars, rarity, facts ([hand:9-27]). | V5 battle-cards 16/0 | Re-run pending. |
| H20 | Cards drawn each round; choose before typing; mistakes hurt caster and speed enemy | DIRECT | active | implemented | Hand drawn per round ([battle:183]); stage `choose` precedes typing ([battle:707-713]). | V5 battle-cards 16/0, feedback 140/0 | Re-run pending. |
| H21 | Halloween classic passages; hard spells substantially harder | DIRECT | active | implemented | Literary text in `content/spells.json`; stars 1 to 5. | V5 [media.json](../v5/raw/results-final/media.json) (content snapshot checks), battle-cards 16/0 | I did not re-check text sources or licences. |
| H22 | Scarier characters incl. killer clown; Angel Engine discussed | DIRECT | active; Angel Engine reference superseded by original Soulslike direction (H34) | implemented | Grinwick the Quill Clown and three more bosses in `public/assets/`. | [art brief](../v5/art-production-brief.md) | No human scare review.  Limited verification: art presence and flow checks only; no human scare review. |
| H23 | Practice vs enemy and real multiplayer between players | DIRECT | active | implemented | [modes:23-25], Practice screen [prac:20], duel server ([sduels:371]). | V5 [practice.json](../v5/raw/results-final/practice.json) 19/0, [duel.json](../v5/raw/results-final/duel.json) 62/0 | Two browsers on one machine only (see H47). |
| H24 | Customizable human wizard: hair, height, appearance, bio, robe, staff, gear, voices; cat/dog superseded | DIRECT | active; cat/dog player superseded | implemented | Custom options ([wizscr:104-117]); bio ([wizscr:84]); four painted presets are fixed art ([wizscr:99]). | V5 [wizard.json](../v5/raw/results-final/wizard.json) 29/0 | Painted presets ignore hair/robe options by design. |
| H25 | Distinct tragic enemy histories, dialogue, taunts, voices, polished NPC cutscenes | DIRECT | active | implemented | Content in `content/story.json`, `content/characters.json`; release portraits ([npc:31-33]). | V5 [cinematic.json](../v5/raw/results-final/cinematic.json) 75/0 | No human quality review. Release-scene video content is H43.  Limited verification: file and flow checks only. |
| H26 | Story: skilled wizard clears Kiro Town of dark spirits | DIRECT | active | implemented | Four chapters ([chapters.json](../../../midnight-shelter-kiro/content/chapters.json)). | V5 story-wins 22/0 | Re-run pending. |
| H27 | Bottom dialogue bars, portraits, encounters, battle-start exchanges, cutscenes | DIRECT | active | implemented | Dialogue dock with speaker portraits ([cine:37]). | V5 cinematic 75/0 | Player portrait is a live render; see H49b. |
| H28 | Devil final boss at 120 WPM; assess real pacing honestly | DIRECT | active | partial | Configured 120 virtual five-character WPM ([balance:82]); the bot adds `rivalWpm/60` words of pressure per second ([combat-v3-engine.md](../combat-v3-engine.md), lines 163 to 177). The HUD calls `effectivePace` ([hud:32]). **In Duel the HUD shows 0 WPM for both players** because snapshots omit the key log ([final-seal-audit](final-seal-audit.md), defect 5). Story and Practice pace display is covered only by V5 tests. | V5 [v3-combat.json](../v5/raw/results-final/v3-combat.json) 37/0; [engine-combat-v3.test.ts](../../../midnight-shelter-kiro/tests/engine-combat-v3.test.ts) line 247 | **P1 gap in Duel (H28a).** 120 is a game setting, not a human minimum. Story/Practice pacing is implemented on V5 evidence. |
| H29 | Loss: soul taken, terrifying hurt/death audio, maniacal laugh | DIRECT | active | implemented | Death finale with cry then laugh ([fscreen:15], [fscreen:31-32]). | V5 [v4-audio.json](../v5/raw/results-final/v4-audio.json) 129/0 | Machine checks only; no human listening.  Limited verification: decode and ordering checks only; "terrifying" is unverified. |
| H30 | Final victory: darkness to bright day, NPC celebration | DIRECT | active | partial | Verified: `town-dawn` clip plus staged reunion painting play ([cine:25-26]). **Unverified:** the darkness-to-day transformation and NPC celebration in the clip itself. | V5 cinematic 75/0 | Frame-inspect; phone overlay is H43a. |
| H31 | Final defeat: soul absorption, monsters revived, townspeople flee | DIRECT | active | partial | Verified: a death finale path and the `soul-taken` clip exist and play ([flow:142-148]). **Unverified:** that the clip shows the player transformed, monsters revived beside the Devil and townspeople fleeing and screaming. I did not inspect frames, and a clip playing does not prove those beats. | V5 cinematic 75/0 and loss-retry 52/0 (flow and playback only) | Frame-inspect the clip or add a check for each beat. |
| H32 | Generate music, ambience, SFX, voices, video, graphics via authorized tools; truthful provenance | DIRECT | active | implemented | 236 files in 7 manifests; credits name MiniMax, ElevenLabs and the built-in image tool. | [verify-media](../v5/raw/v5-root-14-verify-media.txt), [wizard-video-assets.md](../v5/wizard-video-assets.md), [THIRD_PARTY_NOTICES](../../../THIRD_PARTY_NOTICES.md) | Redistribution terms of generated media are unreviewed ([chk:49]). New V6 media has no manifest yet (H49). |

## Ledger B: relayed steers (H33 to H45)

| ID | Request | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H33 | Keep typing while a lethal attack or the caster's own seal is in flight; server results authoritative; broken-ward loser locked | RELAYED | active | implemented | A living caster with a seal in flight is not locked ([battle:119-124]); the loser's ordinary actions are blocked ([battle:394]). | V5 [duel-lockout.json](../v5/raw/results-final/duel-lockout.json) 25/0 | Re-run pending. |
| H34 | Original Soulslike art direction; no copied IP | RELAYED | active | partial | Original art in `public/`; direction in [art brief](../v5/art-production-brief.md). | V5 screenshots only | Subjective; no owner approval recorded. |
| H35 | Final seal finisher only after actual arrival; four boss variants | RELAYED | active | implemented | Finisher after the arrival event ([battle:422-428]). | V5 v4-cinematics 56/0 | Re-run pending. |
| H36 | More asset animation per state (idle, choose, typing, commit, launch, travel, impact, hurt, counter, curse, ultimate, seal, phase, win, death) | RELAYED | active | partial | The catalogue lists the states ([event-asset-catalog](../v5/event-asset-catalog.md)). In code, `choose` has no art or sound (H48). | [catalogue](../v5/event-asset-catalog.md) | Choose and enemy cast states missing. |
| H37 | Six real V4 clips plus posters; no CSS-as-video claim | RELAYED | active | implemented | 12 files in `public/v4/video/`. | [finisher-assets.json](../v4/finisher-assets.json) | None found. |
| H38 | Ultimate video and engine freeze match; late load syncs; pause holds both; reduced motion gives no advantage | RELAYED | active | implemented | Clip follows `3.0 − left` ([cutin:34-36]). | V5 v4-cinematics 56/0, [duel.json](../v5/raw/results-final/duel.json) 62/0 | Re-run pending. |
| H39 | First loss per chapter autoplays death; repeats go to result; Practice fast; no double Devil play | RELAYED | active | implemented | Seen flag `finale-death-<chapter>` ([flow:142-148], [flow:190]). | V5 [loss-retry.json](../v5/raw/results-final/loss-retry.json) 52/0 | Re-run pending. |
| H40 | PvP finale only for real seal results; defeated human's real look; no NPC footage | RELAYED | active | implemented | Only `reason === 'seal'` with a winner ([dfk:5-8]); defeated look passed ([duelslot:325-334]). | V5 duel 62/0 | Two browsers on one machine only. Duel HUD pace gap: see H28a. |
| H41 | Less spoken battle dialogue; nonverbal cries, grunts, laughter with reverb; correct cancel | RELAYED | active | implemented | Battle uses effects plus sparse reactions ([dir:30-35]); cooldowns ([react:19]). | V5 v4-audio 129/0 | No human listening. |
| H42 | Preset-matched seal and ultimate films; custom fallback; Rowan preset vs Warden Rowan | RELAYED | active | implemented | `filmFor` returns a film only for a painted preset ([films:35-41]); Warden art is separate ([npc:20]). | V5 v4-cinematics 56/0, [wizard-video-assets.md](../v5/wizard-video-assets.md) | Film caveats (Morrow face reads younger) in that document. |
| H43 | Release cutscenes show rescued humans, not monsters; dawn reunion shows the NPC group | RELAYED | active | partial | Human portraits in the dock for release scenes ([npc:31-33]); staged reunion painting ([cine:25-26], [cine:134-143]). The phone title and note still cover the painting ([cinecss:6], [cinecss:8], [cinecss:19-28]). The release clips themselves are the original files. | V5 [cinematic.json](../v5/raw/results-final/cinematic.json) 75/0; known limit in [V5 final verification](../v5/FINAL-VERIFICATION.md); [story-media-plan gaps](story-media-plan.json) say no human-form references exist for the release clips | Add a phone rule for the title and note; confirm what the release clips show. See H43a and H43b. |
| H44 | Animated Gothic journey map | RELAYED | active | implemented | Route and travel ([journey:36]); travel only on new progress. | V5 [v5-map.json](../v5/raw/results-final/v5-map.json) 15/0 | Re-run pending. |
| H45 | 20+ memory words per chapter, seeded, no immediate repeat, reveal 3/2.6/2.2/1.8 s, peek 2/1.7/1.5/1.2 s | RELAYED | active | implemented | Banks 22/22/22/24 ([memory:8]); times ([memory:41-44]); history exclusion ([memory:54-60]). | V5 memory-curses 56/0; [engine-memory-banks.test.ts](../../../midnight-shelter-kiro/tests/engine-memory-banks.test.ts) | Re-run pending. |

### H28 and H40 child row

| ID | Request part | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H28a | Duel HUD shows real pace for both players (H28 pacing honesty, H40 duel presentation) | DIRECT (H28), RELAYED (H40) | active | not done | The Duel battle is built from snapshots without the key log, so `effectivePace` counts nothing and "Pace 0 WPM" shows for both ([hud:32]). | [final-seal-audit](final-seal-audit.md), defect 5 (observed live on 4182, 2026-12-03T17:13Z) | Add derived metrics to the server snapshot. No raw typed-key or biometric-like logs. Not fixed until a run proves it. |

### H43 child rows

| ID | Request part | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H43a | Phone (390 px) ending: title and note must not cover the reunion painting | RELAYED | active | partial | No phone rule moves the title card or note ([cinecss:19-28]). | [V5 known limit](../v5/FINAL-VERIFICATION.md); reverted late fix: [canceled run](../v5/raw/v5-root-22-qa-full-final2.CANCELED.md) | Root fix and a 390 px screenshot check. |
| H43b | Release videos show rescued humans, not monsters | RELAYED | active | partial | Dock portraits are humans; the clips are the V1 files. I did not frame-inspect them. | [story-media-plan gaps](story-media-plan.json) | Inspect the clips or replace them in V6.  (file presence does not show the clip content). |

## Ledger C: the accuracy requirement, end to end (H46 and H50)

| ID | Request | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H46 | Remove accuracy requirements for the final scroll/seal; keep exact typing and typo penalties; no percentage win requirement, stale copy or ghost gate | LATEST, plus RELAYED earlier steer | active; the 90/94/97/97 gate and its UI superseded | partial | Engine and config are ungated and the live run proves it. The cast panel still shows stale copy (H46c). Roll-up of H46a to H46g. | See children; live: [final-seal-audit](final-seal-audit.md) | Fix H46c, H46e, H46f.  |
| H46a | Engine resolution | LATEST | active | implemented | A seal arrival wins with no accuracy check, in all modes ([battle:422-428]). | [t_final:84-98], [t_banks:143-165] (V5 test files); 30 of 30 focused tests pass, run by the gate worker ([focused-engine-tests](raw/focused-engine-tests.txt)); live Story 85.1% and Duel 69.1% first-arrival wins ([live story](raw/live-story.jsonl), [live duel](raw/live-duel.jsonl), 4182, 2026-12-03T17:13Z) | None.  |
| H46b | Config values | LATEST | active | implemented | `gate` is 0 for every chapter ([balance:76-82]), Practice, Training and Duel ([modes:25], [modes:35], [modes:52]). The field stays only for compatibility ([types:26-27]). A test sets a non-zero gate and checks it is ignored ([t_final:96-97]). | [t_modes:60](../../../midnight-shelter-kiro/tests/engine-modes.test.ts) | The inert field could be removed. Optional. |
| H46c | Copy shown while casting and while the seal flies | LATEST | active | partial | Seal cast card: "It must arrive and your accuracy must pass." ([cast:42]) is **reachable and served on 4182** ([screenshot](shots/story-final-open.png)). Seal-flight line: "If it arrives with enough accuracy, the contract breaks." ([bview:65]) ships in the bundle but is **currently unreached** (stage `done` or `seal-flight` is not entered in Story; first-pass claim of "reachable in every mode" is withdrawn). | Observed live: [final-seal-audit](final-seal-audit.md), [served-bundle](raw/served-bundle.txt). V5 record claims removal: [V5 final verification](../v5/FINAL-VERIFICATION.md) | **P0 until verified.** Root will reword both lines and add a rendered-text regression test. Mark implemented only after that test or a live run passes. The legacy 4181 app is separate and unchanged. |
| H46d | Briefing, result, practice setup, tutorial, stage note, duel text | LATEST | active | implemented | No gate wording found in `src/` outside H46c. Accuracy is shown as a score only ([strip:40-42], [strip:60]; Result and duel table show it). | [q_prac:33], [q_prac:58], [q_prac:92] (V5 [practice.json](../v5/raw/results-final/practice.json) 19/0) | Re-run pending. |
| H46e | QA and test assertions | LATEST | active | partial | Tests cover engine, Practice and Duel wins at low accuracy ([t_final:84-98], [t_banks:148-165]); Story flow by [q_v4cin:57]. **No assertion scans rendered text on the seal cast card or the seal-in-flight branch**, which is how [cast:42] shipped. A test still asserts accuracy ≥ 94 ([t_server:886]). | V5 [v4-cinematics.json](../v5/raw/results-final/v4-cinematics.json) 56/0 | Add a text assertion for [cast:42] and [bview:65]. Rename the 94 expectation.  |
| H46f | Specs, steering, config data | LATEST | active | partial | The V5 addendum and rebuild steering state no gate ([v5add:39]). Baseline [req:33], [req:49], [req:63], [req:132], [req:151] and [design:105], [design:116] still show gate numbers under a "baseline, now historical" banner. [steerlegacy:20] and [steerlegacy:23] are not bannered but apply only to the legacy `midnight-shelter/` folder. [chapters:135] is unused data (no `src` reader). | [v5-addendum](../../../.kiro/specs/midnight-shelter-rebuild/v5-addendum.md) | Optional: banner the legacy steering; drop the unused string. |
| H46g | "Ghost gate": any hidden gate left in the server, duel or Practice | LATEST | active | implemented | Server duel result values still carry accuracy as a statistic only ([sduels:371]). The Duel config has gate 0 ([modes:52]). I found no other read of `gate`. | [t_banks:155-165] | None found. I interpret "ghost gate" as a hidden remnant; if you meant something else, tell me. |
| H50 | "Did you complete all the tasks? Some were missed between steers; I told you to remove accuracy requirements for the final scroll" | LATEST | active | partial | Answer: no (see top of this file). This file is the missed-task ledger. The accuracy removal was mostly done and one UI part was missed. | This audit | Close H46c, H48, H49, H43a. |

## Ledger D: latest casting and cutscene requests (H48 and H49)

Root's V6 plan (16 new poses, spell-selection feedback) and the media worker's plan (40 clips) are **not** completion proof. At this snapshot neither has code or files.

| ID | Request | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H48 | When a spell is chosen: casting sound, pop-up text, wizard image changes to a casting state. When cast: image of casting. Same for enemies | LATEST | active | partial | Only the launch moment has feedback (H48d, H48f). | See children | Roll-up of H48a to H48g. |
| H48a | Player: sound on choosing a spell | LATEST | active | not done | The engine emits `choose` ([battle:713]). The audio director has no `choose` case, so it returns nothing ([dir:41-42] shows only `launch`). | [dir](../../../midnight-shelter-kiro/src/services/audio/director.ts) source read | Add a director case and a cue. |
| H48b | Player: pop-up text on choosing | LATEST | active | partial | The choose event text ("… chooses card (n stars)") can reach the one-line event strip ([battle:713]); there is no pop-up with a casting title. | source read | Add a title pop-up per H14 style. |
| H48c | Player: casting-state image while choosing or typing | LATEST | active | not done | Poses are idle, cast, hit, panic ([painted:66]). The painted set per preset is three files: normal, stress, thumb (`public/assets/wizard/`). The comment at [painted:67] says casting is CSS only with no new art. | file listing | Needs the new prepare images (root V6) and a pose bound to the chosen stage. |
| H48d | Player: image of casting when the spell is released | LATEST | active | partial | A 0.45 s CSS shake with a glow ([pwizcss:8]) for 0.5 s after launch ([fxev:63-69]) plus a staff streak ([stage:66]). Not a distinct image. | source read | Needs release images. |
| H48e | Enemy: sound, pop-up and image when it chooses a spell | LATEST | active | not done | The boss has a phase banner ([stage:76]) and a stress image ([stage:84]); no per-attack choosing state, sound or text. | source read | Needs per-boss prepare images and an engine event for the bot's pending move. |
| H48f | Enemy: casting image and sound at release | LATEST | active | partial | Attack cue and cast cry at the bot's launch ([dir:42]). No image change. | source read | Needs release images. |
| H48g | Opponent wizard in Duel gets the same | LATEST | active | not done | No choosing or release art exists to route. I did not read the duel view in depth. | file listing | Include in V6 scope and test. |
| H49 | Cutscenes must have the player's character inside, for both male and female variants | LATEST | active | not done | See children. | See children | Roll-up of H49a to H49f. |
| H49a | Story cutscene videos contain the player character | LATEST | active | not done | Ten clips listed in `content/videos.json`; none has a per-preset variant. `public/v6/` is absent. | [videos.json](../../../midnight-shelter-kiro/content/videos.json), [plan status](story-media-plan.json) | Generate and ingest the 40 clips with a manifest. |
| H49b | Live player appearance in the cutscene | LATEST | active | partial | The speaker portrait for the player is the live wizard render ([cine:37]). It is in the dialogue dock, not in the scene. | source read | Not a substitute for H49a. |
| H49c | Both male- and female-presenting variants | LATEST | active | partial | For finisher and ultimate moments only. Eight V5 films cover four presets. The plan records presentation of the art only: ash masculine, rowan and morrow feminine, ember androgynous ([plan presets](story-media-plan.json)). The player picks a preset explicitly ([wizscr:99]); nothing is inferred from identity. | [wizard-video-assets.md](../v5/wizard-video-assets.md) | Story clips for all four presets (H49e). |
| H49d | Custom drawn wizard (no pre-rendered film) | LATEST | active | partial | A custom look gets the neutral film plus its live drawn frame ([films:8-10], [films:35-41], [cutin:21-36]). For Story cutscenes it gets neither. | [V5 final verification](../v5/FINAL-VERIFICATION.md) | State the fallback in the UI and the write-up; do not claim the custom wizard is inside a baked film. |
| H49e | The 40 character-integrated story clips (10 scenes × 4 presets) | LATEST | active | not done | Plan only; its own status says no generation was run. No file in `public/`, no manifest. | [story-media-plan.json](story-media-plan.json) | Do not call these delivered until files, hashes and a manifest exist. |
| H49f | Routing: story scene picks the clip for the player's preset | LATEST | active | not done | The scene player looks up a clip by scene key only ([cine:59]); `videos.json` has no preset field. | source read | Add a preset-aware lookup, a custom fallback and a test. |

## Ledger E: deployment, submission, Git (H47 and H51 to H54)

| ID | Request | Prov. | Active/superseded | Status | Current behavior and code | Evidence | Gap / next |
|---|---|---|---|---|---|---|---|
| H47 | Private friend play on LAN; Coolify readiness; distinguish prepared from working deployment | RELAYED (exact words not visible) | active | partial | Roll-up of H47a to H47c. | See children | See children. |
| H47a | LAN duel server, origin, port, health | RELAYED | active | partial | Allowed hosts, origin and bind config ([sconf:46-62]); health at `/healthz`; idle rooms close after 10 minutes ([sduels:579]). | V4 local LAN (18) and proxy (4) checks in [deploy-completion](../v4/deploy-completion.md); V5 duel suites | Two physical machines never tested ([V5 limits](../v5/FINAL-VERIFICATION.md)). |
| H47b | Container and deployment docs | RELAYED | active | partial | [Dockerfile](../../../midnight-shelter-kiro/Dockerfile), [compose.yml](../../../midnight-shelter-kiro/compose.yml), [DEPLOYMENT.md](../../../DEPLOYMENT.md) exist. | [docker availability note](../v4/raw/v4-docker-availability.txt) is not a build result; V5 says "no daemon available" | The image has never been built here. |
| H47c | Actual Coolify deployment | RELAYED | active | not done | Nothing is built or deployed ([DEPLOYMENT.md](../../../DEPLOYMENT.md) line 3). No Coolify destination, access or verification is recorded. | [chk:32](../../../SUBMISSION_CHECKLIST.md) | Missing: destination and access, then a real run. Private homelab deployment is not public-approval-bound; do not treat it as submission or release. |
| H51 | Do not record gameplay yet; ask before publishing code/video or submitting; no tester recruitment without approval | DIRECT | active | needs approval | No recording or publication found; [DEMO_SCRIPT](../../../DEMO_SCRIPT.md) is a script only. Generated cinematics are separate from a demo. | [checklist](../../../SUBMISSION_CHECKLIST.md) | Remains gated. |
| H52 | Prepare licence, public GitHub with root `.kiro`, judge URL, truthful Kiro write-up, public YouTube demo under three minutes | DIRECT | active | partial | Roll-up of H52a to H52e. | See children | See children. |
| H52a | Detectable open-source licence | DIRECT | active | implemented | MIT [LICENSE](../../../LICENSE); [chk:12](../../../SUBMISSION_CHECKLIST.md). | file read | Fonts and media excluded per THIRD_PARTY_NOTICES. |
| H52b | Public GitHub repository | DIRECT | active | needs approval | No remote exists (see H54). | git status | Creating or pushing needs approval. |
| H52c | Working judge URL | DIRECT | active | needs approval | No URL ([chk:32](../../../SUBMISSION_CHECKLIST.md)). | checklist | A public judge URL is a public release action and stays approval-bound. It also depends on a deployment (H47c). |
| H52d | Truthful Kiro write-up and Devpost text | DIRECT | active | partial | [SUBMISSION.md](../../../SUBMISSION.md), [KIRO_USAGE.md](../../../KIRO_USAGE.md) exist and describe V5. | files read | Must be updated after V6, and must say that V6 casting and cutscene media are new and what was tested. |
| H52e | Public YouTube demo under three minutes | DIRECT | active | needs approval | Not recorded. | [checklist](../../../SUBMISSION_CHECKLIST.md) | Recording is gated (H51). |
| H53 | Keep account config, secrets and university details out of Git; keep tracked `.kiro` specs and truthful Kiro evidence | DIRECT | active | partial | No tracked env or credential file name found. The word "university" appears in 8 files by name search only; I did not read those lines. Root `.kiro` has the rebuild specs and steering as untracked files. The three old spec folders show as deleted in the working tree and exist under `docs/archive/kiro/specs/`. | `git ls-files` name scan | Review the 8 matches before any publication. Decide whether the old spec deletions and untracked `.kiro` are intended. |
| H54 | Earlier "push all changes" request; audit actual Git state | DIRECT | active | partial | Branch `kiro/ux-v2`, HEAD `0f3ffa3` (2026-12-03T05:09+08), no remote, 0 staged files. Nothing was pushed. | `git remote`, `git diff --cached` | Blocked by a **missing remote destination**, not by new approval: your direct "push all changes" authorizes a private push. Supply or confirm a destination. A public repository is still H52b. |

## Superseded concepts (replaced by you, not active bugs)

| Concept | Replaced by | Where |
|---|---|---|
| Cat and dog player characters | Customizable human wizard | H24 |
| Increasing accuracy per story chapter; 90/94/97/97 seal gate; Duel 94% gate | No accuracy requirement, accuracy shown as score | H03, H46 |
| Story countdown | No overall timer, fight bot WPM | H03 |
| Angel Engine as the horror reference | Original Soulslike direction (relayed) | H22, H34 |

**Not user-superseded (agent decisions awaiting your word):** the blurred tutorial background and arrows (H09, [req:43]) and the narrowing of "start again" to ordered-key curses (H13, [req:80]). They remain open against your original requests.

## Limitations of this audit

- Read-only. I ran no test, build, server or browser. "Implemented" rows rest on source reading plus V5 results; none was re-run.
- I read code and docs by search. I may have missed a code path, especially for H09 arrows, H14 and the duel views. Such rows are worded as "not found", not "absent".
- I did not play or frame-inspect any video, image or audio. Statements about what a clip shows are taken from existing documents.
- The first pass is a 2026-12-03T17:15Z snapshot; Supplement 1 (17:26Z) adds root's live evidence and your corrections. I did not re-read other code after 17:15Z beyond `final-seal-audit.md`.
- Root and the media worker are editing. This file describes a moment. Line anchors, "not done" rows and the H49 file counts may already be out of date.
- Counts below measure ledger rows, not user value. A row's weight differs.
- The "university" scan was by filename only. No account, `.env` or credential file was read.
- The legal and rules position is not assessed. I rely on existing records only ([THIRD_PARTY_NOTICES](../../../THIRD_PARTY_NOTICES.md), [checklist](../../../SUBMISSION_CHECKLIST.md)); anything not recorded there is unverified.
- Exact words of H47 were not visible. Its status judges the relayed scope.

<!-- Code line anchors (snapshot 2026-12-03T17:15Z) -->
[balance:10]: ../../../midnight-shelter-kiro/src/shared/engine/balance.ts#L10
[balance:14]: ../../../midnight-shelter-kiro/src/shared/engine/balance.ts#L14
[balance:76-82]: ../../../midnight-shelter-kiro/src/shared/engine/balance.ts#L76-L82
[balance:82]: ../../../midnight-shelter-kiro/src/shared/engine/balance.ts#L82
[battle:119-124]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L119-L124
[battle:153]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L153
[battle:164]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L164
[battle:166]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L166
[battle:183]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L183
[battle:394]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L394
[battle:394-402]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L394-L402
[battle:402]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L402
[battle:417-432]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L417-L432
[battle:422-428]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L422-L428
[battle:556]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L556
[battle:622]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L622
[battle:707-713]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L707-L713
[battle:713]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L713
[battle:896]: ../../../midnight-shelter-kiro/src/shared/engine/battle.ts#L896
[bvcss:15-21]: ../../../midnight-shelter-kiro/src/battle/BattleView.module.css#L15-L21
[bview:65]: ../../../midnight-shelter-kiro/src/battle/BattleView.tsx#L65
[cast:42]: ../../../midnight-shelter-kiro/src/battle/CastPanel.tsx#L42
[chapters:135]: ../../../midnight-shelter-kiro/content/chapters.json#L135
[chk:49]: ../../../SUBMISSION_CHECKLIST.md#L49
[cine:134-143]: ../../../midnight-shelter-kiro/src/screens/Cinematic.tsx#L134-L143
[cine:25-26]: ../../../midnight-shelter-kiro/src/screens/Cinematic.tsx#L25-L26
[cine:37]: ../../../midnight-shelter-kiro/src/screens/Cinematic.tsx#L37
[cine:59]: ../../../midnight-shelter-kiro/src/screens/Cinematic.tsx#L59
[cinecss:19-28]: ../../../midnight-shelter-kiro/src/screens/Cinematic.module.css#L19-L28
[cinecss:6]: ../../../midnight-shelter-kiro/src/screens/Cinematic.module.css#L6
[cinecss:8]: ../../../midnight-shelter-kiro/src/screens/Cinematic.module.css#L8
[curses:15-19]: ../../../midnight-shelter-kiro/src/shared/engine/curses.ts#L15-L19
[curses:17]: ../../../midnight-shelter-kiro/src/shared/engine/curses.ts#L17
[curses:71]: ../../../midnight-shelter-kiro/src/shared/engine/curses.ts#L71
[cutin:21-36]: ../../../midnight-shelter-kiro/src/battle/Cutin.tsx#L21-L36
[cutin:34-36]: ../../../midnight-shelter-kiro/src/battle/Cutin.tsx#L34-L36
[design:105]: ../../../.kiro/specs/midnight-shelter-rebuild/design.md#L105
[design:116]: ../../../.kiro/specs/midnight-shelter-rebuild/design.md#L116
[dfk:5-8]: ../../../midnight-shelter-kiro/src/cinematics/duel.ts#L5-L8
[dir:30-35]: ../../../midnight-shelter-kiro/src/services/audio/director.ts#L30-L35
[dir:41-42]: ../../../midnight-shelter-kiro/src/services/audio/director.ts#L41-L42
[dir:42]: ../../../midnight-shelter-kiro/src/services/audio/director.ts#L42
[duelslot:325-334]: ../../../midnight-shelter-kiro/src/screens/DuelSlot.tsx#L325-L334
[films:35-41]: ../../../midnight-shelter-kiro/src/cinematics/wizardFilms.ts#L35-L41
[films:8-10]: ../../../midnight-shelter-kiro/src/cinematics/wizardFilms.ts#L8-L10
[flow:142-148]: ../../../midnight-shelter-kiro/src/app/flow.ts#L142-L148
[flow:190]: ../../../midnight-shelter-kiro/src/app/flow.ts#L190
[fscreen:15]: ../../../midnight-shelter-kiro/src/cinematics/FinaleScreen.tsx#L15
[fscreen:31-32]: ../../../midnight-shelter-kiro/src/cinematics/FinaleScreen.tsx#L31-L32
[fxev:63-69]: ../../../midnight-shelter-kiro/src/battle/fx/events.ts#L63-L69
[hand:9-27]: ../../../midnight-shelter-kiro/src/battle/Hand.tsx#L9-L27
[hud:32]: ../../../midnight-shelter-kiro/src/battle/Hud.tsx#L32
[journey:36]: ../../../midnight-shelter-kiro/src/screens/map/journey.ts#L36
[ku:38]: ../../../KIRO_USAGE.md#L38
[lane:11-23]: ../../../midnight-shelter-kiro/src/shared/engine/lane.ts#L11-L23
[memory:41-44]: ../../../midnight-shelter-kiro/src/shared/engine/memory.ts#L41-L44
[memory:54-60]: ../../../midnight-shelter-kiro/src/shared/engine/memory.ts#L54-L60
[memory:8]: ../../../midnight-shelter-kiro/src/shared/engine/memory.ts#L8
[mempanel:29-30]: ../../../midnight-shelter-kiro/src/battle/MemoryPanel.tsx#L29-L30
[mempanel:53]: ../../../midnight-shelter-kiro/src/battle/MemoryPanel.tsx#L53
[modes:18-21]: ../../../midnight-shelter-kiro/src/shared/engine/modes.ts#L18-L21
[modes:23-25]: ../../../midnight-shelter-kiro/src/shared/engine/modes.ts#L23-L25
[modes:25]: ../../../midnight-shelter-kiro/src/shared/engine/modes.ts#L25
[modes:35]: ../../../midnight-shelter-kiro/src/shared/engine/modes.ts#L35
[modes:52]: ../../../midnight-shelter-kiro/src/shared/engine/modes.ts#L52
[npc:20]: ../../../midnight-shelter-kiro/src/ui/npc.ts#L20
[npc:31-33]: ../../../midnight-shelter-kiro/src/ui/npc.ts#L31-L33
[painted:66]: ../../../midnight-shelter-kiro/src/ui/avatar/painted.ts#L66
[painted:67]: ../../../midnight-shelter-kiro/src/ui/avatar/painted.ts#L67
[prac:20]: ../../../midnight-shelter-kiro/src/screens/Practice.tsx#L20
[ptr:52]: ../../../midnight-shelter-kiro/src/ui/Portraits.tsx#L52
[pwizcss:8]: ../../../midnight-shelter-kiro/src/ui/avatar/PaintedWizard.module.css#L8
[q_prac:33]: ../../../midnight-shelter-kiro/qa/practice.mjs#L33
[q_prac:58]: ../../../midnight-shelter-kiro/qa/practice.mjs#L58
[q_prac:92]: ../../../midnight-shelter-kiro/qa/practice.mjs#L92
[q_v4cin:57]: ../../../midnight-shelter-kiro/qa/v4-cinematics.mjs#L57
[react:19]: ../../../midnight-shelter-kiro/src/services/audio/reactions.ts#L19
[req:132]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L132
[req:151]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L151
[req:33]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L33
[req:43]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L43
[req:49]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L49
[req:63]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L63
[req:80]: ../../../.kiro/specs/midnight-shelter-rebuild/requirements.md#L80
[sconf:46-62]: ../../../midnight-shelter-kiro/server/config.ts#L46-L62
[sduels:371]: ../../../midnight-shelter-kiro/server/duels.ts#L371
[sduels:579]: ../../../midnight-shelter-kiro/server/duels.ts#L579
[stage:66]: ../../../midnight-shelter-kiro/src/battle/Stage.tsx#L66
[stage:76]: ../../../midnight-shelter-kiro/src/battle/Stage.tsx#L76
[stage:84]: ../../../midnight-shelter-kiro/src/battle/Stage.tsx#L84
[steerlegacy:20]: ../../../.kiro/steering/midnight-shelter.md#L20
[steerlegacy:23]: ../../../.kiro/steering/midnight-shelter.md#L23
[strip:40-42]: ../../../midnight-shelter-kiro/src/battle/TypingStrip.tsx#L40-L42
[strip:60]: ../../../midnight-shelter-kiro/src/battle/TypingStrip.tsx#L60
[t_banks:143-165]: ../../../midnight-shelter-kiro/tests/engine-memory-banks.test.ts#L143-L165
[t_banks:148-165]: ../../../midnight-shelter-kiro/tests/engine-memory-banks.test.ts#L148-L165
[t_banks:155-165]: ../../../midnight-shelter-kiro/tests/engine-memory-banks.test.ts#L155-L165
[t_cards:101-102]: ../../../midnight-shelter-kiro/tests/ui-cards.test.ts#L101-L102
[t_final:84-98]: ../../../midnight-shelter-kiro/tests/engine-final.test.ts#L84-L98
[t_final:96-97]: ../../../midnight-shelter-kiro/tests/engine-final.test.ts#L96-L97
[t_server:886]: ../../../midnight-shelter-kiro/tests/server.test.ts#L886
[train:14-19]: ../../../midnight-shelter-kiro/src/screens/TrainingScreen.tsx#L14-L19
[train:48-56]: ../../../midnight-shelter-kiro/src/screens/TrainingScreen.tsx#L48-L56
[train:69]: ../../../midnight-shelter-kiro/src/screens/TrainingScreen.tsx#L69
[types:15]: ../../../midnight-shelter-kiro/src/shared/engine/types.ts#L15
[types:26-27]: ../../../midnight-shelter-kiro/src/shared/engine/types.ts#L26-L27
[types:7]: ../../../midnight-shelter-kiro/src/shared/engine/types.ts#L7
[v5add:39]: ../../../.kiro/specs/midnight-shelter-rebuild/v5-addendum.md#L39
[wizscr:104-117]: ../../../midnight-shelter-kiro/src/screens/WizardScreen.tsx#L104-L117
[wizscr:84]: ../../../midnight-shelter-kiro/src/screens/WizardScreen.tsx#L84
[wizscr:99]: ../../../midnight-shelter-kiro/src/screens/WizardScreen.tsx#L99

## Supplement 2 (v7 batch 3, Kiro CLI): new statuses after source changes

Added by the batch-3 implementation session. The rows above remain the historical audit; this table records only what changed, on source plus focused tests (502/502 pass, typecheck exit 0). **Not built, not served, no Chrome run, no human test.** Details: [batch3-handoff](../v7/batch3-handoff.md).

| ID | New status | What changed | Evidence | Still open |
|---|---|---|---|---|
| H06 | implemented (source) | Story and practice rivals make real seeded typing errors (correction time, 1 s panic, no Spirit change); harder rivals err less. | `tests/v7-batch3.test.ts` "rival typing errors" | Chrome visual of the rival panic |
| H09 | implemented (source) | Stage-aware blur and outlines (`lessonFocus`); inside outlines and arrows that cannot be clipped; the boss lesson is real practice. | v7-batch3 focus and boss-lesson tests | Tutorial Chrome suite update and run |
| H28a | implemented (source) | The server sends a derived pace aggregate for both seats; both HUDs show it. | `tests/server.test.ts` pace test | Duel Chrome run |
| H31 | implemented (source, media frame-reviewed) | The first Devil story loss plays the complete defeat scene with the corrected film (soul claim, cursed Wayfarer, five figures marching, townspeople fleeing); the result does not replay death audio. | `tests/flow.test.ts`; owner frame review; batch-2 ingest | Playback in a browser |
| H36 | partial → mostly implemented (source) | Rival phase power-up layer; named enemy ultimate windup, landed-hit film, counter and Soulfire clear; release-pose emission anchors. | v7-batch3 power-up and ultimate tests | Visual QA of every state |
| H48 | implemented (source) | `prepare` is announced once in the one live strip when nothing at the same instant names it (no choose + prepare repeat). | v7-batch3 announcement test | Screen-reader check (not claimed) |

## Supplement 3 (v7 batch 4, Kiro CLI): built and checked in focused Chrome suites

Built (`index-o3Uj9Zmt.js`), served on 127.0.0.1:4182 and checked with focused, sequential Chrome suites; not yet the full release pass. Bot and Chrome automation only; no human, listening, screen-reader or device test. Details: [batch4-handoff](../v7/batch4-handoff.md).

| ID | New status | Evidence | Still open |
|---|---|---|---|
| H06 | implemented, checked in Chrome (rival panic poses) | v7-combat 27/0 | none in this batch |
| H09 | implemented, checked in Chrome (all 14 lessons, focus and blur) | v7-tutorial 91/0, layout 168/0, v7-layout 15/0 | none in this batch |
| H28a | implemented, checked in Chrome (both seats show pace) | v7-duel 11/0, duel core 62/0 | none in this batch |
| H31 | implemented, checked in Chrome (first Devil loss plays the defeat scene) | v7-flow 41/0, loss-retry 51/0, story-wins 22/0 | none in this batch |
| H36 | implemented, checked in Chrome (power-up, four enemy ultimates, counter, Soulfire clear, lethal, reduced motion) | v7-combat 27/0, v7-ult 3/3/4/2/2 | Space pause inside a finale (see the handoff) |
| H48 | implemented, checked in Chrome (one strip announcement) | feedback 140/0 | screen-reader check (not claimed) |

## Supplement 4 (v7 release pass, Kiro CLI)

One release candidate (candidate 2, `index-B2dZBKql.js`) passed `npm test` 585/585, the build, the media checks (13 manifests, 301 files) and provenance. In Chrome, 33/33 entries passed (aggregate run 2, plus three practice reruns after a QA-only fix). Details: [FINAL-VERIFICATION](../v7/FINAL-VERIFICATION.md). Automation only; no human, listening, screen-reader or device test.

| ID | New status | Evidence | Still open |
|---|---|---|---|
| H06, H09, H28a, H31, H48 | verified on the release candidate (Chrome automation) | v7-combat, v7-tutorial, layout, v7-duel, duel core, v7-flow, loss-retry, story-wins, feedback in run 2 | screen-reader check for H48 (not claimed) |
| H36 | verified on the release candidate, including the counter outcome shown on the strip (release fix) and the paused Soulfire cut-in | v7-ult counter/soulfire, v7-combat in run 2 | none in this pass |
