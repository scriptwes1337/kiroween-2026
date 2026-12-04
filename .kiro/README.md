# .kiro index

Active Kiro configuration for **The Midnight Shelter** (`midnight-shelter-kiro/`, the project to judge).

## Release status

See the [v7 release verification](../evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md).

## Active

| What | Where |
|---|---|
| Rebuild requirements, design, tasks (written before implementation) | [requirements](specs/midnight-shelter-rebuild/requirements.md), [design](specs/midnight-shelter-rebuild/design.md), [tasks](specs/midnight-shelter-rebuild/tasks.md) |
| Addenda: v3 polish, v4 finishers/voices/duels, v5 memory/seal/map/art | [v3](specs/midnight-shelter-rebuild/v3-addendum.md), [v4](specs/midnight-shelter-rebuild/v4-addendum.md), [v5](specs/midnight-shelter-rebuild/v5-addendum.md) |
| Steering for `midnight-shelter-kiro/**` | [midnight-shelter-rebuild.md](steering/midnight-shelter-rebuild.md) |
| **Stop hook (new, reporting only)** | [hooks/midnight-shelter-checks.json](hooks/midnight-shelter-checks.json), runner [scripts/midnight-shelter-hook.mjs](../scripts/midnight-shelter-hook.mjs), tests [test/midnight-shelter-hook.test.mjs](../test/midnight-shelter-hook.test.mjs), explanation [docs/MIDNIGHT_SHELTER_HOOK.md](../docs/MIDNIGHT_SHELTER_HOOK.md). Automatic firing **observed** by Codex in three fresh tool-free Kiro 3.8.1 sessions on an isolated source copy: [hook-verification.md](../evidence/midnight-shelter-rebuild/submission/hook-verification.md). Also **observed in this live workspace** after the pause marker was removed (fresh tool-free session, `Stop` line with typecheck passed and 53 of 53 focused tests); the hook is active. |
| Evidence: baseline verification, diagnoses, Kiro session logs, media manifests | [evidence/midnight-shelter-rebuild/](../evidence/midnight-shelter-rebuild/FINAL-VERIFICATION.md) (the baseline report; historical). Current: [v7 verification](../evidence/midnight-shelter-rebuild/v7/FINAL-VERIFICATION.md) |
| Current submission records | [evidence/midnight-shelter-rebuild/submission/](../evidence/midnight-shelter-rebuild/submission/) |
| How Kiro was used | [KIRO_USAGE.md](../KIRO_USAGE.md) |

`agents/` is empty: no custom agents were defined.
