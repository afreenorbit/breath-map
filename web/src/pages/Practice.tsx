import { useEffect, useRef, useState } from 'react';
import { HissTracker, nextTarget, type HissResult, type HissState } from '../lib/hiss';
import { BreathGame } from '../components/BreathGame';

/** The two trainers: the hiss (microphone) and Low and slow (camera, read by Presage). */
function Modes({ mode }: { mode: 'hiss' | 'camera' }) {
  return (
    <div className="mode-tabs" role="tablist">
      <a role="tab" aria-selected={mode === 'hiss'} className={`chip${mode === 'hiss' ? ' on' : ''}`} href="#/practice">Hiss · microphone</a>
      <a role="tab" aria-selected={mode === 'camera'} className={`chip${mode === 'camera' ? ' on' : ''}`} href="#/practice/camera">Low and slow · camera game</a>
    </div>
  );
}

export function Practice({ mode = 'hiss' }: { mode?: 'hiss' | 'camera' }) {
  if (mode === 'camera') {
    return (
      <div className="page">
        <header className="page-head">
          <div className="eyebrow">Breath trainer · camera game, read by Presage</div>
          <h1>Breathe <em>low and slow</em></h1>
          <p className="lead">A lantern rises and falls with your breathing, read from the camera by Presage SmartSpectra.
            Each round is six breaths: a green star when your belly leads the breath, a gold star when you let it out slowly.
            The same low breath and slow release carry a long sung line.</p>
          <Modes mode="camera" />
        </header>
        <BreathGame />
      </div>
    );
  }
  return <HissTrainer />;
}

const KEY = 'breathmap.hiss.v1';
const load = (): HissResult[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };

function HissTrainer() {
  const [history, setHistory] = useState<HissResult[]>(load);
  const [running, setRunning] = useState(false);
  const [state, setState] = useState<HissState>('calibrating');
  const [now, setNow] = useState(0);
  const [level, setLevel] = useState(0);
  const [err, setErr] = useState('');
  const stopRef = useRef<() => void>(() => undefined);
  const best = history.reduce((b, h) => Math.max(b, h.seconds), 0);
  const target = nextTarget(best);

  useEffect(() => () => stopRef.current(), []);

  const start = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      const tracker = new HissTracker();
      const t0 = performance.now();
      const timer = window.setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let s = 0;
        for (const v of buf) s += v * v;
        const rms = Math.sqrt(s / buf.length);
        const done = tracker.push((performance.now() - t0) / 1000, rms);
        setState(tracker.state);
        setNow(tracker.current);
        setLevel(Math.min(1, rms / Math.max(tracker.threshold * 4, 0.02)));
        if (done) setHistory((h) => { const next = [...h, done].slice(-60); localStorage.setItem(KEY, JSON.stringify(next)); return next; });
      }, 20);
      stopRef.current = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); setRunning(false); };
      setRunning(true);
      setState('calibrating');
    } catch (e) {
      setErr(`Couldn't use the microphone: ${(e as Error).message}`);
    }
  };

  const R = 120, C = 2 * Math.PI * R;
  const frac = Math.min(1, now / target);
  const last = history.at(-1);
  const recent = history.slice(-12);
  const maxBar = Math.max(target, ...recent.map((h) => h.seconds));

  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Breath trainer · works with just a microphone</div>
        <h1>How long can you <em>hiss?</em></h1>
        <p className="lead">Take a low breath into your belly, then let it out on a steady "sss" for as long as you can.
          A long, even hiss is the same control you need for a long sung line. Each time you beat your best, the target moves up 5 seconds.</p>
        <Modes mode="hiss" />
      </header>

      <div className="practice">
        <div className="card practice-ring">
          <svg viewBox="0 0 300 300" className="ring-svg" aria-label={`${now.toFixed(1)} seconds of ${target}`}>
            <circle cx={150} cy={150} r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={16} />
            <circle cx={150} cy={150} r={R} fill="none" stroke="url(#ringg)" strokeWidth={16} strokeLinecap="round"
              strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 150 150)" style={{ transition: 'stroke-dasharray .1s linear' }} />
            <circle cx={150} cy={150} r={70 + level * 30} fill="rgba(61,219,180,.12)" />
            <defs><linearGradient id="ringg" x1="0" x2="1"><stop offset="0" stopColor="#3ddbb4" /><stop offset="1" stopColor="#f5c26b" /></linearGradient></defs>
            <text x={150} y={150} textAnchor="middle" className="ring-big">{now.toFixed(1)}</text>
            <text x={150} y={182} textAnchor="middle" className="ring-small">of {target} s target</text>
          </svg>
          <div className="ring-state">
            {!running ? 'Press start, then stay quiet for a second while it listens to the room.'
              : state === 'calibrating' ? 'Listening to the room… stay quiet.'
              : state === 'ready' ? 'Ready. Breathe in low, then hiss.'
              : 'Keep it steady…'}
          </div>
          {!running
            ? <button className="btn btn-primary" onClick={start}>Start the trainer</button>
            : <button className="btn btn-ghost" onClick={() => stopRef.current()}>Stop</button>}
          {err && <div className="notice">{err}</div>}
        </div>

        <div className="card">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <div className="stat"><div className="v">{best ? best.toFixed(1) : '–'}<small>s</small></div><div className="k">your best</div></div>
            <div className="stat"><div className="v">{last ? last.seconds.toFixed(1) : '–'}<small>s</small></div><div className="k">last hiss</div></div>
            <div className="stat"><div className="v">{last ? last.steadiness : '–'}</div><div className="k">steadiness (of 100)</div></div>
          </div>
          <div className="eyebrow" style={{ margin: '8px 0 10px' }}>Last {recent.length || ''} hisses</div>
          {recent.length === 0 ? <p className="muted">Your hisses will show up here. They're saved in this browser only.</p> : (
            <div className="bars" role="img" aria-label="Recent hiss lengths">
              {recent.map((h, i) => (
                <div key={h.at + ':' + i} className="bar-col" title={`${h.seconds}s · steadiness ${h.steadiness}`}>
                  <div className="bar" style={{ height: `${(h.seconds / maxBar) * 100}%`, background: h.seconds >= best ? 'var(--gold)' : 'var(--belly)' }} />
                  <span>{h.seconds.toFixed(0)}</span>
                </div>
              ))}
              <div className="bar-target" style={{ bottom: `${(target / maxBar) * 100}%` }}><span>target {target}s</span></div>
            </div>
          )}
          <div className="tips">
            <h3>Getting more out of it</h3>
            <ul>
              <li>Hand on your belly: it should push out as you breathe in, and your shoulders shouldn't rise.</li>
              <li>Aim for steadiness over length. A wobbly 20 s is less useful than an even 15 s.</li>
              <li>Stop if you feel dizzy, and rest between rounds.</li>
            </ul>
            {history.length > 0 && <button className="chip" onClick={() => { localStorage.removeItem(KEY); setHistory([]); }}>Clear my hiss history</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
