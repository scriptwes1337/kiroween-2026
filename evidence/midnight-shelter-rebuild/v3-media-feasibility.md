# v3-media QA: feasibility and contract (Kiro CLI, QA/audio session)

**READY to run. NOT run yet.** It passes `node --check qa/v3-media.mjs`; it has not been run in a browser.
- **Command:** `MS_BASE=http://127.0.0.1:4182 node qa/v3-media.mjs`
- **Result name:** `v3-media`. A fresh `qa/results/v3-media.json` is written by `Checks.save`.
- **Budget:** `new Checks('v3-media', 240000)` (240 s, raised by `QA_MAX_MS` if larger). For a run-all entry: watchdog 240 000 ms, hard kill 245 000 ms.

## Selectors (the UI contract, checked in `WizardScreen.tsx`)

| Control | Selector | Check after click |
|---|---|---|
| Painted mode | `[data-screen-name=wizard] button[role=radio][data-mode="painted"]` | section `[data-screen-name=wizard][data-avatar-mode]` = `painted` |
| Portrait | `[data-screen-name=wizard] [data-group=portrait] button[role=radio][data-portrait="<id>"]` | `aria-checked="true"` |
| Save | `[data-action=wizard-continue]` ("Save and return") | |
| Battle actor | `[data-role=you] [data-avatar]` | `data-avatar`, `data-portrait`, `data-stress`, `img.currentSrc` |

If a control is missing, the check fails with the selector in its detail. Nothing falls back to a guess.

## Why four battles are enough
There are four Practice battles (ember/Grinwick, rowan/Pallbearer, ash/Black Veil, morrow/Devil) at 20 WPM:
- Each covers one portrait's normal and panic image and one boss family's attack and hit.
- The shared `player-attack` and `player-hit` are heard in all four.
- So the 4 battles reach all **10 effect files**, checked at the actual `AudioBufferSourceNode.start()`. A URL tracer maps each started buffer to the file it was fetched from.

## Timeline per battle (engine facts)
- Rival pressure is 20/60 word/s.
- `castWords` is 5 (4 for the Black Veil). The first rival launch is therefore at 15 s (12 s), and the next at 30 s (24 s).
- Every first slot in the attack plans is `damage`, and no hint fires for an idle player before that.
- **Order in each battle:**
  1. The rival launches: `<boss>-attack` plus the bark, and no hit sound.
  2. It arrives at 2.8 s: Spirit drops and `player-hit` plays. `data-stress=true` with `<id>-stress.webp`, then normal again after about 1 s.
  3. I choose card 1 and type it: `player-attack` plays at launch, and no `<boss>-hit` yet.
  4. It arrives (rival Spirit drops): `<boss>-hit` plays.
- My packet launches about 3–5 s after the rival's first arrival and lands about 2.8 s later, well before the next rival launch, so there is **no clash**.
- My first card is hand round 1, and the next script item is hand round 2, so the battle **never reaches the memory ward**.
- Any hint dialog is closed with its visible "Got it" button and logged.

## Timing method
- `useVirtualClock(page)` (Playwright clock) makes `sleep` jump page time.
- Waits for events step 100 ms of page time, with 25 ms of real time between steps, so audio fetches finish before the controller's 450 ms late-cue guard could drop a cue.
- **Estimated wall time:** about 15–25 s per battle, about 10 s for the decode part, and about 30 s for the controls, giving about 100–140 s against the 240 s budget. This is an estimate, not measured.

## Controls
- **Cooldown:** a fifth battle (Grinwick, 60 WPM preset) has launches at 5 s and 10 s. The check requires two `clown-attack` effect starts 4–7 s apart in page time, with exactly one bark start.
- **Mute:** the master gain goes to 0, and unmute restores it.
- **Sound off then on:** the context closes (`closed >= 1`), and the next `clown-attack` is fetched again, so the cache was dropped.

## Known risks
- The Playwright clock also flows in real time. A very slow machine could let a fetch exceed 450 ms of page time and drop a cue, which would show as a failure, not a pass.
- `seed=11` fixes the hands. If card 1 is a ward, it still launches a damaging packet (damage 7–12).
- Escape opens pause, and Settings in a battle opens pause; the script resumes with the visible Resume button.
- Results depend on the current production build. Run it only after root's fresh build.
