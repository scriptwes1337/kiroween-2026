# The Midnight Shelter (rebuild)

An original Gothic typing card battler for the Kiroween Costume Contest. You are the Wayfarer, a human wizard with one fixed painted design and voice sent to save Kiro Town. Elias (Grinwick the clown), Tomas (the Pallbearer) and Mara (the Black Veil) are kind neighbours bound by the Devil's contracts. Draw three spell cards, pick one, type its incantation exactly. Every typo hurts you and speeds up your rival.

This folder is a clean rebuild written entirely by Kiro CLI.

## Status (2026-12-04): v7 verified locally

Play locally at **http://127.0.0.1:4182/** (`npm start`).

**Current record:** [v7/FINAL-VERIFICATION.md](../evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md). Candidate 2 passed 585 Node tests. Chrome acceptance covers 1,369 checks across 33 suites on identical production bytes: the full run passed 32 suites, then a QA-only hint-timing fix passed practice three consecutive times. The report preserves the failed runs, exact source/bundle/test/QA fingerprints and limits. All 301 media files across 13 manifests match in both public and production output. Independent screenshot review accepted the layout. Game code, tests, QA scripts and media are frozen.

The [duel crash fix handoff](../evidence/midnight-shelter-rebuild/v7/duel-fix-handoff.md) records the earlier intermediate build used for demo capture; it is not the final release candidate. [v5/FINAL-VERIFICATION.md](../evidence/midnight-shelter-rebuild/v5/FINAL-VERIFICATION.md) and the [baseline record](../evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md) are historical and do not verify current source.

Current features:

- **One protagonist:** the painted Ember Wayfarer and voice throughout the game; no character editor or preset choice.
- **Guided first play:** cinematic opening and story introduction, 14 interactive lessons, then a chapter map and each enemy's introduction before battle.
- **Combat:** three illustrated spell cards, exact typing, typo damage and enemy assistance, travelling spells that clash, five curses, memory wards and Soulfire. Casting labels and delivered prepare/release poses identify both casters.
- **Rivals:** Grinwick, the Pallbearer, the Black Veil and the Devil, each with a readable phase-change hold and a distinct counterable ultimate with its own film and effect.
- **Memory:** per-rival word banks and shorter reveals (3.0 / 2.6 / 2.2 / 1.8 seconds). Enter hides a revealed word early; Enter also peeks when it is hidden, with the mode's stated cost.
- **Final seal:** no accuracy gate. Exact typing and typo costs still apply. A recitation plays once per real launch and carries into the finisher.
- **Story films:** the fixed Wayfarer is physically present in the new films. Video plays once and holds; dialogue advances explicitly. Empty battle arenas avoid duplicate baked-in enemies.
- **Audio:** nonverbal battle reactions, voice reverb, opening narration and seal recitations. Sound starts off; captions remain complete.
- **Private friend duels:** fixed East/West Wayfarer seats, both recent typing speeds, server-authoritative spells and a sealed ending. See [DUELS.md](DUELS.md).

## Run it

Node 22.18+ and Chrome installed. From this directory:

```sh
npm ci
npm run typecheck
npm test                    # node:test: engine, flow, storage, input, content, media, provenance, audio, server
npm run build               # tsc + vite build into dist/
npm run verify:media        # 13 disjoint manifests, 301 files, checked in public/ and dist/
npm run verify:provenance   # no reach into the legacy app
npm start                   # production server on http://127.0.0.1:4182/ (dist/ plus the /ws duel socket); PORT=... overrides the port
MS_BASE=http://127.0.0.1:4182 npm run qa   # 33 configured Chrome entries, sequential; needs the server running
npm run dev                 # Vite dev server (do not run it next to `npm start` on the same port)
```

**Local preview job (this machine only).** For the handoff the production server was started as a temporary launchd user job, so it is not tied to a terminal: label `local.midnight-shelter-kiro.preview`, command `/bin/zsh -c 'cd <this folder> && NODE_ENV=production PORT=4182 exec /opt/homebrew/opt/node@22/bin/node --experimental-strip-types server/index.ts'`, output in `/tmp/local.midnight-shelter-kiro.preview.out` and `.err`. It listens on 127.0.0.1:4182 only, and launchd restarts it if it exits. Stop it with `launchctl remove local.midnight-shelter-kiro.preview`; check it with `launchctl list | grep local.midnight-shelter-kiro.preview`. This is not a deployment and has no schedule.

Use the suite IDs currently registered in `qa/run-all.mjs` with `npm run qa -- --only <id>,<id>` to select checks. Results go to `qa/results/*.json` (one per suite plus `run-all.json`) and logs to `qa/results/logs/`. A run overwrites those files, so copy any result you want to keep first.

For a private duel, open the app in two browser windows on this computer (for example two Chrome profiles); the server listens on 127.0.0.1 only, so other machines cannot join. Choose **Private duel**, **Create a room** in one and enter the 6-character code in the other, then both press **Ready**. The server holds all game state; only the same origin is accepted.

## Intended player sequence

1. **Title:** Play game, Practice, Private duel; Gallery and Credits are also available.
2. **Opening:** Kiro Town's curse, the enemies and the Wayfarer's role, with narration and complete text.
3. **Story introduction**, then **Training Hall:** 14 skippable lessons using the real engine, with highlighted teaching regions and explicit instructions.
4. **Chapter map:** the first destination is Grinwick. Enter a node to see its enemy introduction and briefing before battle.
5. **Fight:** pick a card with 1/2/3 or a tap, type exactly, defend curses, memorize words and use Soulfire. Phase changes and landed enemy ultimates hold the battle for an explicit Continue; clocks stop during those holds.
6. **Finale and result:** a real winning seal plays the canonical enemy finisher, followed by the release scene and map progression. The Devil's defeat leads to dawn. The first non-Devil chapter loss uses the neutral Wayfarer defeat film; the first Devil loss plays the town-fall sequence. Repeat losses offer a quick retry. Practice goes to its result directly.

Every finale is skippable and pausable; keyboard transitions have a 400 ms guard and pointer actions are immediate. Leaving a battle asks once and records no win or loss. Practice (any boss, 10–150 WPM, real damage, free peeks) and the gallery never record Story wins.

Story rivals run at **32 / 40 / 48 / 120 words per minute** (the Devil in three phases). There is no accuracy gate and no overall Story timer. Accuracy is shown as a score. Typing needs a physical keyboard; touch buttons exist only for card choice, curse pads, peek, ultimate, pause and Next.

## Architecture

- **Typed app flow** (`src/app/flow.ts`): a pure reducer over screens. Events carry an origin (`key`, `pointer`, `system`); only keyboard transitions start the 400 ms guard, so mouse and touch are never delayed.
- **Pure shared engine** (`src/shared/engine/`): no DOM, ambient clock, timers or unseeded randomness; seeded and deterministic; `step(dt)` and `apply(intent)` return new state. It runs Story, Practice and Training in the browser and the **server-authoritative duel** on the Node server (`server/duels.ts`, same-origin `/ws`, frames validated in `src/shared/protocol.ts`).
- **Screens and services** (`src/screens`, `src/battle`, `src/ui`, `src/services`): React views of the engine, validated local profile storage, a Web Audio controller and the keyboard mapper. Sound is on by default and starts after the first eligible interaction. An explicit Sound off choice is saved locally.
- **Rules that differ from the legacy game (on purpose):**
  - *Spell clash.* Only a finished card launches a spell. When opposing packets meet they clash: each loses the smaller strength; equal packets both vanish; the stronger one carries on weakened. Curses, jinxes and the final seal are fixed-strength packets (6, 6, 5). The legacy game cancelled packets one for one and launched small packets for earlier words.
  - *Boss Spirit* 60 / 90 / 130 / 220 and the rivals' cadence were chosen with a software controller, not with people.
  - *Broken ward in a duel.* A side at 0 Spirit cannot begin, finish or cast new ordinary spells, status spells or an ultimate; it may still defend a curse, keep spells already in flight and cast a valid final seal if the other side's ward is broken too.
  - *Word jinx* is kept (telegraph, old word to new word, only the unfinished word changes; memory and the final seal resist with bounded damage).
  - The current tutorial has 14 interactive lessons plus first-occurrence hints; the legacy duel passage race is replaced by a card duel.
- **Fresh code versus retained data and media:** all code is new. Authored story, spells, characters and passages are kept as frozen JSON in `content/`; the 101 media files in `public/` are byte-identical copies of the baseline; 200 newer media files are additive under new paths, each set with its own manifest and provenance (see CREDITS.md). **Nothing at runtime imports from `../midnight-shelter/`**, and no code is copied from it.

The historical `copy:media` and content extraction scripts require the original local baseline checkout. This release includes the shipped content and media.

## Layout of this folder

`content/` frozen data (extracted once by `tools/extract-legacy-content.mjs`), `public/` media copies (`scripts/copy-media.mjs`), `src/` app, `server/` static and duel server, `tests/` unit, simulation and server tests, `qa/` Chrome scripts, `tools/balance-sweep.ts` (balance sweep with the software controller), `CREDITS.md`.

## Honest limits

The simulations use a software controller (fixed WPM, seeded mistakes, reaction delay). They describe game balance, not human ability, and 120 WPM is a game setting, not a measured human minimum.

Everything browser-side ran in headless Chrome only. Not tested and not claimed:
- any human playtest or comprehension study;
- human listening or emotional approval of the voices (only machine decoding and ASR were checked);
- Safari, Firefox, VoiceOver or other screen readers;
- physical phones;
- a duel between two physical machines on a LAN, or over the Internet;
- the Docker image and a real Coolify/TLS deployment (no Docker daemon was available; nothing was deployed);
- hidden-tab `visibilitychange`;
- public release.

The v5 phone ending overlap is historical. The current v7 screenshot review and release checks show the scene heading outside the film area.

Credits and media provenance: [CREDITS.md](CREDITS.md). Licence: MIT for software and docs; fonts and media are described in the repository root `THIRD_PARTY_NOTICES.md`.
