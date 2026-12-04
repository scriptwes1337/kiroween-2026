# Diagnosis: counters and privacy in `raw/final-r6-affected.txt` (read-only, Kiro CLI QA/audio session)

I ran nothing and changed no code. **Proven** means shown by the r6 log together with the current source lines. **Inferred** means consistent with them but not reproduced.

File times:

| File | Time |
|---|---|
| `final-r6-affected.txt` | 20:23:38 |
| `qa/counters.mjs`, `qa/privacy.mjs` | edited by root at 20:25:30 |
| `final-r8-affected.txt` | 20:26:15 |

---

## 1. privacy, check E: wrong room code reads `text="Connecting…"`

**Verdict: HARNESS (read too early). Already corrected in the current script.**

- **Proven:** `DuelSlot.tsx:239` renders `{st.busy ? 'Connecting…' : st.error}` into the same `[data-duel-error]` element (`role="alert"`). The r6 script waited for any non-empty text, so it captured the busy text before the server answered.
- **Current script** (`privacy.mjs:252-257`): uses a wrong code of the real 6-character length, and waits until the text is non-empty and not `Connecting…`.
- **r8 result:** `PASS E: … ("No room has that code. Check it with your friend.")`.

## 2. privacy: `locator('[data-action=duel-leave]').click` timeout ("visible, enabled and stable … done scrolling", then timeout)

**Verdict: HARNESS (it clicks a button behind a modal). NOT yet corrected: still present at `privacy.mjs:280-282`.**

- **Proven:**
  - `DuelSlot.tsx:404`: in the duel battle, Escape already opens the leave confirmation (`setLeaveOpen(true)`).
  - `DuelSlot.tsx:490`: that is a modal `<Dialog id="duel-leave">`.
  - The script presses `Escape` and then clicks the page's `Leave duel` button (`:486`). That button is now under the modal's inert background, so Playwright's pointer check never succeeds and the click times out after 10 s.
- **The app is correct.** Escape opening a confirmation matches REQ-FLW-07 and the Story pause behaviour.
- **Smallest correction (keeps the assertions):** after `Escape`, wait for `dialog[open][data-dialog=duel-leave]` and click `[data-action=duel-leave-confirm]`. Alternatively, drop the `Escape` and click `duel-leave` then `duel-leave-confirm`. Do not use `force: true`.
- **r8 status:** the privacy section in `final-r8-affected.txt` stops after `PASS E` (the file was copied mid-run). The current outcome is therefore **unknown**, and on the current source this step is expected to fail again.

---

## 3. counters, part C: `ended=timeout`, the final seal is never reached (and the 4 checks that follow from it)

**Verdict: HARNESS (bot state hand-over). Corrected by root at 20:25:30; r8 passes 20/0 in 7.4 s.**

- **Proven:**
  - In r6, part B passed in the same Practice battle. That battle's script is hand, hand, **memory** (`modes.ts STORY_SCRIPT`), so the memory ward begins when B's card launches.
  - The bot's `playBattle` (`qa/lib/bot.mjs`, unchanged since 18:33) learns the memory word only while it observes `memory-study` (`memWord` starts as `''`).
  - In `memory-hidden` it types `memWord[typed.length]`. With an empty word it presses nothing and keeps looping until `maxMs: 40000`, which is the `ended=timeout` in the log.
- **Inferred:** the r6 `counterRound` started the ward (Enter at `memory-ready`) but did not finish it. Part C's `playBattle` therefore entered at `memory-study` or `memory-hidden` without the word.
- **Current fix:** the current `counterRound` (`counters.mjs:47-75`) reads the word shown during `memory-study` and finishes the ward with real keys before returning.
- **Optional hardening (UI-owned bot):**
  - In `playBattle`, read `s.mem.word` whenever it is visible.
  - Fail fast with `ended: 'memory-word-unknown'` instead of idling to the timeout.

---

## Summary for root

| Item | Cause | Status on current source |
|---|---|---|
| privacy E "Connecting…" | harness: read the busy text | fixed (r8 PASS) |
| privacy `duel-leave` click timeout | harness: Escape opened a modal, then it clicked the button behind it | **open:** change to `duel-leave-confirm` after Escape |
| counters C timeout | harness: memory ward left unfinished between parts | fixed (r8 20/0) |

No app defect was found in these two scripts.
