# Note on v3-17-qa-targeted-r2.txt (added afterwards; the raw file is unchanged)

- The run was against bundle `index-Bu85wc2l.js` / `index-CIvefnT3.css`, launchd PID 34071 (see `v3-16-server-restart.txt`).
- Completed with 0 failures: wizard 29/0, battle-cards 16/0, feedback 140/0, layout 102/0, v3-combat 37/0, v3-media 70/0.
- duel-lockout started and was cut off when the Kiro CLI was aborted by a user turn. duel-recast never started.
  The runner never wrote its summary, so there is no `run-all.json` for this run. These two suites are NOT proven on this bundle.
- `qa/results/duel-lockout.json` and `duel-recast.json` are from earlier runs, not from r2.
