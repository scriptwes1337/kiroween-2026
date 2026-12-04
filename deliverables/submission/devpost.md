# Devpost form copy

Use the sections below in the matching fields on [My projects](https://devpost.com/submit-to/31667-kiroween-2026/manage/submissions). See the [submission pack](README.md) for the link status and separate publication materials.

## Project name

The Midnight Shelter

## Elevator pitch

Every word is a spell. Type to cast, intercept rival spells in midair, and face four haunted neighbours in a Halloween typing RPG.

## Category and platform

- **Category** — Costume Contest
- **Platform** — Desktop web browser, tested in Chrome, with a physical keyboard
- **Built with** — Kiro CLI, TypeScript, React, Vite, Node.js, WebSockets
- **Bonus entries** — Best Student Project for Costume Contest, Social Blitz and Bonus Blog. Eligible entries are considered for Best Demo automatically.

## Project story

I built The Midnight Shelter for people who enjoy card battlers and want a reason to care about every keystroke. You play the Wayfarer, a wizard sent to Kiro Town after the Devil traps three neighbours in the bargains they made to protect their families. To bring them home, you must face four rivals and type the seals that break their contracts.

Each fight gives you three spell cards. Choose a card and type its incantation to cast it. Spells cross the battlefield and clash by strength. A typo costs Spirit, your health, and helps the rival cast sooner. Curses interrupt your rhythm, memory wards hide the word you need, and a jinx can rewrite the rest of a word while you type. When a rival's ward breaks, type the final seal and land it to win.

The haunted interface carries the rules. The journey map follows the town's story, the spell lane shows which attacks are about to collide, and the portraits and films show the neighbours behind the monsters. Story mode introduces the mechanics through 14 skippable lessons. Practice lets you pick a rival and typing pace. Private duels let two players share a room code and face each other using the same combat rules.

## How I used Kiro

I used Kiro CLI to plan and implement the game, tests, and browser QA. I started the rebuild with requirements, a design, and ordered tasks. The specs spelled out observable events, such as when a spell launches, what a typo costs, and when a final seal wins. That gave Kiro something concrete to test when the rules changed. For example, I removed the seal's accuracy threshold while retaining exact typing, typo penalties, and the requirement that the seal actually land.

The two steering rules that mattered most were keeping the shared combat engine deterministic and keeping shipped media byte-identical. The browser uses the same engine as the authoritative duel server. Media additions go under new paths with checksums, letting me verify the cinematics, voices, and art independently from the code. A Stop hook reports typecheck and four focused engine test files after Kiro turns. Its firing was observed on both a passing fixture and a deliberate failure.

The saved v7 candidate-2 report covers 585 passing Node tests and 301 hash-verified media files. The 1,369 passing automated Chrome checks combine the main run and a corrected Practice rerun on the same production bundle. Codex coordinated and reviewed development and edited the demo. MiniMax Design generated music, voices, and films. The built-in image generator generated the painted stills.

Evidence: [Kiro write-up](https://github.com/scriptwes1337/kiroween-2026/blob/main/KIRO_USAGE.md) · [Specs, steering and hook](https://github.com/scriptwes1337/kiroween-2026/tree/main/.kiro) · [v7 verification](https://github.com/scriptwes1337/kiroween-2026/blob/main/evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md) · [Tutorial update checks](https://github.com/scriptwes1337/kiroween-2026/blob/main/evidence/midnight-shelter-rebuild/v7/tutorial-navigation-verification.md).

## Judge testing instructions

Open the app in desktop Chrome with a physical keyboard. No login is required. Choose **Play game** for the story and training, or **Practice** to jump into a fight. Press **1**, **2**, or **3**, type the displayed spell exactly, and use **Backspace** to correct errors. When Soulfire is charged, press **Shift+Enter**. For a private duel, open the same app in a second window, share the room code, and ready both players. Use the title screen or Settings to adjust sound.

## URL fields

| Field | Value |
|---|---|
| Source code | [github.com/scriptwes1337/kiroween-2026](https://github.com/scriptwes1337/kiroween-2026) |
| Working application | [Play The Midnight Shelter](https://kiroween2026.wneoh.com/) |
| Demo video | [Watch the public demo](https://youtu.be/iVM5B0O4i-g) |
| Social Blitz | [LinkedIn Social Blitz post](https://lnkd.in/p/g6H7YgDB) |
| Bonus Blog | [LinkedIn Bonus Blog article](https://www.linkedin.com/pulse/every-word-spell-building-midnight-shelter-kiro-wellesley-neoh--iauuc) |

Use the [gallery images](gallery/README.md) for the project gallery and complete the [student fields](student-entry.md) in Devpost. Check the entrant's own development dates and any disclosure of pre-existing work before submission. The rebuild retained authored game content and media from an earlier iteration. The dates and provenance determine whether a pre-existing-work disclosure applies.
