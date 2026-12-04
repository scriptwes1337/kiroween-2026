# v7 batch 4: private duel crash fix (corrected candidate for the demo)

Author: Kiro CLI (code, tests, build and browser check). The `index-DeUf7nRN.js` candidate blanks the page on Create room. This candidate fixes that.

## Cause

- **Server:** `server/duels.ts` had `const HERO_LOOK: Look = parseLook(FIXED_HERO) as Look`. `parseLook` strictly rejects unknown keys, and `FIXED_HERO` also carries `name`, `pronouns`, `bio` and `voice`, so the value was `null`. The cast hid that.
- **Effect:** every room and start frame sent `look: null`. The client read `look.avatarMode` and threw a TypeError, and the page went blank.
- **Why the tests passed:** `tests/server.test.ts` computed its expectation the same way, so the test compared null with null and missed the bug.

## Fix

- **Protocol:** `src/shared/protocol.ts` gets `projectLook(record)`. It takes only the `LOOK_KEYS`, then validates them with the unchanged strict `parseLook`. Unknown fields in a client frame are still rejected.
- **Server:** `server/duels.ts` builds `HERO_LOOK` with `projectLook(FIXED_HERO)`, freezes it, and throws at startup if it is null. There is no unsafe cast any more. Seat names stay East and West Wayfarer, and the server still ignores the client's name and look.
- **Client:**
  - `src/screens/DuelSlot.tsx` shows a missing or invalid server look as the fixed hero (`safeWireLook`), so a bad frame can no longer crash the client. The privacy rules are unchanged.
  - Both seats in the duel HUD now show the server's recent pace (`data-pace` a and b). Before, only the typist's own strip showed a pace.
- **Tests:**
  - `tests/server.test.ts` now writes the expected hero look out as a literal. A new `assertHeroLook` checks that the look is non-null, has exactly the `LOOK_KEYS`, passes `parseLook`, and contains no name, pronouns, bio or voice. It is applied to the created room and to the start frame's looks.
  - New unit tests cover `projectLook` and strict rejection, and `safeWireLook` in `tests/server-protocol.test.ts`.

## Candidate

| Item | Value |
|---|---|
| Source tree (sha256 of the sorted file hashes of `src server content index.html package*.json vite.config.* tsconfig.json`) | `4c3b4a90c602dc81d1304fc568478509e1eab0dc88aeb672caa15913eebcfef4` |
| `server/duels.ts` | `6c90c20b57251a97dca423300e97718305315f2017ec9d5272a17357391d0966` |
| `src/shared/protocol.ts` | `944058fb4ac2e1a421dfd786db8894824acf9a7f83702e3029a63a287e6c5f04` |
| `dist/index.html` | `422c94bd9cfd3f47c4e22b1790f0a880da2b55c609690e6b64e316809f12c442` |
| `dist/assets/index-hVTE41r4.js` | `8e9e7b9713ed86f57bdf0c737617fd2e1b17e1f88591c349fa5f867500c9347c` |
| `dist/assets/index-CjJh67MP.css` | `28aa1bcef07db7c5bd58e39121dfc358c7d78c566e74cfc1213d4955e6f9366a` |
| Preview | launchd `local.midnight-shelter-kiro.preview` on 127.0.0.1:4182, restarted (old PID 79163, new PID 2773). The JS and CSS fetched from it byte-match `dist`. |
| Media | `npm run verify:media public dist`: 13 manifests, 301 files listed, every set matches in both `public/` and `dist/`, exit 0 |
| Provenance | `npm run verify:provenance`: ok |

The candidate also contains the other batch-4 source changes made before the crash report. They are listed in `batch4-handoff.md`: the cast-label row, the tutorial instruction column, the hint/counter strip, the neutral defeat film, the Gallery thumbnails, the arenas, and the lane label naming an enemy ultimate.

## Checks run (raw in `raw/b4/`)

- **Server and protocol tests:** `node --experimental-strip-types --test tests/server.test.ts tests/server-protocol.test.ts tests/v7-batch4.test.ts tests/v7-batch3.test.ts tests/ui-strip.test.ts tests/cinematics.test.ts` gave 115 tests, 115 pass, 0 fail (`duelfix-01-server-tests.txt`).
- **Typecheck:** `npx tsc --noEmit` exit 0. The build script also runs it: `npm run build` exit 0 (`duelfix-02-build.txt`).
- **Real browser duel:** `node qa/v7-duel.mjs` against 4182 gave 11 passed, 0 failed (`qa/v7-duel-run1.txt`, `.json`). It uses two fresh Chrome contexts, with no storage or engine injection, and covers:
  - Create room: the room frame is `players[0] = { side: a, name: East Wayfarer, look: { …, avatarMode: painted, portrait: ember }, ready: false }`, saved as `../screenshots/v7b4-duel-room-frame.json`. The lobby renders with no client error.
  - Join, ready and start: both seats carry the fixed hero look and only `look, name, ready, side`. The start frame has the seat names and looks.
  - Pace: 0 for both seats before typing. After about 6 s of real typing, the typist shows 57 WPM on both screens and the idle seat shows 0.
  - Privacy: the opponent snapshot holds only the pace aggregate (`wpm, accuracy, spanSeconds, keys`), with no typed text, bio, voice or settings. The create frame is `{ t, name, look }`.
  - A real sealed ending: the winner sees `duel-won` and the loser `duel-lost`, both playing `/v7/video/defeat-neutral.mp4` with nothing drawn over it. The caption names West Wayfarer.
- **Captures:**
  - `../screenshots/v7b4-30-duel-lobby-host.png`
  - `../screenshots/v7b4-31-duel-battle-host.png`
  - `../screenshots/v7b4-32-duel-won-neutral.png`
  - `../screenshots/v7b4-33-duel-lost-neutral.png`

## Not done here

- The older `qa/duel.mjs` (customization-era assertions) was not run. Its replacement for the current requirements is `qa/v7-duel.mjs`.
- Two browsers on one machine only. No human test, no other device.
- The demo writer's port 4195 and its files were not touched.
