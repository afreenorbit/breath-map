import { useEffect, useState } from 'react';
import { api, type SessionSummary } from '../lib/api';
import { Loading } from '../components/Chrome';

export function Sessions() {
  const [list, setList] = useState<SessionSummary[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.list().then(setList).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="notice">{err}</div>;
  if (!list) return <Loading>Loading sessions…</Loading>;
  return (
    <>
      <div className="report-head"><h1>My sessions</h1><a className="btn btn-primary" href="#/setup">New take</a></div>
      {list.length === 0 && <p className="muted">No sessions yet. Sing something, or try the sample song from the home page.</p>}
      <div className="sessions">
        {list.map((s) => (
          <a key={s.id} className="session-card" href={`#/report/${s.id}`}>
            <div className="eyebrow">{new Date(s.createdAt).toLocaleDateString()} {s.simulated ? '· sample' : ''}</div>
            <h3>{s.title}</h3>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="chip">{Math.round(s.durationSec)}s</span>
              {s.breaths !== null && <span className="chip">{s.breaths} breaths</span>}
              {s.ranOut !== null && <span className="chip"><span className="dot" style={{ background: s.ranOut ? 'var(--red)' : 'var(--belly)' }} />{s.ranOut} ran out</span>}
            </div>
          </a>
        ))}
      </div>
    </>
  );
}
