import { useEffect, useRef, useState } from 'react';
import type { RawSession } from '../../../shared/types';
import { api } from '../lib/api';
import { go } from '../lib/router';
import { Loading } from '../components/Chrome';
import { Timeline } from '../components/Timeline';
import { AirLandscape } from '../components/AirLandscape';
import { LyricSheet } from '../components/LyricSheet';
import { CoachChat, CoachVote, Drills, ReadingCard } from '../components/Coach';
import { encouragement } from '../yourCode/encouragement';
import { HeartCard } from '../components/HeartCard';
import { CompareWith } from './Compare';

export function Report({ id }: { id: string }) {
  const [s, setS] = useState<RawSession | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get(id).then(setS).catch((e) => setErr(e.message)); }, [id]);

  if (err) return <div className="center"><div className="notice">{err}</div><a className="btn btn-ghost" href="#/">Home</a></div>;
  if (!s) return <Loading>Loading your breath map…</Loading>;
  if (!s.analysis || !s.coach) {
    return (
      <div className="center">
        <p className="muted">This take hasn't been analysed yet.</p>
        <button className="btn btn-primary" onClick={async () => setS(await api.analyze(id))}>Analyse it now</button>
      </div>
    );
  }
  return <ReportView s={s} onDeleted={() => go('/sessions')} />;
}

/** The report itself, given a fully analysed session (also rendered in tests). */
export function ReportView({ s, onDeleted }: { s: RawSession; onDeleted: () => void }) {
  const id = s.id;
  const a = s.analysis!, c = s.coach!, st = a.stats;
  const audioRef = useRef<HTMLAudioElement>(null);
  const [now, setNow] = useState<number | null>(null);
  const [view3d, setView3d] = useState(false);
  const [traceTpl, setTraceTpl] = useState<string | undefined>();
  useEffect(() => { api.health().then((h) => setTraceTpl(h.traceUrl)).catch(() => undefined); }, []);
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    let raf = 0;
    const tick = () => { setNow(el.currentTime); if (!el.paused) raf = requestAnimationFrame(tick); };
    const onPlay = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); };
    const onSeeked = () => setNow(el.currentTime);
    el.addEventListener('play', onPlay);
    el.addEventListener('seeked', onSeeked);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('play', onPlay); el.removeEventListener('seeked', onSeeked); };
  }, []);
  const seek = (t: number) => { const el = audioRef.current; if (el) { el.currentTime = Math.max(0, t); void el.play(); } };
  let line: string | null = null;
  try { line = encouragement(st); } catch { line = null; }
  line ??= st.ranOutCount === 0 ? 'You had air for every line. Nice planning.' : `Here's where your air went, and where to breathe instead.`;

  const remove = async () => {
    if (!confirm('Delete this session and its recording from this computer?')) return;
    await api.remove(id);
    onDeleted();
  };

  return (
    <>
      <div className="report-head">
        <div>
          <div className="eyebrow">{new Date(s.createdAt).toLocaleString()} {s.simulated ? '· simulated sample' : ''}</div>
          <h1>{s.title}</h1>
          <p className="muted" style={{ fontSize: 18, margin: '10px 0 0', maxWidth: 680 }}>{line}</p>
        </div>
        <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <CompareWith id={id} title={s.title} />
          <button className="btn btn-ghost" onClick={() => window.print()}>Print lyric sheet</button>
          <a className="btn btn-ghost" href={`/api/sessions/${id}/export.html`} download title="One HTML file with your marked lyrics, air chart and plan. No video or audio.">Send to your teacher</a>
          <a className="btn btn-ghost" href={`#/drill/${id}`}>Practise a line</a>
          <a className="btn btn-primary" href="#/setup">Sing again</a>
        </div>
      </div>
      {s.simulated && <div className="notice" style={{ marginBottom: 20 }}>This is a simulated session made to show how Breath Map works. The breathing and voice data are generated, not measured from a real singer.</div>}
      {!a.hasBreathing && <div className="notice" style={{ marginBottom: 20 }}>No breathing data in this take (no Presage key, or the camera couldn't see your chest), so only phrases from the microphone are shown.</div>}

      <div className="stats">
        <div className="stat"><div className="v">{a.phrases.length}</div><div className="k">phrases sung</div></div>
        <div className="stat"><div className="v">{st.breaths}</div><div className="k">breaths taken</div></div>
        <div className="stat"><div className="v" style={{ color: st.ranOutCount ? 'var(--red)' : 'var(--belly)' }}>{st.ranOutCount}</div><div className="k">times you ran out</div></div>
        <div className="stat"><div className="v" style={{ color: 'var(--belly)' }}>{Math.round(st.bellyShare * 100)}%</div><div className="k">breathing from the belly</div></div>
        <div className="stat"><div className="v">{st.longestPhraseSec.toFixed(1)}s</div><div className="k">longest phrase</div></div>
        <div className="stat"><div className="v" style={{ color: 'var(--gold)' }}>{st.supportScore ?? '–'}</div><div className="k">breath support score</div></div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
          <h3 style={{ fontSize: 22 }}>Your air, all song long</h3>
          <div className="legend">
            <span><span className="dot" style={{ background: 'var(--gold)' }} /> estimated air</span>
            <span><span className="dot" style={{ background: 'var(--lilac)' }} /> phrase</span>
            <span><span className="dot" style={{ background: 'var(--red)' }} /> ran out</span>
            <span><span className="dot" style={{ background: 'var(--belly)' }} /> breath</span>
          </div>
        </div>
        <Timeline a={a} duration={s.durationSec} now={now} onSeek={s.audioFile ? seek : undefined} />
        <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
          <button className="chip" aria-pressed={view3d} onClick={() => setView3d((v) => !v)}>{view3d ? 'Hide the 3D view' : 'See it in 3D'}</button>
        </div>
        {view3d && <AirLandscape a={a} duration={s.durationSec} now={now} />}
        {s.audioFile && (
          <div className="replay">
            <span className="eyebrow">Replay your take</span>
            <audio ref={audioRef} controls preload="metadata" src={`/api/sessions/${id}/audio`} />
            <span className="faint">Click the timeline to jump. The current line and word light up on your lyric sheet.</span>
          </div>
        )}
      </div>

      <div className="grid-2" style={{ marginTop: 24, alignItems: 'start' }}>
        <LyricSheet a={a} marks={c.marks} now={now} />
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div className="eyebrow">{c.by === 'agent' ? `AI coach · ${c.model}` : c.run?.outcome === 'failed' ? 'Coach (basic rules · the AI coach could not be reached)' : 'Coach (basic rules · add a Groq key for the AI coach)'}</div>
            <p style={{ fontSize: 17, marginBottom: 8 }}>{c.summary}</p>
            {c.focus.length > 0 && (
              <>
                <div className="lbl" style={{ marginTop: 12 }}>Next time, focus on</div>
                <ul style={{ paddingLeft: 18, margin: '8px 0 0' }}>{c.focus.map((f, i) => <li key={i} style={{ marginBottom: 6 }}>{f}</li>)}</ul>
              </>
            )}
            {c.usage && <div className="faint" style={{ fontFamily: 'var(--mono)', fontSize: 12, marginTop: 14 }}>{c.usage.inputTokens + c.usage.outputTokens} tokens{c.traceId ? ` · trace ${c.traceId.slice(0, 8)}` : ''}{c.traceId && traceTpl && /^[0-9a-f]{32}$/i.test(c.traceId) && <> · <a href={traceTpl.replace('{trace}', c.traceId)} target="_blank" rel="noreferrer">open in Sentry ↗</a></>} · <a href="#/agent">how it ran</a></div>}
            <CoachVote key={s.id} sessionId={s.id} initial={c.feedback} />
          </div>
          {a.quality && <ReadingCard q={a.quality} breaths={a.stats.breaths} />}
          {a.heart && <HeartCard h={a.heart} duration={s.durationSec} />}
          <CoachChat sessionId={s.id} initial={s.chat ?? []} />
        </div>
      </div>

      <div className="section-title"><h2>Your practice plan</h2><span className="muted">{c.drills.reduce((m, d) => m + d.minutes, 0)} minutes</span></div>
      <Drills report={c} />

      <div style={{ marginTop: 32, display: 'flex', gap: 10 }}>
        <button className="btn btn-danger btn-sm" onClick={remove}>Delete this session</button>
      </div>
    </>
  );
}
