# Tutorial navigation verification

The v7 addendum now supersedes the original tutorial Start and Continue requirements. Kiro CLI implemented the game and QA changes. Codex updated the spec and ran the local production browser checks.

The corrected production build generated `index-DzKKkA3C.js` with SHA-256 `c959f3822e423df3c3e9b47a35b1197aa4c4424e655fceab3f60ac4cfb78b8b4`. Typecheck, production build and 69 focused unit tests passed. The unit tests covered lesson instructions, battle actions, flow and input.

The first build passed 41 story-flow checks. Its broader layout suite passed 167 checks, including tutorial checks at 1280×720, 1366×768 and an emulated 390×844 phone. Practice mode’s word-jinx telegraph measured 1290 px of horizontal content in a 1280 px region. The same Practice check reproduced that measurement against the prior build, `index-B2dZBKql.js`.

The first full walkthrough caught missing inter-lesson acknowledgements and the typing field taking focus from **Start curse challenge**. The corrected build retains the acknowledgement between lessons and keeps keyboard focus on the Start button while a timed drill waits.

On the corrected build, `first-use` passed 27 checks and `v7-layout` passed 15. The full `v7-tutorial` walkthrough completed all 14 lessons and returned to the map, with 100 passing checks and one failing final-lesson assertion. That assertion used a hard-coded screen name where it needed to read the current lesson. Kiro CLI fixed the assertion without changing the production bundle.

A focused rerun used the in-game **Skip step** controls to reach the final lesson, then replayed it on the same bundle. All 13 checks passed. The browser still showed the boss lesson after Enter and opened the map automatically afterward. These were local automated Chrome checks.

## Guided examples and instruction placement

The follow-up moved the panel below the battle status. It added ordered examples for 13 lessons and a live engine-driven typo demonstration for the other lesson. The spec now records both changes. The follow-up was tested in Chrome against the local Vite server. The production bundle fingerprint above applies to the earlier navigation batch.

The first-use check passed 28 checks and `v7-layout` passed 17. The panel was fully visible above the arena for all 14 lessons at 1280×720 and 1366×768, and at an emulated phone viewport of 390×844. The desktop and phone screenshots were inspected for visibility and placement.

The full guided walkthrough played all 14 lessons and returned to the map, with 117 checks passing and one mirror-curse check sampling the prompt too early. After the test was corrected to wait for the live prompt, a focused Chrome replay confirmed the example, the real next-letter prompt, and the automatic advance. The same replay verified that the game types the typo after resuming from pause, waits for the player to press Backspace, keeps the correct prefix, and asks the player to finish from the highlighted letter. The final typecheck and 67 focused unit tests passed.

## Narration and reading time

MiniMax Design generated Warden Rowan’s 14 lesson introductions and five handoff cues using the first opening line as the voice reference. Codex encoded and level-matched the new clips to the existing narration. All 19 packaged clips decoded, and local automated transcription matched the scripts after normalizing punctuation, numbers and the spelling of Soulfire. The final-seal introduction uses only the first complete sentence of its source recording. The [audio manifest](tutorial-voice-assets.sha256) and [recording provenance](tutorial-voice-provenance.json) identify each file and source.

Kiro CLI implemented playback through the existing voice bus, replay, a longer text-based result hold and the Training-only six-second memory reveal and three-second peek. Chrome verified that sound and volume controls apply, pause cancels a playing cue, and starting or skipping a lesson cancels a cue whose audio response was deliberately delayed.

The first-use suite passed 28 checks on the dev server. With Sound on, the layout suite passed 17 checks and confirmed that each of the 14 entry cues starts at 1280×720, 1366×768 and 390×844. Focused play confirmed the Backspace, memory and final-seal cues, the longer reading window and the automatic advance. A separate keyboard check verified that Replay returns focus to **Start curse challenge**, and that Enter starts the drill and stops the narration. The media verifier matched all 320 files across 14 manifests, and the code provenance check passed.

## Sound on by default

The game starts audio after the first eligible interaction and saves an explicit Sound off choice. Typecheck and 179 focused unit tests passed. Chrome passed all 17 default-sound checks and 28 first-use checks. A separate playback check confirmed that Rowan’s opening and tutorial cues start after mouse and keyboard input and that an opt-out survives a reload and applies in both Sound controls.

## Enter and memory recall

On success the tutorial displays a large gold **Enter · Next lesson** action in the instruction panel. Typecheck and 193 focused tests passed. The first-use suite passed all 28 checks. Focused Chrome checks confirmed that a held Enter does not advance, a fresh press advances one lesson, and correct recall completes lesson 11 both after a natural hide without a peek and after an early hide with a peek. The action was fully visible at 1280×720 and 390×844.

## Curtain Call demonstration

Lesson 14 now runs a watch-only demonstration using normal battle inputs. Chrome observed the power-up and Curtain Call windup, the counterspell appearing letter by letter, both spells meeting in the lane and the success message. Pausing kept the typed prefix in place. Enter returned to the map after the demonstration. The introductory clip uses Warden Rowan’s opening voice as its reference, and its checksum is included in the tutorial audio manifest. The media verifier matched 321 files, including all 20 tutorial recordings, and the provenance check passed.

The final typecheck and 79 focused tests passed. The simulation covered the central lane clash at standard speed and the late release at simulated 100, 140 and 170 ms ticks.
