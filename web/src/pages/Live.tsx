import { useEffect, useRef, useState } from 'react';
import type { LiveServerMsg, RawSession, TracePoint } from '../../../shared/types';
import { api } from '../lib/api';
import { startCapture, type CaptureHandle } from '../lib/capture';
import { go } from '../lib/router';
import { Ribbon } from '../components/Ribbon';
import { Loading } from '../components/Chrome';

type Phase = 'ready' | 'recording' | 'saving' | 'error';

export function Live({ id }: { id: string }) {
  const [session, setSession] = useState<RawSession | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [status, setStatus] = useState('');
  const [hint, setHint] = useState('');
  const [chest, setChest] = useState<TracePoint[]>([]);
  const [belly, setBelly] = useState<TracePoint[]>([]);
  const [level, setLevel] = useState<{ t: number; rms: number }[]>([]);
  const [now, setNow] = useState(0);
  const [rate, setRate] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const handle = useRef<CaptureHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => { api.get(id).then(setSession).catch((e) => setErr(e.message)); }, [id]);
  useEffect(() => () => { void handle.current?.stop(); }, []);

  const onMsg = (m: LiveServerMsg) => {
    if (m.type === 'trace') {
      setChest((c) => [...c, ...m.chest].slice(-1500));
      setBelly((b) => [...b, ...m.belly].slice(-1500));
      if (m.rate) setRate(Math.round(m.rate));
    } else if (m.type === 'hint') {
      setHint(m.hint);
    } else if (m.type === 'status') {
      if (m.state === 'no-key') setStatus('Breathing is off: no Presage key. Your phrases will still be found from the microphone.');
      else if (m.state === 'no-sdk') setStatus(m.message ?? 'Presage SDK not available on this machine.');
      else if (m.state === 'error') setStatus(m.message ?? 'Presage error');
    } else if (m.type === 'error') {
      setStatus(`Presage: ${m.message}`);
    }
  };

  const start = async () => {
    setErr('');
    try {
      const h = await startCapture(id, onMsg, (rms, t) => {
        setLevel((l) => (l.length > 1200 ? [...l.slice(-1000), { t, rms }] : [...l, { t, rms }]));
        setNow(t);
      });
      handle.current = h;
      if (videoRef.current) { videoRef.current.srcObject = h.stream; void videoRef.current.play(); }
      setPhase('recording');
    } catch (e) {
      setErr((e as Error).message || 'Could not start the camera.');
      setPhase('error');
    }
  };

  const stop = async () => {
    if (!handle.current) return;
    setPhase('saving');
    try {
      const audio = await handle.current.stop();
      handle.current = null;
      if (audio && audio.size > 0) await api.uploadAudio(id, audio).catch(() => undefined);
      await api.analyze(id);
      go(`/report/${id}`);
    } catch (e) {
      setErr((e as Error).message);
      setPhase('error');
    }
  };

  if (!session && !err) return <Loading>Getting your session…</Loading>;
  if (phase === 'saving') return <Loading>Reading your breaths and asking the coach…</Loading>;
  const mm = `${Math.floor(now / 60)}:${String(Math.floor(now % 60)).padStart(2, '0')}`;

  return (
    <div style={{ marginTop: 16 }}>
      <div className="report-head" style={{ marginTop: 0 }}>
        <div>
          <div className="eyebrow">Live take</div>
          <h1 style={{ fontSize: 40 }}>{session?.title}</h1>
        </div>
        {phase === 'recording'
          ? <button className="btn btn-danger" onClick={stop}>■ Stop and see my breath map</button>
          : <button className="btn btn-primary" onClick={start}>● Start recording</button>}
      </div>
      {err && <div className="notice" style={{ marginBottom: 16 }}>{err}</div>}
      {status && <div className="notice" style={{ marginBottom: 16 }}>{status}</div>}
      <div className="live">
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="video-frame">
            <video ref={videoRef} muted playsInline />
            <div className="overlay">
              {phase === 'recording' ? <span className="rec"><span className="dot" /> REC {mm}</span> : <span className="rec">Camera off</span>}
              {hint && <span className="chip" style={{ background: 'rgba(0,0,0,0.55)' }}>{hint}</span>}
            </div>
          </div>
          <div className="muted" style={{ fontSize: 14 }}>
            Sit back so your shoulders and chest are in view, in good light. Wait a few seconds after pressing record before you sing so the breathing reading can settle.
          </div>
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div className="legend">
                <span><span className="dot" style={{ background: 'var(--chest)' }} /> chest</span>
                <span><span className="dot" style={{ background: 'var(--belly)' }} /> belly</span>
                <span><span className="dot" style={{ background: 'var(--gold)' }} /> voice</span>
              </div>
              {rate !== null && <span className="chip">{rate} breaths/min</span>}
            </div>
            <Ribbon chest={chest} belly={belly} level={level} now={now} />
          </div>
          <div className="card lyrics-live">
            {(session?.lyrics ?? '').split('\n').map((l, i) => <div key={i} style={{ opacity: l.trim() ? 1 : 0.2 }}>{l || '·'}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}
