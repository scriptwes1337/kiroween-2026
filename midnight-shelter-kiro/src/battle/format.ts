export const wordCount = (text: string): number => text.split(' ').filter(Boolean).length;
export function riskOf(letters: number): 'short' | 'medium' | 'long' { return letters <= 12 ? 'short' : letters <= 34 ? 'medium' : 'long'; }
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** Friendly seconds: one decimal, rounded UP to the next tenth (never shows 0.0s while something is pending), and a
 * dash for anything not finite (an unknown or infinite wait). */
export function seconds(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return `${(Math.ceil(Math.max(0, n) * 10 - 1e-9) / 10).toFixed(1)}s`;
}
/** A percentage shown with one decimal, rounded DOWN (an informative score; v5 has no accuracy gate anywhere). */
export function percentDown(n: number): string {
  if (!Number.isFinite(n)) return '—';
  return `${(Math.floor(Math.max(0, n) * 10 + 1e-9) / 10).toFixed(1)}%`;
}

