// Small original sigils that replace emoji in the battle UI (shield, reticle, wisp, seal-tick, lethal mark).
// Code art, drawn in currentColor so they take the label's colour and contrast.
const base = { width: '1em', height: '1em', viewBox: '0 0 16 16', 'aria-hidden': true as const, style: { verticalAlign: '-0.12em', flex: 'none' } };

export const ShieldSigil = () => (
  <svg {...base}><path d="M8 1.5 L14 3.5 L13.2 9 Q12 13 8 14.8 Q4 13 2.8 9 L2 3.5 Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M8 4 L8 12 M5 7 L11 7" stroke="currentColor" strokeWidth="1.3" /></svg>
);
export const ReticleSigil = () => (
  <svg {...base}><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><circle cx="8" cy="8" r="1.6" fill="currentColor" /><path d="M8 0.5 V3 M8 13 V15.5 M0.5 8 H3 M13 8 H15.5" stroke="currentColor" strokeWidth="1.5" /></svg>
);
export const WispSigil = () => (
  <svg {...base}><path d="M8 1.5 C4.5 1.5 3.5 5 4 8 C4.5 11 3 12.5 4.2 14 C5.5 12.8 6.5 14.2 8 13.2 C9.5 14.2 10.5 12.8 11.8 14 C13 12.5 11.5 11 12 8 C12.5 5 11.5 1.5 8 1.5 Z" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="6.4" cy="6.6" r="0.9" fill="currentColor" /><circle cx="9.6" cy="6.6" r="0.9" fill="currentColor" /></svg>
);
export const SealTick = () => (
  <svg {...base}><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M4.8 8.2 L7.2 10.6 L11.4 5.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const LethalSigil = () => (
  <svg {...base}><path d="M8 1 L15 14 L1 14 Z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M8 5.5 V9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="8" cy="11.8" r="1" fill="currentColor" /></svg>
);
export const Chevron = ({ dir }: { dir: 'right' | 'left' }) => (
  <svg {...base}><path d={dir === 'right' ? 'M5 2.5 L11 8 L5 13.5' : 'M11 2.5 L5 8 L11 13.5'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
