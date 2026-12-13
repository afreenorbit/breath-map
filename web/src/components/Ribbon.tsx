import { useEffect, useRef } from 'react';
import type { TracePoint } from '../../../shared/types';

/**
 * Scrolling live view of the last 20 seconds: chest (coral) and belly (mint)
 * breathing traces plus the voice loudness underneath.
 */
export function Ribbon({ chest, belly, level, now }: { chest: TracePoint[]; belly: TracePoint[]; level: { t: number; rms: number }[]; now: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const span = 20, t0 = Math.max(0, now - span);
    const x = (t: number) => ((t - t0) / span) * w;

    // grid
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    for (let s = Math.ceil(t0); s < now; s += 5) { g.beginPath(); g.moveTo(x(s), 0); g.lineTo(x(s), h); g.stroke(); }

    // loudness bars
    g.fillStyle = 'rgba(245,194,107,0.35)';
    for (const p of level) {
      if (p.t < t0) continue;
      const bh = Math.min(1, p.rms * 6) * h * 0.35;
      g.fillRect(x(p.t), h - bh, Math.max(1, w / (span * 50)), bh);
    }

    const draw = (pts: TracePoint[], color: string) => {
      const vis = pts.filter((p) => p.t >= t0 - 1);
      if (vis.length < 2) return;
      const vals = vis.map((p) => p.v);
      const lo = Math.min(...vals), hi = Math.max(...vals);
      const pad = (hi - lo) * 0.15 || 1;
      const y = (v: number) => h * 0.62 - ((v - lo + pad) / (hi - lo + 2 * pad)) * h * 0.55 + h * 0.3;
      g.lineWidth = 3; g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 12;
      g.beginPath();
      vis.forEach((p, i) => (i ? g.lineTo(x(p.t), y(p.v)) : g.moveTo(x(p.t), y(p.v))));
      g.stroke();
      g.shadowBlur = 0;
    };
    draw(chest, '#FF7A59');
    draw(belly, '#3DDBB4');
  }, [chest, belly, level, now]);
  return <canvas className="ribbon" ref={ref} />;
}
