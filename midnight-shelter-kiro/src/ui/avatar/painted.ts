// Painted wizard portraits: four fixed illustrated wizards (generated images, see evidence/midnight-shelter-rebuild/
// avatar-audio-implementation.md for the source). Each has a fixed face and outfit; the customisable look is the
// separate code-drawn wizard ("custom" mode). Pure data, no DOM, so it is unit-tested in Node.
import type { Look } from '../../services/storage.ts';

export const PAINTED_IDS = ['ember', 'rowan', 'ash', 'morrow'] as const;
export type PaintedPortraitId = typeof PAINTED_IDS[number];
export type AvatarMode = 'painted' | 'custom';

/** Normalised point (0..1 of the image width and height). */
export interface NPoint { x: number; y: number }

export interface PaintedPortrait {
  id: PaintedPortraitId;
  name: string;
  description: string;
  /** Full figure, transparent background. */
  src: string;
  /** Being-hit / panic variant. Not delivered yet: the renderer falls back to `src` if it fails to load. */
  stressSrc: string;
  /** Square face crop for pickers. */
  thumbSrc: string;
  /** Pixel size of `src` (height / width is used for face crops). */
  width: number;
  height: number;
  /** Visible face centre and the zoom that fills a square with the face (like the boss FACE table). */
  face: NPoint & { zoom: number };
  /** Which side the staff is held on, as seen by the viewer. */
  staffSide: 'left' | 'right';
  staffTip: NPoint;
  chest: NPoint;
}

const p = (id: PaintedPortraitId, name: string, description: string, size: [number, number], face: PaintedPortrait['face'], staffSide: PaintedPortrait['staffSide'], staffTip: NPoint, chest: NPoint): PaintedPortrait => ({
  id, name, description, src: `/assets/wizard/${id}.webp`, stressSrc: `/assets/wizard/${id}-stress.webp`, thumbSrc: `/assets/wizard/${id}-thumb.webp`,
  width: size[0], height: size[1], face, staffSide, staffTip, chest,
});

// Positions were read from the delivered images on a 10 % grid (approximate to about 2 % of the image).
export const PAINTED_PORTRAITS: readonly PaintedPortrait[] = [
  p('ember', 'Ember', 'A young wizard in ragged oxblood robes with an ember-lit staff.', [682, 1024], { x: 0.44, y: 0.10, zoom: 3.4 }, 'left', { x: 0.13, y: 0.08 }, { x: 0.45, y: 0.30 }),
  p('rowan', 'Rowan', 'A wizard in a dark grey travelling cloak with a crystal staff.', [682, 1024], { x: 0.47, y: 0.10, zoom: 3.4 }, 'right', { x: 0.88, y: 0.05 }, { x: 0.47, y: 0.30 }),
  p('ash', 'Ash', 'A grey-haired elder in black and gold robes carrying a lantern staff.', [800, 1024], { x: 0.46, y: 0.12, zoom: 3.2 }, 'right', { x: 0.86, y: 0.05 }, { x: 0.40, y: 0.33 }),
  p('morrow', 'Morrow', 'A wizard in violet and crimson robes with a chain and a violet crystal staff.', [682, 1024], { x: 0.45, y: 0.115, zoom: 3.4 }, 'right', { x: 0.90, y: 0.07 }, { x: 0.45, y: 0.32 }),
];

export const DEFAULT_PAINTED: PaintedPortraitId = 'ember';

export function paintedById(id: string | undefined): PaintedPortrait | null {
  return PAINTED_PORTRAITS.find(x => x.id === id) ?? null;
}

/** A look with the optional avatar fields (the profile owner validates them; this module only reads them). */
export type AvatarLook = Look & { avatarMode?: AvatarMode; portrait?: PaintedPortraitId | string };

/**
 * Which renderer a look uses. Painted only when the look explicitly says so and names a known portrait; anything else
 * (old saved profiles without the field, an unknown id) is the customisable drawn wizard.
 */
export function resolveAvatar(look: AvatarLook): { mode: 'painted'; portrait: PaintedPortrait } | { mode: 'custom' } {
  if (look.avatarMode !== 'painted') return { mode: 'custom' };
  const portrait = paintedById(look.portrait ?? DEFAULT_PAINTED);
  return portrait ? { mode: 'painted', portrait } : { mode: 'custom' };
}

/** v6 adds 'prepare' (a spell is being typed or wound up) and 'release' (the spell just left the staff). */
export type WizardPose = 'idle' | 'cast' | 'hit' | 'panic' | 'prepare' | 'release';
/** The stress image is shown for a hit and for panic; casting is a CSS reaction on the normal image (no new art). */
export const usesStress = (pose: WizardPose, panic: boolean): boolean => panic || pose === 'hit' || pose === 'panic';
