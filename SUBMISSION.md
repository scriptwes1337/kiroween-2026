# The Midnight Shelter: Devpost submission text

**Submitted to Kiroween 2026.** [View the Devpost entry](https://devpost.com/software/the-midnight-shelter). The [v7 revised edit](deliverables/demo-v7/README.md) has a [feedback record](deliverables/demo-v7/FEEDBACK_RECORD.md). The [submission/store readiness report](deliverables/audit/RELEASE_READINESS.md) retains the external blockers.

[Play the game](https://kiroween2026.wneoh.com/) · [Watch the demo](https://youtu.be/iVM5B0O4i-g) · [Browse the source](https://github.com/scriptwes1337/kiroween-2026) · [Check submission status](SUBMISSION_CHECKLIST.md).

**Category:** Costume Contest. **Platform:** desktop web browser with a physical keyboard (Chrome tested). **Licence:** MIT for the software ([LICENSE](LICENSE)); generated media and text have separate terms ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

---

## Project name
The Midnight Shelter

## Elevator pitch
A Gothic typing card battler where every word you type is a spell, every typo hurts, and you free three cursed neighbours from the Devil's ledger.

## Inspiration
Typing games usually reward speed alone and look like worksheets. I wanted one where accuracy is the drama: a fight you win by typing a spell exactly, while a rival (and your own mistakes) push back. The haunted-town setting made the costume literal: the interface is the monster, the cards, the rival's portrait and the journey map carry the story.

## Audience and problem
People who like card games, horror-lite stories or keyboard play, and who want something short on a desktop. The practical problem it explores: making typing practice something you choose to repeat, with difficulty that is visible (rival pace, shorter memory windows) rather than a score at the end. It is a game, not a typing course, and it makes no claim about improving typing skill.

## What it does
- **Story:** four chapters on an animated journey map against Grinwick, the Pallbearer, the Black Veil and the Devil, with painted portraits, cinematics, voiced lines and a finisher film per boss.
- **A fight:** draw three spell cards, pick one, type it exactly. Curses must be defended, memory words are shown briefly then typed from memory (shorter and harder at each rival), a word jinx rewrites an unfinished word, opposing spells clash by strength, and a final seal ends the fight. Typos cost Spirit and speed up the rival.
- **The Wayfarer:** one fixed painted wizard and voice, with opening films, guided training, casting poses, Soulfire and seal-break films. Four complete Story rivals lead from the carnival to the clock tower.
- **Practice** against any rival at 10 to 150 words per minute. **Private duel** between two players through a server-authoritative room code.
- **Accessibility options:** sound toggle and volume controls, reduced-motion setting, typo assist, complete text without sound or video, keyboard focus and 44 px targets.

## How we built it
- React 19 and TypeScript, bundled with Vite. A **pure, seeded game engine** (no DOM, clock or randomness) runs Story, Practice and Training in the browser and the **authoritative duel on a small Node server** (`ws`, frames validated, same-origin only).
- Kiro CLI planned the initial rebuild with requirements, design and ordered tasks before implementation, then wrote the code, tests and QA scripts in coordinated sessions. Later addenda tracked changes and ownership; v3 planning overlapped some implementation, as documented in [KIRO_USAGE.md](KIRO_USAGE.md). Steering held the rules (media immutable, engine pure, evidence honesty). A Stop hook reports typecheck and focused engine tests after turns.
- Media: MiniMax Design for music, voices, laughs and silent video; the built-in image generator for stills and portraits; deterministic SVG/CSS for the wizard, cards and effects. Provenance and hash manifests for every media file are in the repository ([CREDITS.md](midnight-shelter-kiro/CREDITS.md)).
- Tested with Node's test runner (engine, flow, storage, input, content, media, audio, protocol, server) and sequential Playwright-driven Chrome checks. The saved v7 candidate-2 verification reports **585 of 585 Node tests**, **301 media files** hash-verified, and **33 of 33 Chrome entries / 1,369 passing checks** when combining aggregate run 2 with the corrected Practice rerun. These were not one uninterrupted green aggregate; the [v7 report](evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md) preserves the failures and exact candidate fingerprints.

## Challenges
- **Typing is hard to test.** A software keyboard bot (fixed speed, seeded mistakes) drives Story and duels. It proves the flows work, not that the game is fair to humans.
- **Layout under pressure.** A phone-width duel page was 906 px wide because one hint refused to wrap; laptop card titles were clipped by 1 px. Browser measurement suites caught both and they were fixed.
- **Duel rules.** When one side's ward is broken it may not start new spells; the rule needed a lockout, a mutation check on the test, and a recast path for a countered seal.
- **Keeping generated media honest.** 301 shipped media files needed hash manifests so later work could not silently change them.

## Accomplishments
- A complete story run end to end (four chapters, wins and losses with retry, endings) plus practice and a real two-browser duel, checked by automated Chrome runs; the exact v7 results and rerun caveat are linked above.
- A server-authoritative duel with origin and host checks, rate limits and a container recipe.
- An evidence trail: saved Kiro session logs, diagnoses and preserved failed runs are kept in the repository, not just the passes.

## What we learned
Writing the rules down first (specs and steering) made the later changes cheap: removing the seal accuracy gate, adding per-chapter memory and adding the journey map were each small, tested edits against stable requirement IDs. Automated browser checks catch layout and flow bugs; they do not replace people playing.

## What's next
The next pass will focus on first-time player feedback, browser and accessibility coverage, and multiplayer testing across different networks.

---

## Criterion mapping

Official judging criteria, equally weighted at 20% each, from the [official rules](https://kiroween.devpost.com/rules) (read 2026-12-04; see the page for the exact wording). The table points to our evidence and states its limits. It claims no score.

| Criterion (20% each) | Our evidence | Honest limits |
|---|---|---|
| **Potential Impact** | A desktop game for people who like card and horror-lite games and want typing to be the drama. Difficulty is legible (rival pace, shorter memory windows), accessibility options exist (sound toggle and volume controls, reduced motion, typo assist, text complete without sound or video, keyboard focus, 44 px targets). Try it: the [guide](#judge-testing-guide-about-5-minutes). | No human playtest or accessibility study; no screen-reader testing; no claim that it improves typing. Desktop keyboard only. |
| **Technological Implementation** | Kiro CLI wrote specs first, then code, tests and browser checks; steering files hold the rules; a Stop hook reports typecheck and focused-test results after each turn (firing observed independently); a pure seeded engine is shared by the browser and a server-authoritative duel. See [KIRO_USAGE.md](KIRO_USAGE.md), [.kiro/](.kiro/README.md), session logs in `evidence/midnight-shelter-rebuild/`. | Codex observed the Stop hook firing in isolated Kiro CLI sessions and in the live workspace. [Hook observation](evidence/midnight-shelter-rebuild/submission/hook-verification.md). |
| **Design** | One coherent Gothic product: title, opening, guided training, films, briefing, fight, result, journey map, practice, duel, credits. Cards, portraits, curse pads and map are the gameplay, not decoration. Layout checked at laptop and phone widths by browser measurement. | Chrome only; no human visual or listening review; generated art and voices are unreviewed by listeners. |
| **Innovation / Idea** | Typed-spell combat with clashing spells, curses, memory words, a word jinx and an exact typed seal, combined with a fixed painted hero and a travelling map. Original characters and story. | Typing games and card battlers both exist; the novelty is the combination, not a new genre. |
| **Presentation** | [DEMO_SCRIPT.md](DEMO_SCRIPT.md): a story opening, combat mechanics, all four boss wins and victory excerpts, a short duel and Kiro proof in under 3 minutes, plus this text and the [README](README.md). | The [public demo](https://youtu.be/iVM5B0O4i-g) labels automated input and editorial dialogue. |

Deadline: December 4, 2026 14:00 PST = December 5, 2026 06:00 Asia/Singapore. Judging ends January 29, 2027, and the app must stay free and testable until then.

## Judge testing guide (about 5 minutes)

1. [Open the game](https://kiroween2026.wneoh.com/) in desktop Chrome with a physical keyboard.
2. Press **Play game**. The fixed Wayfarer enters the opening, story and guided training, then the map. Use the visible Skip controls if you want to get to combat quickly.
3. In the briefing press **Begin**. In the fight press **1**, **2** or **3**, and type the spell shown. Fix a typo with **Backspace**. When the Soulfire meter is full press **Shift+Enter**.
4. For a fast look at the later bosses use **Practice** and choose any rival.
5. **Private duel:** open a second browser window, **Create a room** in one, enter the 6-character code in the other, both **Ready**. You can use two browsers or devices on the public site.
6. Turn on **Reduce motion** and **Typo assist** in Settings to see the accessibility options. Sound starts after the first eligible interaction and can be adjusted in Settings.

Tested in desktop Chrome with a physical keyboard. A two-client smoke test verified room creation, ready-up and match snapshots on the public deployment.

## Selected bonus entries

Best Student Project for Costume Contest, [Social Blitz](https://lnkd.in/p/g6H7YgDB), [Bonus Blog](https://www.linkedin.com/pulse/every-word-spell-building-midnight-shelter-kiro-wellesley-neoh--iauuc), and automatic Best Demo consideration. See the [submission pack](deliverables/submission/README.md).
