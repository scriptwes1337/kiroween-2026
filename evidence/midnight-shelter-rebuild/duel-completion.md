# Private duel completion (T14 server and protocol, T15 duel UI and two-browser e2e)

All code and tests in this record were written by Kiro CLI. Written files: `server/duels.ts`, `server/index.ts` (attach and `MS_DIST`), `src/shared/protocol.ts`, `src/screens/DuelSlot.tsx` and `.module.css`, `tests/server.test.ts`, `tests/server-protocol.test.ts`, `qa/duel.mjs`. No engine, spec, package, root index or other worker file was edited. Nothing was committed, published or deployed.

## What was built

- **Server** (`attachDuels(httpServer, options) -> { close, roomCount, clientCount, tick, stats, inspect }`). Upgrade at `/ws`, runs the shared engine with `duelConfig` and two human sides. Server assigns side `a` (host) and `b` (guest), the seed (never sent), timing and the result. Intents are applied in arrival order after the engine is caught up to the injected clock, so simultaneous packets, double ready and final arrival are decided by the engine and by processing order only.
- **Protocol** (`src/shared/protocol.ts`). Client: `create{name,look}`, `join{code,name,look}`, `ready{on}`, `intent{seq,kind,key|n}` (`key`, `choose`, `peek`, `ultimate`, `confirm`), `leave`. Server: `room`, `start`, `snap` (20 Hz), `end`, `closed`, `error`. Exact-field validation, 2048-byte frames (ws `maxPayload` plus a parser check), keys limited to printable ASCII, Backspace and arrows, strictly increasing `seq`.
- **Limits**: token bucket per connection (burst 80, 40/s, all frames), 12 malformed frames close the connection, 6 wrong room codes close it, 50 rooms, 120 clients, 10 minute idle expiry, heartbeat drop, 5 s catch-up cap, Origin must match the page host (or be in `allowedOrigins`; no Origin is allowed for non-browser clients).
- **Client** (`DuelSlot.tsx`): menu, create or join, lobby with Ready, countdown, battle (reuses the shared battle components through `toBattle(snapshot)`), result with stats and rematch, closed state. `DuelTransport` is the typed WebSocket client (no reconnect). Esc and the Leave button open a dialog that does not pause the match. A blurred window shows "You are away. The duel keeps running."
- **Integration**: `server/index.ts` calls `attachDuels(server)` and closes it on SIGINT/SIGTERM. `MS_DIST=<dir>` serves a different build (used for QA so `dist/` and the shared port 4182 were never touched). The `DuelSlot` export name is unchanged, so `App.tsx` needed no edit.

## Commands and real results (raw output in `raw/`)

| Command | Result | Raw file |
|---|---|---|
| `node --experimental-strip-types --test tests/server-protocol.test.ts tests/server.test.ts` | 61 tests, 61 pass (13 in the protocol file, 48 in the server file) | `server-node-tests.txt` |
| `npx tsc --noEmit` | exit 0, no output | `server-typecheck.txt` |
| `npm test` | 326 pass, 0 fail (the earlier 194 engine tests plus the rest of the suite, plus these 61) | `server-npm-test.txt` |
| `node scripts/check-provenance.mjs` | ok | `server-provenance.txt` |
| `npx vite build --outDir /tmp/ms-duel-dist` (temporary build, deleted afterwards) | exit 0 | `server-build-tmp.txt` |
| `MS_BASE=<ephemeral port> node qa/duel.mjs` (two separate Chrome contexts, a third for the full-room check) | 44 passed, 0 failed | `server-duel-qa.txt`, `qa/results/duel.json`, `screenshots/duel-*.png` |

The Chrome run used an extra server process on an ephemeral port (`PORT=0 MS_DIST=/tmp/ms-duel-dist`), stopped afterwards. The `base` recorded in `qa/results/duel.json` contains stray newlines from my shell capture of the port; the requests went to that port and succeeded.

## What the tests cover

Server (real `ws` clients, ephemeral port, injected clock): room code format, join, wrong code, malformed code, full room, one room per connection, ready and double ready, countdown, refused actions during the countdown, packets are not instant and damage is server-applied, typo cost and opponent Soulfire, strength clash with exact difference, curse answered from the defender's own snapshot, unanswered curse timeout (−8), word jinx (telegraph then rewrite, attacker sees "jinx working"), Soulfire from the rival's typos (cut-in, clears the lane, lands 25), full finish (ward break, final seal, 94% gate, result to both, late actions ignored, no battle retained), rematch, no pause, catch-up cap, determinism for equal seed and intents, disconnect, leave in countdown and lobby, idle expiry in lobby and match, heartbeat, privacy of frames, cleanup (`close()` removes the upgrade handler, the timer, rooms and clients), real 20 Hz timer. Hostile input: broken JSON, unknown types, extra fields (side, hp), bad keys, oversize frames (close 1009), exact-limit frames, binary frames, strike limit, stale seq, rate-limit with recovery and flood close, 200 WPM-with-corrections sustained without a limit, 50-key burst, Origin allow and refuse, maxRooms and maxClients.

Chrome (`qa/duel.mjs`): lobby, wrong code, full room, ready, countdown, no-scroll layout at 1280x720, typo Spirit and Soulfire, simultaneous cast with CLASH and exact server difference (A cast 12, B cast 6: A 100/88, B 88/100), Soulfire cut-in and landing, ward break with real casts, curse on B answered from the screen, final seal result on both screens, rematch, away banner, Esc dialog that does not pause, leave and browser-closed results, and wire privacy (only create/join/ready/intent/leave, name and look only, no pronouns or bio in 100% of captured frames, no non-origin request, nothing typed in localStorage).

## Review and fixes

A read-only sub-agent (one `general-task-execution` instance; the only sub-agent used, no others were run) reviewed `duels.ts` and `protocol.ts`. Fixed after review: error listener on refused upgrades (crash risk), try/catch around message handling and per-room ticking (one room cannot stop the others), frames ignored on a closing socket, bidi and zero-width characters stripped from names (new test). Failures while developing the tests were test mistakes, not engine faults: JSON-escaped quotes in an assertion, the 5 s catch-up cap used by a 9.5 s pump, a ward card healing the typist, event consumption order, and a heartbeat test whose first clock jump aged both pongs. One server change followed a failing test: field names are no longer echoed in validation errors.

## Not done or not verified

- Not fixed from the review: per-IP join throttling and per-IP room caps, 4-character codes are guessable by repeated reconnects (a guest slot could be taken), idle time counts lobby `ready` toggles, Origin equals Host so DNS rebinding on localhost is not blocked, `dropped` and `strikes` never decay, a match left during the countdown increments `matchesFinished`.
- `vite dev` (port 4182 dev script) has no `/ws` proxy, so duels work only against `npm start`. `vite.config.ts` was not touched.
- Engine contract notes (no engine bug found): in a duel Spirit 0 breaks the ward and opens the final seal; there is no loss by Spirit, which matches design §13.
- Chrome only, headless, one machine, localhost. No Safari, Firefox, phone, screen reader or human duel. Typing speed in QA is bot speed. No sound check. 390 px layout of the duel screens was not measured (`.menu` has a phone rule but it is untested).
- The event strip line sits partly behind the Hand panel in the duel battle screenshot (`duel-4-battle-A.png`); it comes from the shared battle layout and was not adjusted.
- The shared production server on 4182 was not built, restarted or touched. `dist/` was not rebuilt, so the production bundle still holds the old DuelSlot until the owner runs `npm run build`.
- `/tmp/midnight-kiro-rebuild-server.log` was copied byte-for-byte to `kiro-server-partial.txt` (`cmp` equal). It holds only the first tool trace of the interrupted session.

---

# Correction round 2 (integration audit): source frozen, browser acceptance pending

All changes are by Kiro CLI in the same owned files. The shared engine (frozen, exports `canLaunchOrdinary`) and the UI-owned files were not edited. No git, no publication, no `dist/` build, nothing on port 4182, **no new Chrome run in this round** (a root-wide Chrome gate was in force). Nothing was started on the shared ports; the temporary server and build were removed.

## What changed

| Area | Change |
|---|---|
| Broken ward (UI) | `DuelSlot.tsx` shows "Your ward is broken. Defend and wait." (`[data-ward-broken]`) instead of an empty panel, a footer line, and disables the Soulfire button through `canLaunchOrdinary(b, 'a')`. A side that still holds a final-seal task keeps the normal cast panel. Footer button is 44 px (REQ-INP-03). |
| Rate | Default per-connection bucket is now burst 40, 30 frames/s (design maximum). Real 120 WPM (10 keys/s) and 240 WPM with a correction every fifth key (20 frames/s) are never limited; boundaries are tested exactly (40 pass, 41st dropped; +1 s gives 30; sustained 29 frames/s passes, 40 frames/s is limited). |
| Room codes | 6 characters from the 31-letter alphabet (about 887 million), `crypto.randomInt`. Protocol, server, UI placeholder and tests use `ROOM_CODE_LENGTH`. Parsing is ASCII only (review finding: `ß`, `ſ`). |
| Host / DNS rebinding | Every upgrade needs a `Host` that is in `allowedHosts` (default exact `localhost`, `127.0.0.1`, `[::1]`; `MS_ALLOWED_HOSTS=a,b` adds deployment names; entries with port, path or userinfo throw at startup). The Origin must still equal the Host (or be an exact `allowedOrigins` entry, case-folded). |
| Per-address bounds | Per remote address (socket address only, `X-Forwarded-For` is never read; IPv6 grouped by /64): 16 connections, 8 rooms, a shared frame bucket (burst 160, 100/s), and 20 failed joins per minute then a one-minute join block. `perIp: false` turns them off for reverse-proxy deployments. Tracked addresses are forgotten after 60 s idle. |
| Room lifetime | Absolute 2 hour limit (review finding: ready toggles could keep a room alive forever). |
| QA harness (`qa/duel.mjs`) | Global 180 s budget with a 175 s watchdog that records a failing check, closes everything and exits; a single `finish()` runs in every path (all background defenders, contexts, browser); default Playwright timeout 4 s per page; no endless hunts (each phase has a deadline); typing is curse-aware so the defender never types a spell into a curse; the earlier hang came from the leftover background defender loop after an exception. |

## Why the first lockout run failed (captured, not hidden)

`raw/server-duel-qa-failed-lockout-run.txt` (copy of `/tmp/duelqa.txt`): 42 passed, 2 failed. Everything up to the lockout room passed (counter, Soulfire, final, rematch, leave, disconnect, L reached 100 Soulfire). Then "L ward broke" failed and a 30 s locator timeout ended the run; the process then hung. Cause found by reading the script: W's background curse defender and W's own spell typing both pressed keys on the same page, so curse keys went into the spell and spell keys into the curse (extra typos, W lost Spirit and the scene never reached the break), and the exception path skipped the cleanup of that loop. Fixed as above. These fixes are **not yet exercised in Chrome**.

The lockout scenario is now deterministic in structure: phase 1, L (host) casts the cheapest attack cards until Soulfire 100 while W only answers curses and types no spell; phase 2, W alone types (curse first, then its strongest spells) until L's ward breaks; L stays idle. Then L presses 1, 2, 3, letters, Enter, Shift+Enter and clicks the disabled Soulfire button, and the check requires stage still `done`, Soulfire 100, no cut-in, no packet from L, and then W's seal must arrive for a W win. If the break is not reached within 60 s the check fails with the reason; the assertions were not weakened.

## Node WebSocket results (this round)

| Command | Result | Raw file |
|---|---|---|
| `node --experimental-strip-types --test tests/server-protocol.test.ts tests/server.test.ts` | **72 tests, 72 pass, 0 fail** (14 protocol, 58 server) | `raw/server-node-tests.txt` |
| `npx tsc --noEmit` | exit 0, no output | `raw/server-typecheck.txt` |
| `npm test` | **341 tests, 341 pass, 0 fail** | `raw/server-npm-test.txt` |
| `node scripts/check-provenance.mjs` | ok | `raw/server-provenance.txt` |
| `node --check qa/duel.mjs` | syntax ok (the script was **not run** this round) | none |

New or changed Node tests: broken-ward lockout over a real socket (A reaches 100 Soulfire by casting, B breaks A's ward with real damage, A defends a curse, then A's `choose` 1-3, seven keys, `ultimate`, `peek`, `confirm` change nothing: exactly 13 intents ignored by the engine, 0 accepted, Soulfire kept, no cut-in, no packet from A, B's seal resolves with 94% or more accuracy and B wins); rate boundaries; 120/240 WPM with corrections; per-address connection, room, failed-join and shared-frame bounds (spoofed `X-Forwarded-For` is ignored); `perIp:false`; address forgetting; Host allowlist (rebinding with Host and Origin both on an attacker name, wrong Host without Origin, look-alike `localhost.evil.example`, exact loopback names including IPv6 and upper case, deployment hosts); `allowedHosts` validation; absolute room lifetime; `ipKey` grouping; ASCII-only room codes; names stripped of bidi and zero-width controls (confirmed, passing).

I did not run a mutation check on the lockout test: the engine is frozen and not mine to disable, so I cannot show the test fails without the lock. It is only known to pass against the frozen engine.

## Security review

A second read-only sub-agent (one `general-task-execution` instance, no file access beyond reading) found no high findings. Fixed: absolute room lifetime, IPv6 /64 keying, ASCII-only code parsing, case-folded `allowedOrigins`, bare-name check on `allowedHosts`. Not fixed: `dropped` and `strikes` still never decay (a very long, heavily rate-limited session can be closed); the ips map has no hard size cap beyond the /64 keying and 60 s forgetting; behind a reverse proxy the 16-connection default is shared by everyone unless `perIp` is raised or turned off.

## Preserved logs

- `kiro-duel-implementation.txt`: byte copy of `/tmp/midnight-kiro-rebuild-server-resume.log` (`cmp` equal).
- `raw/server-duel-audit-log.txt`: byte copy of `/tmp/midnight-kiro-rebuild-duel-audit.log`.
- `raw/server-duel-qa-failed-lockout-run.txt`: byte copy of the failed run.
- `raw/server-duel-qa.txt` and `screenshots/duel-1..11-*.png` are from the earlier 44/44 run (before this round's changes); they are historical records and do not cover the 6-character code, lockout, 390 px or the 44 px footer.

## Pending browser acceptance (needs the root Chrome token)

One run of `MS_BASE=http://127.0.0.1:<ephemeral> node qa/duel.mjs` against a temporary build (`vite build --outDir /tmp/...`, `MS_DIST`, `PORT=0`), which must show: all earlier checks with 6-character codes; the broken-ward lockout room (panel text, disabled Soulfire, keys change nothing, W's seal wins); 1280x720 layout checks (no region overlap, nothing clipped, event strip and typing field not covered, controls at least 44 px); 390x844 touch layout of menu, lobby, countdown, hand, casting and result (no horizontal overflow, no overlap); total under 180 s. The overlap check reports selectors per failure (`hud/stage/primary/typing/footer` pairs, `clipped` regions with `scrollHeight>clientHeight`, `elementFromPoint` coverage of `[data-event-strip]`, `[data-typing]` and the primary panel). If the shared battle layout still hides the event strip behind the hand, that check **will fail** and the failure belongs to the shared layout, not to a weakened test. No claim is made that any of this passes.

**I request the root Chrome token to run that single acceptance run.** Owned source is frozen until a failure appears.

---

# Prepare only: final-counter to recast acceptance (unrun)

**Status: prepared, NOT run.** No Chrome or any browser was started in this round, no server, no build. Runtime source is frozen and untouched; only `qa/duel.mjs` and evidence changed. `kiro-duel-finish.txt` is a byte copy of `/tmp/midnight-kiro-rebuild-duel-finish.log` (`cmp` equal). `node --check qa/duel.mjs` passes and `tsc --checkJs` finds no undefined identifier; that is the only verification of the script.

## Engine timing the scenario is derived from

`raw/server-recast-engine-timing.ts` and `.txt`: a pure Node run of the real reducers (`createBattle`, `apply`, `step`, `duelConfig`; no mutation of state, only intents and elapsed time) with the same key gaps the browser script uses (A 45 ms per key, B 34 ms per key, 150 ms reaction), seeds 1, 7, 42 and 99, strong cards of 20, 32 and 48 power. Result for all four seeds:

- A reaches exactly 2 Spirit after 49 wrong keys (typo damage 2; wrong keys pile up to 8, so cycles of 8 wrong plus 8 Backspace).
- A completes the strong card (packet in flight, 2.8 s lane time), sees the new hand 100 ms later, chooses a card and presses one more wrong key: Spirit 0 after about 130 ms. The unfinished card fizzles (stage `done`, no hand), the strong packet keeps flying.
- B's seal is open at that moment; typing 35 keys at 34 ms launches it about 1.54 s after A's launch.
- The packets meet about 2.06 s after A's launch (`counter`, `final-countered`: "B's final seal was countered"); A's packet carries on with power minus 5 (43 for a 48-power card) and lands about 2.8 s after launch (`impact`); B is back in stage `final` with nothing typed and types the seal again once the lane is clear; the second seal arrives and B wins.

Why 49 wrong keys and not 40: with 40 wrong keys (A at 20) A would need 10 more wrong keys after launching, about 18 more frames (about 1 s), and B's 35-key seal could then not launch before the packet lands at 2.8 s. At 2 Spirit one wrong key suffices, which leaves about 1.2 s of margin. A "low positive HP" is kept as the scenario's idea; the number is chosen from the timing.

## What `qa/duel.mjs recast` asserts (specific, none weakened)

1. A at 2 Spirit after 49 self-typos with the card repaired; B idle at 100 and in `choose`.
2. A's strong ordinary packet is in flight, with A's ward still intact, before the break.
3. A broke its own ward (Spirit 0, "Your ward is broken. Defend and wait.").
4. **A's existing packet persists after the break** (position strictly increases over 3 or more samples after the break).
5. B's final seal opened only after A's self-break key.
6. B launched its seal under 2.8 s after A's launch (fails honestly if the browser is too slow; the engine run gives 1.54 s).
7. B's own SEAL packet is visibly in flight (stage `seal-flight`).
8. CLASH was shown, B's strip says the seal was countered, B is in stage `final` with nothing typed (visible recast). Screenshot `duel-19-recast-visible-B.png`.
9. The countered packet landed on B for exactly (power − 5) Spirit.
10. B recast once the lane had no foe packet, B won, A lost, reason final seal; B accuracy 100% and 0 mistakes. Screenshot `duel-20-recast-result-B.png`.
11. Per client, at most 30 frames in any one second (timestamps of every sent frame).
Plus: no page errors, same-origin, privacy and frame-shape checks that every mode runs.

## Run contract for root (global 180 s budget)

The single script used to hold every scenario and could not honestly fit 180 s. It now has bounded modes, each with its own budget, watchdog (budget minus 5 s), guaranteed cleanup and exit:

| Command | Budget | Covers |
|---|---|---|
| `node qa/duel.mjs` (= `core`) | 170 s | lobby, wrong code, full room, ready, countdown, typos, clash, Soulfire, finish, rematch, away banner, Esc dialog, leave, disconnect, privacy, 1280x720 layout and 44 px targets (6-character codes) |
| `node qa/duel.mjs lockout` | 120 s | broken-ward loser cannot launch ordinary spells or Soulfire; seal still wins |
| `node qa/duel.mjs recast` | 90 s | this new scenario |
| `node qa/duel.mjs phone` | 60 s | 390x844 touch layout of menu, lobby, countdown, hand, casting, result: no horizontal overflow, no overlap, 44 px |
| `node qa/duel.mjs all` | each mode in its own process | about 7 minutes in total, not one 180 s budget |

Each mode writes its own result: `qa/results/duel.json` (core) or `qa/results/duel-<mode>.json`. **`qa/run-all.mjs` is not mine**: it runs `duel` with a 95 s cap, which only fits the default mode if it is faster than 95 s; I have not measured it and the earlier full run was never timed. Root should either raise that cap to 175 s or add the other three modes as separate entries. I did not edit it.

Exact next command once the root Chrome token is granted (temporary build and server; `dist/` and 4182 untouched):

```sh
cd midnight-shelter-kiro
npx vite build --outDir /tmp/ms-duel-dist --emptyOutDir
PORT=0 MS_DIST=/tmp/ms-duel-dist node --experimental-strip-types server/index.ts   # prints http://127.0.0.1:<port>/
MS_BASE=http://127.0.0.1:<port> node qa/duel.mjs recast      # the new scenario first
MS_BASE=http://127.0.0.1:<port> node qa/duel.mjs lockout
MS_BASE=http://127.0.0.1:<port> node qa/duel.mjs phone
MS_BASE=http://127.0.0.1:<port> node qa/duel.mjs             # core
```

Then stop the temporary server and delete `/tmp/ms-duel-dist`. Known risks, stated so a failure is not read as a surprise: key timing in a real browser can push B's seal launch past 2.8 s (check 6 reports the measured value); the shared battle layout may still hide the event strip behind the hand (the layout checks will fail and name the selectors); the lockout and phone modes have never run. `qa/duel.mjs` is frozen after this preparation.
