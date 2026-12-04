// Anchor points for effects (spell launch from the staff tip, hits on the chest or hand). Normalised 0..1 of the drawn
// box, plus the drawn wizard's SVG viewBox coordinates. Consumers mirror x (1 - x) when they flip an actor.
import type { Look } from '../../services/storage.ts';
import { resolveAvatar } from './painted.ts';
import type { AvatarLook, NPoint } from './painted.ts';

/** The code-drawn wizard (WizardSvg, view "full"). Values are the unscaled SVG geometry. */
export const WIZARD_VIEWBOX = { x: 0, y: 0, w: 120, h: 200 } as const;
const STAFF_HEAD = { x: 98, y: 42 };
const CHEST = { x: 60, y: 105 };
const FEET_Y = 190; // height scaling pivots here (see WizardSvg)
const HEIGHT_SCALE: Record<Look['height'], number> = { short: 0.9, average: 1, tall: 1.08 };

export const WIZARD_ANCHORS = {
  viewBox: `${WIZARD_VIEWBOX.x} ${WIZARD_VIEWBOX.y} ${WIZARD_VIEWBOX.w} ${WIZARD_VIEWBOX.h}`,
  svg: { staffTip: STAFF_HEAD, chest: CHEST },
  staffTip: { x: STAFF_HEAD.x / WIZARD_VIEWBOX.w, y: STAFF_HEAD.y / WIZARD_VIEWBOX.h },
  chest: { x: CHEST.x / WIZARD_VIEWBOX.w, y: CHEST.y / WIZARD_VIEWBOX.h },
} as const;

export type BossId = 'clown' | 'undertaker' | 'revenant' | 'devil';
/** Bosses (683x1024 stills, facing the player on the left). `hand` is the hand reaching toward the player. */
export const BOSS_ANCHORS: Record<BossId, { hand: NPoint; chest: NPoint }> = {
  clown: { hand: { x: 0.12, y: 0.16 }, chest: { x: 0.45, y: 0.30 } },
  undertaker: { hand: { x: 0.20, y: 0.38 }, chest: { x: 0.55, y: 0.32 } },
  revenant: { hand: { x: 0.10, y: 0.52 }, chest: { x: 0.50, y: 0.30 } },
  devil: { hand: { x: 0.10, y: 0.27 }, chest: { x: 0.50, y: 0.30 } },
};

/**
 * v7 batch 3: where the spell leaves each DELIVERED release-pose image (public/v6/poses/<actor>-release.webp), as the
 * centroid of the white-hot flash pixels at the casting end (alpha > 60, R > 245, G > 215, B > 150, measured on the
 * shipped files and checked by eye; evidence/midnight-shelter-rebuild/v7/batch3-handoff.md). Normalised to the image
 * box before any mirroring. The idle anchors above stay for every other pose.
 */
export const RELEASE_ANCHORS: Record<'ember' | BossId, NPoint> = {
  ember: { x: 0.08, y: 0.18 },
  clown: { x: 0.055, y: 0.29 },
  undertaker: { x: 0.113, y: 0.394 },
  revenant: { x: 0.122, y: 0.311 },
  devil: { x: 0.13, y: 0.36 },
};

const scaleY = (y: number, s: number): number => FEET_Y + (y - FEET_Y) * s;

/** Anchors for the look as it is actually drawn: the painted portrait's own points, or the drawn wizard with its height. */
export function wizardAnchors(look: AvatarLook): { staffTip: NPoint; chest: NPoint; source: 'painted' | 'custom' } {
  const a = resolveAvatar(look);
  if (a.mode === 'painted') return { staffTip: a.portrait.staffTip, chest: a.portrait.chest, source: 'painted' };
  const s = HEIGHT_SCALE[look.height] ?? 1;
  return {
    staffTip: { x: STAFF_HEAD.x / WIZARD_VIEWBOX.w, y: scaleY(STAFF_HEAD.y, s) / WIZARD_VIEWBOX.h },
    chest: { x: CHEST.x / WIZARD_VIEWBOX.w, y: scaleY(CHEST.y, s) / WIZARD_VIEWBOX.h },
    source: 'custom',
  };
}

export const mirror = (pt: NPoint): NPoint => ({ x: 1 - pt.x, y: pt.y });
