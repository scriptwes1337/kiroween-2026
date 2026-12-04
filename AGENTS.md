# Development workflow

Applies to this repository. The active application is [The Midnight Shelter](midnight-shelter-kiro/README.md). Follow its [Kiro steering](.kiro/steering/midnight-shelter-rebuild.md) for game rules, asset integrity and truthful evidence. The workflow below reflects the owner's approved speed improvements.

## Work in bounded batches

- Use one implementation owner by default. Do not create extra agents, CLI sessions or review rounds for small edits. Respect any existing owners working in this checkout; coordinate once if files overlap.
- At the start of a batch, identify the outcome, files owned, focused checks and completion condition in one short note. Do not create another planning document for a small fix.
- Group related edits, implement them, run the relevant checks, fix failures and review the completed batch once. Finish when its acceptance checks pass.
- Kiro CLI remains the implementer for game code. Give it one bounded implementation task and resume that session only when useful; do not route each wording correction through a new handoff.
- The primary agent may edit documentation, submission text and agent instructions directly. Keep authorship accurate: direct documentation edits do not make the game Codex-written, and direct code edits must never be attributed to Kiro.
- Do not reinstall dependencies unless the lockfile, environment or installation changed. Do not rebuild unchanged source merely to update documentation.

## Choose checks by change

| Change | Development checks |
|---|---|
| Documentation or instructions only | Review accuracy, relative links and whitespace. No game build, unit tests or Chrome run. |
| UI behavior or layout | Typecheck, relevant existing unit tests, and the affected browser routes/viewports. Build once if checking production output. |
| Engine, typing or combat rules | Focused engine tests; add an affected gameplay flow when behavior crosses into the UI. |
| Protocol or server | Relevant protocol/server tests and the affected duel modes. |
| Media integration | Relevant manifests/provenance and affected playback/scene checks. A full release verification checks all shipped media. |
| Dependency, shared architecture or release changes | Broaden checks according to their actual impact; use the full release pass when warranted. |

Run commands from `midnight-shelter-kiro/` unless stated otherwise. Examples:

```sh
# Typing change: run the affected tests, not every game test.
node --experimental-strip-types --test tests/engine-typing.test.ts tests/input.test.ts

# Layout change: against the intended running build, selected suites only.
MS_BASE=http://127.0.0.1:4182 npm run qa -- --only layout,keyboard-focus
```

Chrome suites must run sequentially: concurrent browsers previously caused timing failures. Reuse passing results while the relevant inputs remain unchanged. After a failure, diagnose it, fix it and rerun the affected checks; broaden only for a concrete dependency or unresolved concern. Never weaken an assertion to manufacture a pass.

## Keep the hook lightweight

The [Stop hook](docs/MIDNIGHT_SHELTER_HOOK.md) already reports typechecking and focused tests after code sessions. Do not immediately repeat the same checks manually when their inputs are unchanged and the hook's record passed. A skipped or failed hook is not a pass and the hook is not a release gate.

Prefer direct edits for documentation. If a documentation-only task needs Kiro CLI, set `MS_HOOK_DISABLE=1` for that invocation only; the existing runner records a skipped event. Leave the hook enabled for code work. Do not create a persistent pause marker or change another session's environment to avoid a check.

## Freeze before the release pass

1. Finish implementation, media integration and focused fixes before beginning release verification. Identify the exact source and production bundle being tested.
2. Run typecheck, all game tests, build, shipped-media/provenance checks and the full sequential Chrome suite once on that candidate.
3. Preserve results with source/bundle fingerprints. Documentation may then summarize those records without rebuilding or rerunning the app.
4. After a clean pass, put optional polish into the next batch. Do not silently change the tested code or media. A release-blocking fix invalidates affected results: rerun the checks its impact requires and state exactly which candidate passed.

Do not copy historical counts into a new release claim. Keep known limitations and failed results. Publication, deployment, video recording and submission remain separate actions governed by the owner's instructions.

## Learnings: demo audio and edit verification

For demo edits, decode audio onto an explicit sample clock and verify each stem's sample count and intended leading silence before mixing; a 175-second MP4 can conceal a 150-second stem displaced by 25 seconds. Keep dialogue, effects, ambience and score separately controlled, and preserve complete spoken lines across picture cuts. Verify event timing in the exported audio and inspect actual export boundaries and normal-speed playback: decoder success and loudness measurements do not establish editorial coherence or human listening approval. Put editorial labels in a reserved area rather than over native game text, and label automated inputs, Training examples and compressed Story sequences accurately.

Demo narration should explain player actions and outcomes, defining game terms such as Spirit as health; keep development details in the build section. Time camera emphasis to the narration and recorded actions, and inspect music recovery at speech/scene boundaries so a ducked score does not jump up under a cut.
