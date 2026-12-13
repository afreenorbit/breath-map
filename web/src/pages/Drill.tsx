import { useEffect, useMemo, useRef, useState } from 'react';
import type { RawSession } from '../../../shared/types';
import { api } from '../lib/api';
import { go } from '../lib/router';
import { Loading } from '../components/Chrome';
import { planForLine, scoreAttempt, suggestLine, VoiceSegmenter, wordAt, type Attempt, type DrillScore, type LinePlan, type SegState } from '../lib/lineDrill';

const KEY = (id: string, line: number) => `breathmap.drill.v1.${id}.${line}`;
interface Saved { score: number; at: string; matched: number; extra: number; missed: number }
const loadSaved = (id: string, line: number): Saved[] => { try { return JSON.parse(localStorage.getItem(KEY(id, line)) ?? '[]'); } catch { return []; } };

export function Drill({ id, line }: { id: string; line?: string }) {
  const [s, setS] = useState<RawSession | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get(id).then(setS).catch((e) => setErr(e.message)); }, [id]);
  if (err) return <div className="center"><div className="notice">{err}</div><a className="btn btn-ghost" href="#/sessions">Your sessions</a></div>;
  if (!s) return <Loading>Loading the take…</Loading>;
  if (!s.analysis || !s.coach) return <div className="center"><p className="muted">Analyse this take first, then come back to practise a line.</p><a className="btn btn-primary" href={`#/report/${id}`}>Open the report</a></div>;
  const n = line != null && /^\d+$/.test(line) ? Number(line) - 1 : suggestLine(s.analysis);
  return <DrillView s={s} lineIndex={Math.max(0, Math.min(s.analysis.lines.length - 1, n))} />;
}

/** Practise one line: the plan, a pace guide, the mic, and a score. Rendered in tests without a mic. */
export function DrillView({ s, lineIndex }: { s: RawSession; lineIndex: number }) {
  const a = s.analysis!, c = s.coach!;
  const plan = useMemo(() => planForLine(a, c.marks, lineIndex), [a, c, lineIndex]);
  const [state, setState] = useState<SegState | 'idle'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [live, setLive] = useState<{ start: number; end: number }[]>([]);
  const [result, setResult] = useState<{ att: Attempt; score: DrillScore } | null>(null);
  const [saved, setSaved] = useState<Saved[]>(() => (typeof localStorage === 'undefined' ? [] : loadSaved(s.id, lineIndex)));
  const [err, setErr] = useState('');
  const stopRef = useRef<() => void>(() => undefined);
  const segRef = useRef<VoiceSegmenter | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  useEffect(() => () => stopRef.current(), []);

  const finish = (att: Attempt | null) => {
    stopRef.current();
    if (!att) { setState('idle'); setErr('No singing heard. Check the microphone and sing a little louder.'); return; }
    const score = scoreAttempt(plan, att);
    setResult({ att, score });
    setState('done');
    setSaved((prev) => {
      const next = [...prev, { score: score.score, at: new Date().toISOString(), matched: score.matched, extra: score.extra, missed: score.missed }].slice(-30);
      localStorage.setItem(KEY(s.id, lineIndex), JSON.stringify(next));
      return next;
    });
  };

  const start = async () => {
    setErr(''); setResult(null); setLive([]); setElapsed(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Float32Array(an.fftSize);
      const seg = new VoiceSegmenter();
      segRef.current = seg;
      const t0 = performance.now();
      const timer = window.setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        const rms = Math.sqrt(sum / buf.length);
        const t = (performance.now() - t0) / 1000;
        const done = seg.push(t, rms);
        setState(seg.state);
        setLevel(Math.min(1, rms / Math.max(seg.threshold * 4, 0.02)));
        const open = seg.openSince;
        const first = seg.segments[0]?.start ?? open;
        if (first != null) setElapsed(t - first);
        setLive([...seg.segments.map((g) => ({ start: g.start, end: g.end })), ...(open != null ? [{ start: open, end: t }] : [])]);
        if (seg.state === 'done') finish(done);
        // safety stop: twice the line length plus a margin
        else if (first != null && t - first > plan.lineSec * 2 + 6) finish(seg.finish());
      }, 20);
      stopRef.current = () => { clearInterval(timer); stream.getTracks().forEach((tr) => tr.stop()); void ctx.close(); stopRef.current = () => undefined; };
      setState('calibrating');
    } catch (e) {
      setErr(`Couldn't use the microphone: ${(e as Error).message}`);
    }
  };

  const hearOriginal = () => {
    const el = audioRef.current;
    if (!el || !plan.original) return;
    el.currentTime = Math.max(0, plan.original.start - 0.3);
    void el.play();
    const stopAt = plan.original.end + 0.4;
    const check = () => { if (el.currentTime >= stopAt) el.pause(); else if (!el.paused) requestAnimationFrame(check); };
    requestAnimationFrame(check);
  };

  const listening = state === 'calibrating' || state === 'ready' || state === 'voicing' || state === 'paused';
  const cursor = state === 'voicing' || state === 'paused' ? wordAt(plan, elapsed) : -1;
  const best = saved.reduce((b, x) => Math.max(b, x.score), 0);
  const ranOutLines = a.lines.filter((l) => l.phraseIndexes.some((i) => a.phrases[i]?.ranOut)).map((l) => l.index);

  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Practise a line · {s.title}</div>
        <h1>Sing line {lineIndex + 1}, <em>breathe at the marks</em></h1>
        <p className="lead">Your coach marked where to breathe. Sing just this line into the microphone. Breath Map hears where you stopped for air and checks it against the plan. No camera needed.</p>
      </header>

      <div className="line-pick" role="tablist" aria-label="Choose a line">
        {a.lines.map((l) => (
          <button key={l.index} role="tab" aria-selected={l.index === lineIndex}
            className={`chip${l.index === lineIndex ? ' on' : ''}${ranOutLines.includes(l.index) ? ' warn' : ''}`}
            onClick={() => go(`/drill/${s.id}/${l.index + 1}`)} title={l.text}>
            {String(l.index + 1).padStart(2, '0')}{ranOutLines.includes(l.index) ? ' ×' : ''}
          </button>
        ))}
      </div>

      <div className="card drill-line">
        <div className="drill-words" aria-live="off">
          {plan.words.map((w, i) => (
            <span key={i} className="drill-wordwrap">
              <span className={`drill-word${i < cursor ? ' sung' : ''}${i === cursor ? ' now' : ''}`}>{w}</span>
              {plan.breathAfter.includes(i + 1) && <span className={`drill-breath${cursor >= i + 1 ? ' due' : ''}`} title="Breathe here">’</span>}
              {plan.ranOutAfter.includes(i + 1) && !plan.breathAfter.includes(i + 1) && <span className="drill-ranout" title="You ran out of air here last time">×</span>}
            </span>
          ))}
        </div>
        <div className="drill-plan" aria-label="The plan, one bar per breath">
          {plan.chunks.map((ch, i) => (
            <div key={i} className="drill-chunk" style={{ flexGrow: ch.targetSec }}>
              <div className="bar-fill" />
              <span>{ch.targetSec.toFixed(1)} s</span>
            </div>
          ))}
        </div>
        <LiveBars live={live} lineSec={plan.lineSec} />
        <div className="drill-meta">
          <span>{`Sing it in ${plan.chunks.length} breath${plan.chunks.length > 1 ? 's' : ''}, about ${plan.lineSec.toFixed(1)} s`}</span>
          {plan.ranOutAfter.length > 0 && <span className="warn-text">You ran out of air on this line last time</span>}
          {!plan.original && <span className="faint">Pace estimated from syllables</span>}
        </div>
        <div className="drill-actions">
          {!listening
            ? <button className="btn btn-primary" onClick={start}>{result ? 'Sing it again' : 'Start: sing this line'}</button>
            : <button className="btn btn-ghost" onClick={() => finish(segRef.current?.finish() ?? null)}>I've finished</button>}
          {s.audioFile && plan.original && <button className="btn btn-ghost" onClick={hearOriginal}>Hear how you sang it</button>}
          <a className="btn btn-ghost" href={`#/report/${s.id}`}>Back to the report</a>
          <div className="mic-meter" aria-hidden><div style={{ width: `${level * 100}%` }} /></div>
        </div>
        <div className="ring-state" role="status">
          {state === 'idle' ? (err || 'Press start, stay quiet for a second while it listens to the room, then sing.')
            : state === 'calibrating' ? 'Listening to the room… stay quiet.'
            : state === 'ready' ? 'Ready. Take a low breath and sing the line.'
            : state === 'voicing' ? 'Singing…'
            : state === 'paused' ? 'Breath. Carry on, or stay quiet to finish.'
            : ''}
        </div>
        {s.audioFile && <audio ref={audioRef} preload="metadata" src={`/api/sessions/${s.id}/audio`} />}
      </div>

      {result && <DrillResult r={result.score} />}

      <div className="grid-2" style={{ marginTop: 24, alignItems: 'start' }}>
        <div className="card">
          <div className="eyebrow">This line, your tries</div>
          {saved.length === 0 ? <p className="muted">Your scores for this line show up here. They're saved in this browser only.</p> : (
            <div className="bars" role="img" aria-label="Scores for this line">
              {saved.slice(-12).map((x, i) => (
                <div key={x.at + i} className="bar-col" title={`${x.score} · ${new Date(x.at).toLocaleString()}`}>
                  <div className="bar" style={{ height: `${Math.max(4, x.score)}%`, background: x.score >= best ? 'var(--gold)' : 'var(--belly)' }} />
                  <span>{x.score}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card tips">
          <h3>How it scores you</h3>
          <ul>
            <li><b>60 points</b> for breathing where the plan says, minus 15 for each extra breath.</li>
            <li><b>25 points</b> for an even tone inside each breath.</li>
            <li><b>15 points</b> for not fading out at the end of a breath, which is the first sign of running low.</li>
          </ul>
          <p className="faint">It only listens to loudness, not pitch, and nothing leaves your browser.</p>
        </div>
      </div>
    </div>
  );
}

function LiveBars({ live, lineSec }: { live: { start: number; end: number }[]; lineSec: number }) {
  if (!live.length) return <div className="drill-you empty"><span>You</span></div>;
  const t0 = live[0]!.start;
  const span = Math.max(lineSec * 1.2, live.at(-1)!.end - t0);
  return (
    <div className="drill-you" aria-label="What you sang">
      <span>You</span>
      {live.map((g, i) => (
        <div key={i} className="drill-seg" style={{ left: `${((g.start - t0) / span) * 100}%`, width: `${((g.end - g.start) / span) * 100}%` }} />
      ))}
    </div>
  );
}

export function DrillResult({ r }: { r: DrillScore }) {
  const R = 54, C = 2 * Math.PI * R;
  return (
    <div className="card drill-result fade-in">
      <svg viewBox="0 0 140 140" className="drill-score" aria-label={`Score ${r.score} of 100`}>
        <circle cx={70} cy={70} r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth={12} />
        <circle cx={70} cy={70} r={R} fill="none" stroke="url(#dg)" strokeWidth={12} strokeLinecap="round" strokeDasharray={`${(C * r.score) / 100} ${C}`} transform="rotate(-90 70 70)" />
        <defs><linearGradient id="dg" x1="0" x2="1"><stop offset="0" stopColor="#3ddbb4" /><stop offset="1" stopColor="#f5c26b" /></linearGradient></defs>
        <text x={70} y={78} textAnchor="middle" className="ring-big" style={{ fontSize: 40 }}>{r.score}</text>
      </svg>
      <div>
        <h3 style={{ fontSize: 24 }}>{r.verdict}</h3>
        <p className="muted" style={{ margin: '8px 0 14px' }}>{r.tip}</p>
        <div className="drill-counts">
          <span><b>{r.matched}</b> of {r.breathsPlanned} planned breaths taken</span>
          <span><b>{r.extra}</b> extra</span>
          <span><b>{r.missed}</b> sung through</span>
        </div>
        {r.chunks.some((c) => c.sungSec != null) && (
          <table className="drill-table">
            <thead><tr><th>Chunk</th><th>Plan</th><th>You</th><th>Steady</th></tr></thead>
            <tbody>
              {r.chunks.map((c, i) => (
                <tr key={i}><td>{c.text}</td><td>{c.targetSec.toFixed(1)} s</td><td>{c.sungSec?.toFixed(1)} s{c.faded ? ' · faded' : ''}</td><td>{c.steadiness}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
