import { useState, type FormEvent } from 'react';
import type { ChatTurn, CoachReport } from '../../../shared/types';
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
