// v5 story NPC portraits (pure data, unit-tested). Files: public/v5/npc/*.webp (built-in image generation, see
// evidence/midnight-shelter-rebuild/v5/npc-art-assets.md). Warden Rowan is the Shelter's warden NPC; he is NOT the
// player's painted preset that is also called "rowan" (src/ui/avatar/painted.ts), which stays a player choice.
export type NpcId = 'warden-rowan' | 'elias' | 'tomas' | 'mara';

export interface NpcPortrait {
  id: NpcId;
  /** Humane label shown in the dialogue dock. */
  name: string;
  src: string;
  width: number;
  height: number;
  /** Face centre as a fraction of the image width/height, and the zoom of a square head crop (as BossFace). */
  face: { x: number; y: number; zoom: number };
}

// Face centres were read from the delivered images by eye (about 2 % accuracy).
export const NPC_PORTRAITS: Readonly<Record<NpcId, NpcPortrait>> = {
  'warden-rowan': { id: 'warden-rowan', name: 'Warden Rowan', src: '/v5/npc/warden-rowan.webp', width: 684, height: 1024, face: { x: 0.44, y: 0.08, zoom: 3.2 } },
  elias: { id: 'elias', name: 'Elias', src: '/v5/npc/elias.webp', width: 684, height: 1024, face: { x: 0.43, y: 0.075, zoom: 3.2 } },
  tomas: { id: 'tomas', name: 'Tomas', src: '/v5/npc/tomas.webp', width: 683, height: 1024, face: { x: 0.43, y: 0.065, zoom: 3.2 } },
  mara: { id: 'mara', name: 'Mara', src: '/v5/npc/mara.webp', width: 683, height: 1024, face: { x: 0.44, y: 0.08, zoom: 3.2 } },
};

/**
 * Which NPC portrait (if any) a story line shows. The warden always uses Rowan's portrait. A former enemy uses the freed
 * human portrait ONLY in that enemy's own release scene (the curse is broken there); its intro keeps the monster art.
 * Voice keys are untouched: this only chooses a picture and a label.
 */
const RELEASE: Readonly<Record<string, { speaker: string; npc: NpcId }>> = {
  'miso-release': { speaker: 'clown', npc: 'elias' },
  'rattle-release': { speaker: 'undertaker', npc: 'tomas' },
  'moth-release': { speaker: 'revenant', npc: 'mara' },
};

export function npcFor(scene: string, speaker: string): NpcPortrait | null {
  if (speaker === 'warden') return NPC_PORTRAITS['warden-rowan'];
  const r = RELEASE[scene];
  return r && r.speaker === speaker ? NPC_PORTRAITS[r.npc] : null;
}
