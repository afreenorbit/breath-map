import { useEffect, useMemo, useRef, useState } from 'react';
import type { LiveServerMsg, RawSession, TracePoint } from '../../../shared/types';
import { api } from '../lib/api';
import { startCapture, type CaptureHandle } from '../lib/capture';
import { go } from '../lib/router';
import { Ribbon } from '../components/Ribbon';
import { Loading } from '../components/Chrome';
import { LiveCoachCard } from '../components/LiveCoach';
import { holdCue, readLive, type Cue } from '../lib/liveCoach';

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
  const [saved, setSaved] = useState(false);
  const [lastTraceAt, setLastTraceAt] = useState(0);
  const [clock, setClock] = useState(Date.now());
  const handle = useRef<CaptureHandle | null>(null);
  const shown = useRef<{ cue: Cue | null; at: number }>({ cue: null, at: 0 });
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => { api.get(id).then(setSession).catch((e) => setErr(e.message)); }, [id]);
  useEffect(() => () => { void handle.current?.stop(); }, []);
  useEffect(() => { if (phase !== 'recording') return; const t = setInterval(() => setClock(Date.now()), 500); return () => clearInterval(t); }, [phase]);

  const onMsg = (m: LiveServerMsg) => {
    if (m.type === 'trace') {
      setChest((c) => [...c, ...m.chest].slice(-1500));
      setBelly((b) => [...b, ...m.belly].slice(-1500));
      if (m.rate) setRate(Math.round(m.rate));
      if (m.chest.length || m.belly.length) setLastTraceAt(Date.now());
    } else if (m.type === 'hint') {
      setHint(m.code === 0 ? '' : m.advice || m.hint);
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
      setSaved(true);
      if (audio && audio.size > 0) await api.uploadAudio(id, audio).catch(() => undefined);
      await api.analyze(id);
      go(`/report/${id}`);
    } catch (e) {
      setErr((e as Error).message);
      setPhase('error');
    }
  };

  // Live coaching from Presage's breathing, four times a second (not on every microphone sample).
  const tick = Math.floor(now * 4);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const read = useMemo(() => readLive(chest, belly, level, now), [chest, belly, tick]);
  const held = phase === 'recording' && now >= 4 ? holdCue(shown.current, read.cue, Date.now()) : { cue: null, at: 0, fresh: false };
  shown.current = { cue: held.cue, at: held.at };
  useEffect(() => { if (held.fresh && held.cue) handle.current?.cue(held.cue.kind); }, [held.fresh, held.cue]);

  if (!session && !err) return <Loading>Getting your session…</Loading>;
  if (phase === 'saving') return <Loading>Reading your breaths and asking the coach…</Loading>;
  const mm = `${Math.floor(now / 60)}:${String(Math.floor(now % 60)).padStart(2, '0')}`;
  const settling = phase === 'recording' && now < 4;
  const signal = phase !== 'recording' ? null : !lastTraceAt ? 'waiting' : clock - lastTraceAt < 3000 ? 'good' : 'lost';
  const share = bellyShareNow(chest, belly);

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
      {err && (
        <div className="notice" style={{ marginBottom: 16 }}>
          {err}
          {saved && <> Your take was saved. <a href={`#/report/${id}`}>Open the report</a> to try the analysis again.</>}
        </div>
      )}
      {status && <div className="notice" style={{ marginBottom: 16 }}>{status}</div>}
      <div className="live">
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="video-frame">
            <video ref={videoRef} muted playsInline />
            {settling && <div className="settle"><div className="settle-n">{4 - Math.floor(now)}</div><div>Breathe normally… then start singing</div></div>}
            <div className="overlay">
              {phase === 'recording' ? <span className="rec"><span className="dot" /> REC {mm}</span> : <span className="rec">Camera off</span>}
              {hint && <span className="chip framing-tip" role="status"><span className="dot" style={{ background: 'var(--gold)' }} />{hint}</span>}
            </div>
          </div>
          <div className="muted" style={{ fontSize: 14 }}>
            Sit back so your shoulders and chest are in view, in good light. Wait a few seconds after pressing record before you sing so the breathing reading can settle.
          </div>
        </div>
        <div style={{ display: 'grid', gap: 16 }}>
          {phase === 'recording' && <LiveCoachCard read={read} cue={held.cue} settling={settling} />}
          <div className="card" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <div className="legend">
                <span><span className="dot" style={{ background: 'var(--chest)' }} /> chest</span>
                <span><span className="dot" style={{ background: 'var(--belly)' }} /> belly</span>
                <span><span className="dot" style={{ background: 'var(--gold)' }} /> voice</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {signal && <span className="chip"><span className="dot" style={{ background: signal === 'good' ? 'var(--belly)' : signal === 'waiting' ? 'var(--gold)' : 'var(--red)' }} />{signal === 'good' ? 'Breathing signal' : signal === 'waiting' ? 'Waiting for breathing…' : 'Signal lost: check framing'}</span>}
                {rate !== null && <span className="chip">{rate} breaths/min</span>}
              </div>
            </div>
            <Ribbon chest={chest} belly={belly} level={level} now={now} />
            {share !== null && (
              <div className="share-meter" aria-label={`About ${Math.round(share * 100)}% of the last few breaths came from the belly`}>
                <span className="c-chest">chest</span>
                <div className="share-track"><div className="share-fill" style={{ width: `${share * 100}%` }} /></div>
                <span className="c-belly">belly {Math.round(share * 100)}%</span>
              </div>
            )}
          </div>
          <div className="card lyrics-live">
            {(session?.lyrics ?? '').split('\n').map((l, i) => <div key={i} style={{ opacity: l.trim() ? 1 : 0.2 }}>{l || '·'}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Rough live estimate: how much of the movement in the last 8 seconds came from the belly trace. */
export function bellyShareNow(chest: TracePoint[], belly: TracePoint[], windowSec = 8): number | null {
  const range = (pts: TracePoint[]) => {
    if (pts.length < 10) return null;
    const end = pts[pts.length - 1].t;
    const recent = pts.filter((p) => p.t >= end - windowSec).map((p) => p.v);
    if (recent.length < 10) return null;
    const sorted = [...recent].sort((x, y) => x - y);
    return sorted[Math.floor(sorted.length * 0.95)] - sorted[Math.floor(sorted.length * 0.05)];
  };
  const c = range(chest), b = range(belly);
  if (c === null || b === null || c + b <= 0) return null;
  return b / (c + b);
}
