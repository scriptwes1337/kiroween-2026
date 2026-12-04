# Local preparation verification (root only)

Date 2026-12-04. Author: Kiro CLI (root/docs session). Scope: root launcher, hook runner, root legacy tests and documentation links. **Not run here:** game unit tests, typecheck, build, media verification, Chrome QA. Those were run by the main owner's session; see [RELEASE-VERIFICATION.md](RELEASE-VERIFICATION.md).

| Command (repository root) | Result | Raw output |
|---|---|---|
| `npm run test:launcher` | exit 0. **18 tests, 18 pass, 0 fail** (14 hook-runner tests in `test/midnight-shelter-hook.test.mjs` + 4 launcher tests in `test/launcher.test.mjs`) | [raw/root-test-launcher.txt](raw/root-test-launcher.txt) |
| `npm run test:legacy` | exit 0. **79 tests, 79 pass, 0 fail**. `test/hook.test.js` reads the archived hook definition at `docs/archive/kiro/disabled-hooks/trust-tests-on-stop.json` (path changed by the archive move) and passes. | [raw/root-test-legacy.txt](raw/root-test-legacy.txt) |

Raw files were checked for account paths and session identifiers (none found).

Wrapper and test files were unchanged after the saved root test runs, so the 18 of 18 and 79 of 79 results were not repeated.

Hook observation in fresh Kiro sessions: [hook-verification.md](hook-verification.md).

## Links

A script read every relative Markdown link in the root documents, `.kiro/README.md`, `docs/MIDNIGHT_SHELTER_HOOK.md`, the archive indexes and the submission folder records, and checked that each target exists. **Result (first check): 152 relative links checked, 0 broken; re-check on 2026-12-04 after the final small edits: 155 links, 0 broken; latest re-check 2026-12-04 after the live-hook, screenshot and notice edits: 166 links (including the two README screenshot images), 0 broken; final check after the release integration: 211 links in 20 current files, 0 broken** (README, SUBMISSION, HACKATHON_AUDIT, KIRO_USAGE, DEMO_SCRIPT, SUBMISSION_CHECKLIST, DEPLOYMENT, THIRD_PARTY_NOTICES, `.kiro/README.md`, hook doc, archive indexes, submission records). Archived snapshots and older evidence files were deliberately not rewritten, so some of their internal links point at pre-archive paths. `.kiro/steering/midnight-shelter-rebuild.md` line 8 still links the old `trust-and-rider.md` path (main-owner file).

Final integration checks (2026-12-04): `git diff --check` clean on tracked files and no trailing whitespace in the new root, `.kiro`, hook and submission files; `git check-ignore` matches no `.kiro` path; `node_modules/` (root and game) and the game's `dist/` are ignored. Root code unchanged since the 18 of 18 and 79 of 79 runs, so they were not repeated.

Final doc-only pass (2026-12-04): 216 relative links in 20 current files, 0 broken. `git diff --check` clean. Bundle unchanged: `index-BmiIFo_r.js` SHA-256 `c2aa787118f71a04948deeec1fdae77219537e0e9452f28e26a033e1cd4b76c3`, `index-zT6_a0M0.css` SHA-256 `d301de2fc66727cff8334780b658180177b0e5f4e60571b79ed870d16b0dd5af`. App docs reviewed and consistent (CREDITS line 62 fixed by the main owner). Nothing staged, committed or published.
