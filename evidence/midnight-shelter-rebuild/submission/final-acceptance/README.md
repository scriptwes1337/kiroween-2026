# Final acceptance snapshot

Stable copies for the release record ([RELEASE-VERIFICATION.md](../RELEASE-VERIFICATION.md)). Nothing here is a cache.

- `qa-results/`: the 25 JSON files of the final Chrome run (24 suites plus `run-all.json`), byte-identical to the main owner's authoritative copies in [v5/raw/results-final/](../../v5/raw/results-final/) (checked with `cmp`, 25 of 25 identical). Hashes: [qa-results.sha256](qa-results.sha256).
- [source-final.sha256](source-final.sha256): SHA-256 of 212 game source, test, QA, content and config files (repo-relative paths), taken after the main owner restored the tested source. It is the fingerprint of the frozen source, not a reconstruction of the source at the moment of the run.
- [dist-final.sha256](dist-final.sha256): SHA-256 of all 239 files in `midnight-shelter-kiro/dist/` (236 media files, `index.html`, `assets/index-BmiIFo_r.js`, `assets/index-zT6_a0M0.css`).
- `historical-unverified/late-unverified-source-2026-12-03T1659Z.sha256`: **not acceptance evidence.** An intermediate source manifest taken while late, unverified edits to `src/screens/Cinematic.tsx` and `Cinematic.module.css` were present (after the final run). Main discarded those edits. It differs from `source-final.sha256` only in those two lines. Kept for transparency.
