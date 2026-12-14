import { useState, type FormEvent } from 'react';
import type { ChatTurn, CoachFeedback, CoachReport, ReadingQuality } from '../../../shared/types';
import { api } from '../lib/api';

export function Drills({ report }: { report: CoachReport }) {
  return (
    <div className="drills">
      {report.drills.map((d) => (
        <article key={d.id} className="drill">
          <div className="eyebrow">{d.minutes} min{report.warmup === d.id ? ' · warm-up' : ''}</div>
          <h4>{d.name}</h4>
          <p className="muted" style={{ margin: 0 }}>{d.why}</p>
          <ol>{d.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </article>
      ))}
    </div>
  );
}

/** Was this advice useful? Saved with the take and sent to Sentry as feedback on this coach run's trace. */
export function CoachVote({ sessionId, initial }: { sessionId: string; initial?: CoachFeedback }) {
  const [fb, setFb] = useState<CoachFeedback | undefined>(initial);
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async (v: 'up' | 'down', withNote?: string) => {
    setBusy(true); setErr('');
    try { setFb(await api.feedback(sessionId, v, withNote)); setVote(null); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  if (fb) return <div className="coach-vote faint">{fb.vote === 'up' ? '👍 You found this helpful.' : '👎 You said this missed.'} Thanks: it goes to the coach's run log so bad advice gets fixed.</div>;
  return (
    <div className="coach-vote">
      <span className="faint">Was this advice useful?</span>
      <button className="chip" disabled={busy} aria-label="Helpful" onClick={() => void send('up')}>👍</button>
      <button className={`chip${vote === 'down' ? ' on' : ''}`} disabled={busy} aria-label="Not helpful" onClick={() => setVote('down')}>👎</button>
      {vote === 'down' && (
        <form className="chat-form" style={{ width: '100%' }} onSubmit={(e) => { e.preventDefault(); void send('down', note.trim() || undefined); }}>
          <input className="in" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was off? (optional)" maxLength={500} autoFocus />
          <button className="btn btn-primary btn-sm" disabled={busy}>Send</button>
        </form>
      )}
      {err && <span className="c-red" style={{ fontSize: 13 }}>{err}</span>}
    </div>
  );
}

/** How much to trust this reading, and the one framing fix that would help most. */
export function ReadingCard({ q, breaths }: { q: ReadingQuality; breaths: number }) {
  const label = { good: 'Clear reading', fair: 'Partial reading', poor: 'Weak reading' }[q.level];
  const color = { good: 'var(--belly)', fair: 'var(--gold)', poor: 'var(--red)' }[q.level];
  return (
    <div className="card reading-card">
      <div className="eyebrow">How well the camera saw you · Presage</div>
      <div className="reading-head"><span className="dot" style={{ background: color }} />{label}</div>
      <div className="reading-stats">
        <div><span className="v">{Math.round(q.coverage * 100)}%</span><span className="k">of the take had a breathing reading</span></div>
        {q.okShare !== null && <div><span className="v">{Math.round(q.okShare * 100)}%</span><span className="k">of the time your framing was right</span></div>}
        {breaths > 0 && <div><span className="v">{q.timedByMic} of {breaths}</span><span className="k">breaths timed by your microphone</span></div>}
      </div>
      {q.issues.length > 0
        ? <ul className="reading-issues">{q.issues.map((i) => <li key={i.code}>{i.advice} <span className="faint">({Math.round(i.share * 100)}% of the take)</span></li>)}</ul>
        : <p className="faint" style={{ margin: '10px 0 0', fontSize: 13 }}>The camera watches your chest and belly rise; the microphone tells it when you were silent, which is when a singer breathes.</p>}
    </div>
  );
}

export function CoachChat({ sessionId, initial }: { sessionId: string; initial: ChatTurn[] }) {
  const [chat, setChat] = useState<ChatTurn[]>(initial);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async (e: FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true);
    setChat((c) => [...c, { role: 'user', text: question, at: new Date().toISOString() }]);
    setQ('');
    try {
      const r = await api.chat(sessionId, question);
      setChat(r.chat);
    } catch (err) {
      setChat((c) => [...c, { role: 'coach', text: `Sorry, that didn't work (${(err as Error).message}).`, at: new Date().toISOString() }]);
    } finally {
      setBusy(false);
    }
  };
  const suggestions = ['Why did I run out on that line?', 'How do I breathe lower?', 'What should I practise tomorrow?'];
  return (
    <div className="card">
      <div className="chat">
        {chat.length === 0 && <div className="faint">Ask the coach anything about this take.</div>}
        {chat.map((t, i) => <div key={i} className={`bubble ${t.role}`}>{t.text}</div>)}
        {busy && <div className="bubble coach"><span className="spinner" /></div>}
      </div>
      {chat.length === 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {suggestions.map((s) => <button key={s} className="chip" onClick={() => setQ(s)}>{s}</button>)}
        </div>
      )}
      <form className="chat-form" onSubmit={ask}>
        <input className="in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the coach…" maxLength={500} />
        <button className="btn btn-primary btn-sm" disabled={busy || !q.trim()}>Ask</button>
      </form>
    </div>
  );
}
