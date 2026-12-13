import type { Analysis } from '../../../shared/types';

/** Whole-song view: estimated air in the lungs, sung phrases, and every breath. */
export function Timeline({ a, duration, now, onSeek }: { a: Analysis; duration: number; now?: number | null; onSeek?: (t: number) => void }) {
  const W = 1000, H = 190, top = 14, airH = 120, barY = 150;
  const x = (t: number) => (t / Math.max(duration, 1)) * W;
  const y = (v: number) => top + (1 - v) * airH;
  const pts = a.curve;
  const area = pts.length ? `M0,${top + airH} ` + pts.map((p) => `L${x(p.t).toFixed(1)},${y(p.air).toFixed(1)}`).join(' ') + ` L${x(pts[pts.length - 1].t)},${top + airH} Z` : '';
  const line = (k: 'chest' | 'belly') => {
    const vals = pts.map((p) => p[k]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const r = hi - lo || 1;
    return pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${(top + airH - ((p[k] - lo) / r) * airH * 0.9).toFixed(1)}`).join(' ');
  };
  return (
    <svg className={`timeline${onSeek ? ' seekable' : ''}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Air level, phrases and breaths over the song"
      onClick={onSeek ? (e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(((e.clientX - r.left) / r.width) * duration); } : undefined}>
      <defs>
        <linearGradient id="air" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#F5C26B" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#F5C26B" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <line x1="0" x2={W} y1={y(0.12)} y2={y(0.12)} stroke="rgba(255,90,110,0.45)" strokeDasharray="4 6" />
      <path d={area} fill="url(#air)" />
      {pts.length > 1 && <path d={line('chest')} fill="none" stroke="#FF7A59" strokeOpacity="0.6" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      {pts.length > 1 && <path d={line('belly')} fill="none" stroke="#3DDBB4" strokeOpacity="0.6" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
      {a.phrases.map((p) => (
        <g key={p.index}>
          <rect x={x(p.start)} y={barY} width={Math.max(2, x(p.end) - x(p.start))} height="16" rx="8" fill={p.ranOut ? '#FF5A6E' : '#A98BFF'} fillOpacity={p.ranOut ? 0.9 : 0.6}>
            <title>{`${p.text || 'Phrase'} · ${(p.end - p.start).toFixed(1)}s · air ${Math.round(p.airAtStart * 100)}% → ${Math.round(p.airAtEnd * 100)}%${p.ranOut ? ' · ran out' : ''}`}</title>
          </rect>
        </g>
      ))}
      {a.inhales.map((ih, i) => (
        <g key={i}>
          <line x1={x(ih.peak)} x2={x(ih.peak)} y1={barY - 8} y2={top} stroke={ih.catchBreath ? '#F5C26B' : '#3DDBB4'} strokeOpacity="0.35" strokeDasharray={ih.catchBreath ? '3 4' : undefined} vectorEffect="non-scaling-stroke" />
          <circle cx={x(ih.peak)} cy={barY - 10} r="4" fill={ih.catchBreath ? '#F5C26B' : '#3DDBB4'}>
            <title>{`${ih.catchBreath ? 'Catch breath' : 'Breath'} at ${ih.start.toFixed(1)}s · ${Math.round((1 - ih.chestShare) * 100)}% belly`}</title>
          </circle>
        </g>
      ))}
      {now != null && <line x1={x(now)} x2={x(now)} y1={0} y2={barY + 20} stroke="#fbf5e9" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
      <text x="4" y={barY + 34} fill="#7d7096" fontSize="12" fontFamily="JetBrains Mono, monospace">0s</text>
      <text x={W - 4} y={barY + 34} fill="#7d7096" fontSize="12" textAnchor="end" fontFamily="JetBrains Mono, monospace">{duration.toFixed(0)}s</text>
    </svg>
  );
}
