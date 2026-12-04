# The Midnight Shelter

**Kiroween 2026 entry, Costume Contest category.** An original Gothic typing card battler for a desktop browser with a physical keyboard. You play the Wayfarer, a painted wizard with a fixed design and voice sent to Kiro Town. Three neighbours (Elias, Tomas and Mara) are bound by the Devil's contracts. Each fight is a hand of three spell cards: pick one, type its incantation exactly. Every typo hurts you and speeds up your rival.

[Play the game](https://kiroween2026.wneoh.com/) · [Watch the public demo](https://youtu.be/iVM5B0O4i-g) · [View the Devpost entry](https://devpost.com/software/the-midnight-shelter)

The game and run instructions are in [midnight-shelter-kiro/](midnight-shelter-kiro/README.md). The final 2:59.5 demo, captions and review notes are in [deliverables/demo-v7/](deliverables/demo-v7/README.md). Use Git LFS to fetch the two MP4 masters when cloning.

![The journey map: a painted wizard token on the path between the four rivals' places](evidence/midnight-shelter-rebuild/screenshots/v5-map-1280x720.png)
![A fight in progress: the selected spell "Phantasmagorical Fall" with its incantation, the first letters typed in the typing field, the player's wizard facing Grinwick the clown across the spell lane, Spirit bars and accuracy shown](evidence/midnight-shelter-rebuild/screenshots/layout-1280x720-battle-cast.png)

*Automated desktop captures (1280×720) from the project's Chrome QA runs, not hand-made mockups: the journey map (top) and typing a selected spell in combat (bottom). QA can refresh these files; they are not edited.*

## Run it (desktop, about two minutes)

Needs Node 22.18 or newer and a desktop browser (tested in Chrome only).

```sh
cd midnight-shelter-kiro
npm ci          # installs dependencies into midnight-shelter-kiro/node_modules only
npm run build   # typecheck + production bundle in midnight-shelter-kiro/dist/
npm start       # http://127.0.0.1:4182/  (PORT=4190 npm start to change the port)
```

Open http://127.0.0.1:4182/. Sound starts after your first eligible interaction. Use Settings to adjust or turn it off.

You can also run the same steps from the repository root using the launcher.

```sh
npm run install:game   # npm ci inside midnight-shelter-kiro/
npm run build
npm start
```

Other root commands: `npm run typecheck`, `npm test` (game tests, then the launcher and hook tests), `npm run qa` (Chrome suites; needs the production server running, see below), `npm run verify:media`, `npm run verify:provenance`, `npm run dev`. Extra arguments go after `--`, for example `npm run qa -- --only duel`. Arguments are passed to npm without a shell.

QA: start the production server, then `MS_BASE=http://127.0.0.1:4182 npm run qa` (33 Chrome entries, one at a time, roughly 15 minutes or more). Chrome must be installed; Playwright drives it and downloads no browser.

## How to play

| Mode | What it is |
|---|---|
| **Story** (Play / Continue) | Four chapters on a journey map: Grinwick the Quill Clown, the Pallbearer, the Black Veil, then the Devil. First use starts with opening films, a story introduction and 14 skippable training lessons. |
| **Practice** | Any rival, any speed (10 to 150 words per minute), real damage, no wins recorded. |
| **Private duel** | Two people, two browser windows (or two machines, see [DEPLOYMENT.md](DEPLOYMENT.md)). One makes a room and shares a 6-character code. A server runs the match. |

Controls (physical keyboard):

- **1 / 2 / 3**: pick a spell card (or tap it). **Type** the incantation exactly. **Space** links words, **Backspace** fixes a mistake (a mistake blocks the rest until fixed).
- **Shift+Enter**: Soulfire (ultimate) when its meter is full. **Enter**: confirm a prompt, or peek at a memory word again while it is hidden (costs Spirit in Story, free in Practice). **Esc**: pause or leave during a fight, and skip a film or cutscene (after a short input guard).
- Curse pads and some buttons also work by click or tap. Typing needs a physical keyboard: the game is intended for desktop, and phones are not a supported way to play (the layout is only checked not to overflow at phone width).

What is in a fight: curses to defend, memory words shown for a short time and typed from memory (shorter at harder rivals), a word jinx that rewrites an unfinished word, spell clashes in the lane, and a typed final seal. There is no accuracy gate on the final seal, and there is no overall Story timer.

Accessibility and comfort options (Settings): sound on/off with master, music, effects and voice volume; mute; motion follows your system, or force reduced or full motion; typo assist (shows a Backspace cue); hints can be shown again. Text stays complete with sound and video off. Story scenes include on-screen text and playback controls.

## Actual limits

- Desktop with a physical keyboard. Not a mobile typing game.
- Browser testing is Chrome only (automation). No Safari, Firefox, screen reader or physical phone testing.
- No human playtest, comprehension study or listening review has been done. Bot simulations tune balance only; they say nothing about human skill.
- Private duels have local browser coverage and a two-client smoke test through the public HTTPS deployment. [Duel setup](midnight-shelter-kiro/DUELS.md).
- The game talks only to its own server (same-origin page and `/ws` duel socket). It has no accounts, analytics or runtime AI. Player settings and story progress stay in the browser.
- Public app hosting and the YouTube video are tracked in the [submission checklist](SUBMISSION_CHECKLIST.md).

## Verified locally (v7 candidate 2)

The saved [v7 release report](evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md) records 585 passing Node tests, 301 verified media files and 1,369 passing Chrome checks across 33 entries. Chrome acceptance combines the aggregate run with a corrected Practice rerun on identical production bytes.

## Judge's map

| Looking for | Go to |
|---|---|
| Devpost text, category and criteria mapping, judge test steps | [SUBMISSION.md](SUBMISSION.md) |
| How Kiro built the game, with specs, steering, hook and session logs | [KIRO_USAGE.md](KIRO_USAGE.md), [.kiro/](.kiro/README.md) |
| Demo video script | [DEMO_SCRIPT.md](DEMO_SCRIPT.md) |
| What is done and what the owner still must do | [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md) |
| Hosting one instance for judging | [DEPLOYMENT.md](DEPLOYMENT.md), [midnight-shelter-kiro/DUELS.md](midnight-shelter-kiro/DUELS.md) |
| Licence, third-party and generated-media terms | [LICENSE](LICENSE) (MIT, software), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), [midnight-shelter-kiro/CREDITS.md](midnight-shelter-kiro/CREDITS.md) |
| Evidence and verification records | [v7 release verification](evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md), [submission records](evidence/midnight-shelter-rebuild/submission/) |
| Stop hook explanation | [docs/MIDNIGHT_SHELTER_HOOK.md](docs/MIDNIGHT_SHELTER_HOOK.md) |
