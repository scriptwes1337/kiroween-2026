# Every word is a spell: building The Midnight Shelter with Kiro CLI

*This post is written as part of the Kiroween 2026 hackathon. It accompanies my solo student entry in the Costume Contest category.*

**Working draft.** The final [Bonus Blog article](https://www.linkedin.com/pulse/every-word-spell-building-midnight-shelter-kiro-wellesley-neoh--iauuc) is on LinkedIn.

A typo is usually a small interruption. In The Midnight Shelter, it is an opening for the enemy.

The game is a Gothic typing card battler. You play the Wayfarer, a wizard sent to a town that has forgotten dawn. Three neighbours tried to save the people they loved. The Devil turned their promises into contracts, and their contracts into cages. To bring them home, you have to fight through four rivals and write their true names back.

Play: https://kiroween2026.wneoh.com/

Watch the demo: https://youtu.be/iVM5B0O4i-g

Source and development evidence: [The Midnight Shelter on GitHub](https://github.com/scriptwes1337/kiroween-2026)

## Making typing the action

I wanted a typing game that gives each sentence a purpose. A hand of three spell cards creates a decision before the first keypress. Stronger spells demand more typing, while the rival keeps casting. Completed spells travel across a lane and clash by strength. A mistake costs Spirit and advances the rival, so Backspace becomes part of recovering under pressure.

The fight changes as it goes. Ink, bones, mirror, swarm and storm curses interrupt the usual rhythm. Memory wards reveal a word, hide it and ask you to type it back. A word jinx can rewrite an unfinished word. Soulfire gives you a powerful answer to incoming spells, but you have to earn its charge.

The last action is not a victory button. When a rival's ward breaks, you type a final seal. It must travel across the lane and arrive before the contract breaks. There is no overall Story countdown or final-seal accuracy threshold; the challenge is in the actions happening in front of you.

The story is about rescuing the people beneath the monsters. Elias was a carnival performer. Tomas was a father looking for his daughter. Mara was a librarian trying to shelter her neighbours. The portraits, contracts, lanterns, map and victory films carry that idea through the interface. That is why Costume Contest fits: the haunted presentation explains the game's rules and stakes.

## What Kiro actually did

Kiro CLI implemented the rebuilt game's code, tests and browser QA scripts. Codex helped coordinate and review that work. MiniMax Design made music, voices and films, while the built-in image generator made the painted stills and portraits. Those are separate contributions, and the repository credits them separately.

The initial rebuild began with requirements, a design and ordered tasks. Instead of asking for an undefined “typing battle,” the specs described observable outcomes: when a spell launches, how a typo changes Spirit and enemy pressure, how a curse is defended, and when a final seal wins. Later waves added requirement IDs and acceptance checks for the changes.

This was not a perfectly linear process. Some later planning overlapped implementation; the Kiro write-up records that. The useful part was having a shared set of rules to return to when a feature changed. Removing the old seal accuracy gate, for example, had a requirement, implementation and focused test evidence rather than a vague request to make the fight easier.

## Steering kept the project consistent

The steering document protected a few decisions that would be expensive to rediscover in every session. The shared engine stays pure: no DOM, wall clock or unseeded randomness. Existing media stays byte-identical, with additive assets under new paths and hash manifests. Typed text is not persisted. One blocking overlay appears at a time. Evidence must preserve failures and distinguish automated checks from people playing.

The same engine runs in the browser and on the authoritative private-duel server. That keeps the rules consistent between Story, Practice, Training and multiplayer, even though their surrounding flows differ.

## A small hook, used for a specific job

The project has one active Midnight Shelter Stop hook. After a Kiro turn, its runner reports typechecking and four focused engine test files. It is a feedback tool, not a release gate, and it does not run every Chrome suite after every edit.

That distinction helped the development process. Small changes could get relevant feedback without repeatedly rebuilding and running the entire game. Broader verification belonged to a frozen release candidate. The runner also refuses to start tests if the expected focused files are missing, avoiding Node's accidental fallback to discovering an entire suite.

The hook's automatic firing was independently observed in both passing and deliberately failing isolated cases, and in a fresh session in the live workspace. The repository includes those records; it does not infer hook success merely from the existence of a configuration file.

## The failures mattered

One layout check exposed a phone-width duel page whose content stretched far beyond the viewport. Another problem hid a successful ultimate counter behind a first-time hint. During demo capture, a real lobby error exposed a profile-to-appearance mismatch that could crash room creation. These are examples of why observable checks matter more than a feature list.

The saved v7 candidate-2 verification reports 585 passing Node tests, media verification across 301 files, and 33 Chrome entries with 1,369 passing checks when combining the aggregate run with the corrected Practice rerun. It was not one uninterrupted green aggregate; the report explains the timing race and preserves the failed runs.

The capture and browser checks use automated input. A later two-client smoke test verified room creation, ready-up and battle snapshots on the public deployment.

## What changed in my approach

My favorite part of Kiro was turning the intended behavior into something concrete before asking it to build. Specs explained the outcome, steering protected the recurring rules, and the hook shortened the feedback loop. The result was a more inspectable process than a chain of disconnected feature prompts.

The next step is to put the game in front of people and listen: which curse is confusing, which instruction arrives too late, and whether each rescue feels earned. For now, the invitation is simple.

Four rivals. One keyboard. Can you type your way to dawn?

---

Development references: [Kiro usage](https://github.com/scriptwes1337/kiroween-2026/blob/main/KIRO_USAGE.md), [specs](https://github.com/scriptwes1337/kiroween-2026/blob/main/.kiro/specs/midnight-shelter-rebuild/requirements.md), [steering](https://github.com/scriptwes1337/kiroween-2026/blob/main/.kiro/steering/midnight-shelter-rebuild.md), [hook observation](https://github.com/scriptwes1337/kiroween-2026/blob/main/evidence/midnight-shelter-rebuild/submission/hook-verification.md), [v7 verification](https://github.com/scriptwes1337/kiroween-2026/blob/main/evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md), [media credits](https://github.com/scriptwes1337/kiroween-2026/blob/main/midnight-shelter-kiro/CREDITS.md).
