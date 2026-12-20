import { useEffect, useMemo, useRef, useState } from 'react';
import type { LiveServerMsg, TracePoint } from '../../../shared/types';
import { startCapture, type CaptureHandle } from '../lib/capture';
import { lanternNow, playRound, ROUND, type Round } from '../lib/breathGame';
import { BELLY_LED } from '../lib/liveCoach';

const KEY = 'breathmap.lowslow.v1';
interface Result { at: string; stars: number }
const load = (): Result[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

/**
 * "Low and slow": a lantern that rises and falls with your breathing, read by Presage from the camera.
 * Six breaths a round; stars for belly-led breaths and slow breaths out. Camera only, nothing saved
 * on the server: the frames go to the local Breath Map server and the Presage SDK, and the breathing
 * comes back to this page.
 */
export function BreathGame() {
  const [consent, setConsent] = useState(false);
  const [running, setRunning] = useState(false);
  const [chest, setChest] = useState<TracePoint[]>([]);
  const [belly, setBelly] = useState<TracePoint[]>([]);
  const [hint, setHint] = useState('');
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [since, setSince] = useState(0);
  const [results, setResults] = useState<Result[]>(load);
  const [lastRound, setLastRound] = useState<Round | null>(null);
  const handle = useRef<CaptureHandle | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const counted = useRef(0);
  const best = results.reduce((m, r) => Math.max(m, r.stars), 0);

  useEffect(() => () => { void handle.current?.stop(); }, []);

  const onMsg = (m: LiveServerMsg) => {
    if (m.type === 'trace') {
      setChest((c) => [...c, ...m.chest].slice(-3000));
      setBelly((b) => [...b, ...m.belly].slice(-3000));
    } else if (m.type === 'hint') setHint(m.code === 0 ? '' : m.advice || m.hint);
    else if (m.type === 'status') {
      if (m.state === 'no-key') setStatus('The game needs Presage: add PRESAGE_API_KEY to .env and restart.');
      else if (m.state === 'no-sdk' || m.state === 'error') setStatus(m.message ?? 'Presage is not available on this machine.');
    } else if (m.type === 'error') setStatus(`Presage: ${m.message}`);
  };

  const start = async () => {
    setErr(''); setStatus(''); setChest([]); setBelly([]); setSince(0); setLastRound(null); counted.current = 0;
    try {
      const h = await startCapture(null, onMsg, () => undefined);
      handle.current = h;
      if (videoRef.current) { videoRef.current.srcObject = h.stream; void videoRef.current.play(); }
      setRunning(true);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const stop = async () => {
    const h = handle.current;
    handle.current = null;
    setRunning(false);
    await h?.stop();
  };

  const round = useMemo(() => playRound(chest, belly, since), [chest, belly, since]);
  const lantern = useMemo(() => lanternNow(chest, belly), [chest, belly]);

  // Count each breath once its stars are final (for the round's Sentry span), and finish the round.
  useEffect(() => {
    const final = round.scored.filter((s) => s.outSec !== null);
    for (const s of final.slice(counted.current)) {
      handle.current?.cue(s.low ? 'game_low' : 'game_high');
      if (s.slow) handle.current?.cue('game_slow');
    }
    counted.current = Math.max(counted.current, final.length);
    if (round.done && running) {
      handle.current?.cue('round_done');
      const next = [...results, { at: new Date().toISOString(), stars: round.stars }].slice(-30);
      setResults(next);
      localStorage.setItem(KEY, JSON.stringify(next));
      setLastRound(round);
      setSince(belly[belly.length - 1]?.t ?? since);
      counted.current = 0;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const shown = lastRound && round.scored.length === 0 ? lastRound : round;
  const y = 250 - (lantern?.height ?? 0) * 180;
  const glow = !lantern ? '#7d7096' : lantern.belly >= BELLY_LED ? '#3ddbb4' : lantern.belly < 0.4 ? '#ff7a59' : '#f5c26b';
  const waiting = running && !lantern;

  return (
    <div className="practice">
      <div className="card game-stage">
        <svg viewBox="0 0 300 300" className="game-svg" role="img" aria-label={lantern ? `Lantern at ${Math.round(lantern.height * 100)}% height` : 'Lantern waiting for your breathing'}>
          <defs>
            <radialGradient id="lanternGlow"><stop offset="0" stopColor={glow} stopOpacity="0.9" /><stop offset="1" stopColor={glow} stopOpacity="0" /></radialGradient>
          </defs>
          <rect x="0" y="0" width="300" height="300" rx="18" fill="rgba(255,255,255,0.03)" />
          <line x1="20" x2="280" y1="70" y2="70" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 6" />
          <text x="24" y="62" className="game-label">full breath</text>
          <line x1="20" x2="280" y1="250" y2="250" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 6" />
          <text x="24" y="268" className="game-label">all out</text>
          <circle cx="150" cy={y} r="46" fill="url(#lanternGlow)" style={{ transition: 'cy 0.25s linear' }} />
          <circle cx="150" cy={y} r="18" fill={glow} style={{ transition: 'cy 0.25s linear, fill 0.4s ease' }} />
        </svg>
        <div className="game-slots" aria-label={`${shown.stars} of ${ROUND * 2} stars`}>
          {Array.from({ length: ROUND }, (_, i) => {
            const s = shown.scored[i];
            return (
              <div key={i} className={`game-slot${s ? ' on' : ''}`} title={s ? `${Math.round(s.belly * 100)}% belly · out ${s.outSec?.toFixed(1) ?? '…'} s` : 'breath to come'}>
                <span style={{ color: s?.low ? 'var(--belly)' : 'var(--faint)' }}>★</span>
                <span style={{ color: s?.slow ? 'var(--gold)' : 'var(--faint)' }}>★</span>
              </div>
            );
          })}
        </div>
        <div className="ring-state" role="status" aria-live="polite">
          {!running ? (lastRound ? `Round done: ${lastRound.stars} of ${ROUND * 2} stars.` : 'Six breaths a round. Green star: the belly led. Gold star: a slow breath out.')
            : status || hint || (waiting ? 'Sit back so your chest and belly are in view. Getting a read on your breathing…'
              : lantern && lantern.belly < 0.4 ? 'That one is lifting the chest. Let the belly drop out instead.'
              : 'Breathe in low for about 3, out slowly for 6 or more.')}
        </div>
        {!running
          ? <button className="btn btn-primary" onClick={start} disabled={!consent}>{lastRound ? 'Play again' : 'Start the game'}</button>
          : <button className="btn btn-ghost" onClick={stop}>Stop</button>}
        {err && <div className="notice">{err}</div>}
      </div>

      <div className="card">
        <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="stat"><div className="v">{best || '–'}<small>/12</small></div><div className="k">your best round</div></div>
          <div className="stat"><div className="v">{round.scored.length}<small>/{ROUND}</small></div><div className="k">breaths this round</div></div>
          <div className="stat"><div className="v">{round.stars}</div><div className="k">stars this round</div></div>
        </div>
        <div className="video-frame game-video"><video ref={videoRef} muted playsInline />{!running && <div className="settle"><div>Camera off</div></div>}</div>
        <label className="check" style={{ marginTop: 14 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={running} />
          <span>Use my camera for this game. Frames go only to the Breath Map server on this computer, which passes them to the
            Presage SDK to read my breathing. No microphone, and nothing is saved: the breathing shows here and is gone when I stop.
            Scores stay in this browser.</span>
        </label>
        <div className="tips">
          <h3>How to play</h3>
          <ul>
            <li>Sit back in good light, with your shoulders and belly in view.</li>
            <li>The lantern rises as you breathe in. Green means the belly led; orange means the chest did.</li>
            <li>Breathe out longer than you breathed in. Stop and rest if you feel dizzy.</li>
          </ul>
          {results.length > 0 && <button className="chip" onClick={() => { localStorage.removeItem(KEY); setResults([]); }}>Clear my game scores</button>}
        </div>
      </div>
    </div>
  );
}
