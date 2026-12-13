/** Small line chart for one number across takes. Lower-is-better charts flip the "better" arrow. */
export interface Point { label: string; value: number | null }

export function TrendChart({ title, points, unit = '', color, better }: { title: string; points: Point[]; unit?: string; color: string; better: 'up' | 'down' }) {
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null);
  const W = 420, H = 150, P = 26;
  const max = Math.max(1, ...vals), min = Math.min(0, ...vals);
  const x = (i: number) => P + (points.length < 2 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (points.length - 1));
  const y = (v: number) => H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
  const defined = points.map((p, i) => ({ ...p, i })).filter((p) => p.value !== null) as { label: string; value: number; i: number }[];
  const path = defined.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const first = defined[0]?.value, last = defined.at(-1)?.value;
  const delta = first !== undefined && last !== undefined && defined.length > 1 ? last - first : null;
  const good = delta === null || delta === 0 ? null : (better === 'up') === delta > 0;
  const fmt = (v: number) => (Math.abs(v) >= 10 || Number.isInteger(v) ? Math.round(v).toString() : v.toFixed(1));
  return (
    <div className="trend">
      <div className="trend-head">
        <span className="trend-title">{title}</span>
        {last !== undefined && <span className="trend-now">{fmt(last)}{unit}</span>}
      </div>
      {delta !== null && (
        <div className="trend-delta" style={{ color: good === null ? 'var(--muted)' : good ? 'var(--belly)' : 'var(--chest)' }}>
          {delta > 0 ? '▲' : delta < 0 ? '▼' : '■'} {fmt(Math.abs(delta))}{unit} since your first take
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="trend-svg" role="img" aria-label={`${title} across ${defined.length} takes`}>
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="rgba(255,255,255,.12)" />
        {path && <path d={path} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
        {defined.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.value)} r={4.5} fill="var(--bg)" stroke={color} strokeWidth={2}><title>{`${p.label}: ${fmt(p.value)}${unit}`}</title></circle>)}
        {defined.length === 0 && <text x={W / 2} y={H / 2} textAnchor="middle" fill="var(--faint)" fontSize={13}>No data yet</text>}
      </svg>
    </div>
  );
}
