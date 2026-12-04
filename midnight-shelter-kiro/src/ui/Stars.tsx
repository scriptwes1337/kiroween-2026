/** Stars as text plus the number, so rating is never carried by colour alone. */
export function Stars({ n }: { n: number }) {
  return <span className="mono" style={{ color: 'var(--gold)', whiteSpace: 'nowrap' }} aria-label={`${n} star${n === 1 ? '' : 's'}`}>{'★'.repeat(n)}<span style={{ color: 'var(--muted)' }}>{'☆'.repeat(Math.max(0, 5 - n))}</span> {n}/5</span>;
}
