import type { HeartSummary } from '../../../shared/types';
import { heartLine } from '../../../shared/heart.js';

/** Small line of heart rate over the take, from Presage's camera reading. Practice only. */
export function HeartCard({ h, duration }: { h: HeartSummary; duration: number }) {
  const W = 320, H = 90, pad = 6;
  const lo = Math.min(...h.series.map((p) => p.bpm)) - 4;
  const hi = Math.max(...h.series.map((p) => p.bpm)) + 4;
  const x = (t: number) => pad + (t / Math.max(duration, 1)) * (W - pad * 2);
  const y = (b: number) => H - pad - ((b - lo) / Math.max(hi - lo, 1)) * (H - pad * 2);
  const d = h.series.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.bpm).toFixed(1)}`).join(' ');
  return (
    <div className="card heart-card">
      <div className="eyebrow">Your heart while you sang · Presage</div>
      <div className="heart-row">
        <div className="heart-num"><span className="v">{h.startBpm}</span><span className="k">at the start</span></div>
        <div className="heart-arrow" aria-hidden>→</div>
        <div className="heart-num"><span className="v">{h.endBpm}</span><span className="k">at the end</span></div>
        <div className="heart-num"><span className="v">{h.peakBpm}</span><span className="k">peak, at {h.peakAt.toFixed(0)}s</span></div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="heart-line" role="img" aria-label={`Heart rate from ${h.startBpm} to ${h.endBpm} beats a minute`}>
        <path d={d} fill="none" stroke="var(--red)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx={x(h.peakAt)} cy={y(h.peakBpm)} r="3.5" fill="var(--red)" />
      </svg>
      <p style={{ margin: '10px 0 4px' }}>{heartLine(h)}</p>
      <div className="faint" style={{ fontSize: 12 }}>From {h.readings} stable camera readings ({Math.round(h.stableShare * 100)}% of the take). For practice only, not a medical reading.</div>
    </div>
  );
}
