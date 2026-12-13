import { useEffect, useRef, useState } from 'react';
import { BreathOrb } from './BreathOrb';

/**
 * The home page hero: a 3D breathing body (three.js, loaded lazily). Until it loads,
 * or when the browser has no WebGL, the flat CSS orb shows instead.
 */
export function BreathScene() {
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'flat' | '3d'>('flat');

  useEffect(() => {
    let disposed = false;
    let handle: { dispose(): void } | null = null;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    import('../lib/scene3d').then(({ mountBreathScene, canWebGL }) => {
      if (disposed || !host.current || !canWebGL()) return;
      try {
        const h = mountBreathScene(host.current, {
          reducedMotion: reduced,
          onError: () => { setTimeout(() => { handle?.dispose(); handle = null; if (!disposed) setMode('flat'); }, 0); },
        });
        let last = '';
        h.onFrame((c) => {
          const el = label.current;
          if (!el) return;
          const next = c.phase;
          if (next !== last) { el.dataset.phase = next; last = next; }
          el.style.setProperty('--fill', c.belly.toFixed(3));
        });
        handle = h;
        setMode('3d');
      } catch { /* keep the flat orb */ }
    }).catch(() => undefined);
    return () => { disposed = true; handle?.dispose(); };
  }, []);

  return (
    <div className={`scene3d ${mode}`}>
      {mode === 'flat' && <BreathOrb />}
      <div ref={host} className="scene3d-canvas" />
      {mode === '3d' && (
        <>
          <div className="floating f1"><span className="dot" style={{ background: 'var(--belly)' }} /> &nbsp;Belly breath · deep</div>
          <div className="floating f2"><span className="dot" style={{ background: 'var(--gold)' }} /> &nbsp;Sound rising from the chest</div>
          <div ref={label} className="scene3d-label" data-phase="in">
            <span className="in">Breathe in low</span>
            <span className="out">Sing it out</span>
            <div className="scene3d-meter"><div /></div>
          </div>
        </>
      )}
    </div>
  );
}
