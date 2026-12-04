# Neutral defeat correction — actual wrong character

Codex read-only inspection of `public/v4/video/death.webp` on 2026-12-03 confirms a **canonical Devil visibly inside the film**. The old comments describing it as "identity-neutral" are inaccurate. The same old film is used by non-Devil story losses and both private-duel endings, with a drawn wizard layered over it. This violates the current consistent-enemy/fixed-protagonist request and the earlier request for the player physically inside cutscenes.

One targeted MiniMax H3 generation is already running: `tsk_7fda78776f0d`, resource name "Midnight V7 fixed Wayfarer soul-claim defeat", composition `cmp_520eda94e4bc`. It uses the canonical Ember reference `ver_70547180a736`, 6-second requested duration, 768p landscape, silent. The script requires exactly ONE physical Wayfarer staggering, soul flame claimed by an occult ring, then collapsing motionless. It explicitly excludes every enemy, Devil, second wizard, NPC or face in the shadows. The exact prompt/source output will be recorded when the existing task completes; do not submit it again.

Pending provider completion and frame QC, Kiro should ingest under a new path, then use it for non-Devil story death and both private-duel outcomes. Keep the complete corrected townfall film for the first Devil loss. Preserve all old immutable bytes. Mark the new neutral film self-contained and do not draw a second wizard or false beam/circle over the actual actor. Keep role-appropriate captions, death cry and existing actual opponent's laugh, skip/pause/reduced-motion and fast retry. Recheck only affected finale/media tests before the final frozen full pass.

No source or media copy/conversion was made by Codex. This is external production orchestration and a documentation handoff. This is a real content-consistency defect, not optional polish. Do not claim the pending clip accepted or delivered.

Provider update: the existing task completed as `ver_8d88698680c7`, native 158 frames / 24 fps (6.583333 s). Actual source: `/Users/wellesley/Movies/Hub/Projects/Untitled Project/store/ver_8d88698680c7.mp4`. The external source record contains the exact prompt, ordered canonical reference and task ID. Kiro must inspect frames before accepting; the original v4 clip remains immutable.

Source record: `/Users/wellesley/Movies/Hub/Projects/Untitled Project/store/ver_7e19e6428557.json`. No new generation is required.

Related source-confirmed presentation defect: `src/screens/Gallery.tsx` still selects every thumbnail from legacy `VIDEOS`, so it advertises the old enemy designs even though playback now uses `storyFilmFor`. Kiro should route those thumbnails through the delivered V7 film/poster registry (legacy only as a real unavailable fallback). No new art is needed. Check the Gallery's current poster requests alongside the revised finale checks.

