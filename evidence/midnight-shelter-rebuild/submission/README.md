# Submission records (current)

- `preparation-before/qa-results/`: byte copy (made 2026-12-04, before any later QA run overwrites them) of `midnight-shelter-kiro/qa/results/` as it stood, including `previous/` and `logs/`. Taken while the main owner's v5 QA was starting; some files may already belong to a partial v5 run. It is a snapshot, not an acceptance record. Baseline numbers in older records (341 tests, 823 checks, 101 files) are not current.
- [hook-verification.md](hook-verification.md) and [hook-observation.json](hook-observation.json): Codex's independent observation of the Stop hook firing in fresh tool-free Kiro 3.8.1 sessions (isolated source copy).
- [local-preparation-verification.md](local-preparation-verification.md) and `raw/`: root-only test runs (18 and 79 tests) and link check.
- [live-hook-observation.json](live-hook-observation.json): Codex's sanitized observation of the Stop hook in the live workspace (fresh tool-free session, one new passing line); details in hook-verification.md.
- `HOOK_PAUSED` (removed): the pause marker used while the main Chrome QA batch ran; the hook is now active. See [docs/MIDNIGHT_SHELTER_HOOK.md](../../../docs/MIDNIGHT_SHELTER_HOOK.md).
- `hook-events.jsonl` (appears when the hook runs): minimal result lines, evidence of the script only.
- [RELEASE-VERIFICATION.md](RELEASE-VERIFICATION.md): the current v5 release record (520 Node tests, 24/24 Chrome suites with 1179 checks, 236 media files, bundle fingerprint, the earlier 23/24 run, and the post-run freeze and restore). The main session's report: [v5/FINAL-VERIFICATION.md](../v5/FINAL-VERIFICATION.md).
- [final-acceptance/](final-acceptance/README.md): stable snapshot of the 25 final QA JSON files and source and `dist/` fingerprints.
- [kiro-records/](kiro-records/README.md): this preparation's plain Kiro CLI stdout logs.
