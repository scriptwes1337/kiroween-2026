import type { Packet } from '../shared/engine/types.ts';

/** Packet label. v7 batch 4: an enemy ultimate is named for what it is (e.g. "CURTAIN CALL"), never "SOULFIRE". */
export function packetLabel(p: Packet, enemyUltName?: string): string {
  if (p.finisher) return 'FINAL SEAL';
  if (p.enemyUltimate) return `${(enemyUltName ?? 'ULTIMATE').toUpperCase()} ${p.damage} dmg`;
  if (p.kind === 'curse') return `${(p.curse ?? 'curse').toUpperCase()} CURSE`;
  if (p.kind === 'jinx') return 'WORD JINX';
  if (p.kind === 'ultimate') return `SOULFIRE ${p.damage} dmg`;
  return `${p.damage} dmg`;
}

