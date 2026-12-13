import { useEffect, useRef, useState } from 'react';
import type { Analysis } from '../../../shared/types';

/** 3D version of the timeline. Loads three.js only when opened. */
export function AirLandscape({ a, duration, now }: { a: Analysis; duration: number; now?: number | null }) {
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<{ setNow(t: number | null): void; dispose(): void } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unsupported'>('loading');

  useEffect(() => {
    let gone = false;
    import('../lib/scene3d').then(({ mountAirLandscape, canWebGL }) => {
      if (gone || !host.current) return;
      if (!canWebGL()) { setState('unsupported'); return; }
      handle.current = mountAirLandscape(host.current, a, duration, { onError: () => setTimeout(() => { handle.current?.dispose(); handle.current = null; if (!gone) setState('unsupported'); }, 0) });
      setState('ready');
    }).catch(() => !gone && setState('unsupported'));
    return () => { gone = true; handle.current?.dispose(); handle.current = null; };
  }, [a, duration]);

  useEffect(() => { handle.current?.setNow(now ?? null); }, [now, state]);

  return (
    <div className="landscape">
      <div ref={host} className="landscape-canvas" aria-label="3D view of your air across the song. Drag to turn it." role="img" />
      {state === 'loading' && <div className="landscape-msg"><span className="spinner" /> Building the 3D view…</div>}
      {state === 'unsupported' && <div className="landscape-msg">This browser can't draw 3D. The flat view above shows the same thing.</div>}
      {state === 'ready' && <div className="landscape-hint">Drag to turn · scroll to zoom · <span style={{ color: 'var(--gold)' }}>wall</span> = air left · <span style={{ color: 'var(--belly)' }}>pillars</span> = breaths · <span style={{ color: 'var(--red)' }}>beacons</span> = ran out</div>}
    </div>
  );
}
