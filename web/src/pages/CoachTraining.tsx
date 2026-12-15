import { useEffect, useState } from 'react';
import { api, type TrainingStatus } from '../lib/api';
import { Loading } from '../components/Chrome';

export function CoachTraining() {
  const [data, setData] = useState<TrainingStatus | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.adaption().then(setData).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="center"><div className="notice">{err}</div></div>;
  if (!data) return <Loading>Loading coach training…</Loading>;
  return <CoachTrainingView data={data} />;
}

const LANG: Record<string, string> = { en: 'English', hi: 'Hindi', es: 'Spanish', fr: 'French', pt: 'Portuguese', ja: 'Japanese' };
const CHECKS: Record<string, string> = {
  valid: 'One JSON plan', grounded: 'Points at real lines', fixesRanOut: 'Fixes run-outs', naturalPlaces: 'Natural breath places',
  drillCount: '2–3 drills', specific: 'Quotes the singer', safe: 'No medical claims',
};
const pct = (x: number) => `${Math.round(x * 100)}%`;
const short = (id?: string) => (id ? id.slice(0, 8) : '–');

/** Breath Map's own coach, trained with Adaption: where its rows came from and how it scores. Rendered in tests. */
export function CoachTrainingView({ data }: { data: TrainingStatus }) {
  const { rows, quality: q, state: st } = data;
  const total = rows.training || rows.singerUp * 3 + rows.teacher + rows.invented;
  const langs = Object.entries(data.inventedLanguages).sort((a, b) => b[1] - a[1]);
  const best = q ? Math.max(...q.results.map((r) => r.mean)) : 0;
  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Under the hood · trained with Adaption</div>
        <h1>A coach of <em>its own</em></h1>
        <p className="lead">Plans the hosted coach agent wrote for simulated takes, singers' 👍 plans, and breath Q&amp;A that Adaption invented
          and translated become one dataset. Adaption's AutoScientist trains a small model on it, and every coach is scored on songs
          no training row used.</p>
      </header>

      <div className="stats">
        <div className="stat"><div className="v">{total.toLocaleString()}</div><div className="k">training rows</div></div>
        <div className="stat"><div className="v">{rows.teacher.toLocaleString()}</div><div className="k">agent plans kept · mean score {data.teacherScore ?? '–'}</div></div>
        <div className="stat"><div className="v">{rows.invented.toLocaleString()}</div><div className="k">invented Q&amp;A rows</div></div>
        <div className="stat"><div className="v">{rows.singerUp}</div><div className="k">singer 👍 plans (count ×3)</div></div>
        <div className="stat"><div className="v" style={{ color: 'var(--belly)' }}>{q?.winRate != null ? pct(q.winRate) : '–'}</div><div className="k">held-out takes where the last coach wins</div></div>
      </div>

      {q && (
        <>
          <div className="section-title"><h2>Before and after</h2><span className="muted">{q.takes} held-out takes · {new Date(q.at).toLocaleString()}</span></div>
          <div className="card" style={{ overflowX: 'auto' }}>
            <table className="drill-table">
              <thead><tr><th>Coach</th><th>Score</th>{Object.keys(q.results[0].checks).map((k) => <th key={k}>{CHECKS[k] ?? k}</th>)}</tr></thead>
              <tbody>{q.results.map((r) => (
                <tr key={r.coach}>
                  <td><code>{r.coach}</code></td>
                  <td><b style={{ color: r.mean === best ? 'var(--belly)' : undefined }}>{r.mean.toFixed(3)}</b></td>
                  {Object.values(r.checks).map((v, i) => <td key={i} style={{ color: v < 0.5 ? 'var(--red)' : undefined }}>{pct(v)}</td>)}
                </tr>
              ))}</tbody>
            </table>
            <p className="faint" style={{ marginTop: 10 }}>Score is the mean of seven checks on each plan, from 0 to 1. Ties count half in the win rate.</p>
          </div>
        </>
      )}

      <div className="grid-2" style={{ alignItems: 'start', marginTop: 24 }}>
        <div className="card">
          <div className="eyebrow">Adaption runs</div>
          <table className="drill-table">
            <tbody>
              <tr><td>Invented dataset</td><td><code>{short(st.lastInvent?.id as string | undefined ?? st.inventId)}</code>{st.inventId ? ' · running' : rows.invented ? ' · done' : ''}{st.lastInvent?.estimatedCredits != null ? ` · ${st.lastInvent.estimatedCredits} credits` : ''}</td></tr>
              <tr><td>Training dataset</td><td><code>{short(st.trainDatasetId)}</code>{rows.training ? ` · ${rows.training.toLocaleString()} rows uploaded` : ''}</td></tr>
              <tr><td>AutoScientist run</td><td><code>{short(st.runId ?? (st.lastRun?.id as string | undefined))}</code>{st.runId ? ' · training' : st.lastRun ? ` · done, best win rate ${st.lastRun.bestWinRate ?? '–'}` : ''}</td></tr>
              {st.runId && data.training && (
                <tr><td>Progress</td><td>iteration {data.training.iterations} of {data.training.maxIterations} · best win rate over the base model {data.training.bestWinRate ?? '–'}
                  <span className="tool-bar" style={{ display: 'block', marginTop: 6 }}><span style={{ width: `${Math.max(3, (data.training.iterations / data.training.maxIterations) * 100)}%` }} /></span></td></tr>
              )}
              <tr><td>Model</td><td>{(st.runModel ?? st.lastRun?.model ?? '–') as string}</td></tr>
              <tr><td>Checkpoint</td><td>{data.checkpoint ? `${(data.checkpoint.bytes / 1e6).toFixed(1)} MB LoRA adapter` : 'not yet'}</td></tr>
            </tbody>
          </table>
        </div>
        <div className="card">
          <div className="eyebrow">Invented Q&amp;A by language</div>
          {langs.length ? (
            <table className="drill-table"><tbody>{langs.map(([k, n]) => (
              <tr key={k}><td>{LANG[k] ?? k}</td><td>{n.toLocaleString()}</td><td style={{ width: '50%' }}><span className="tool-bar"><span style={{ width: `${(n / langs[0][1]) * 100}%` }} /></span></td></tr>
            ))}</tbody></table>
          ) : <p className="muted">Not invented yet.</p>}
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginTop: 24 }}>
        {data.examples.teacher && (
          <div className="card"><div className="eyebrow">A row from the coach agent</div>
            <PlanExample text={data.examples.teacher.completion} /></div>
        )}
        {data.examples.invented && (
          <div className="card"><div className="eyebrow">A row Adaption invented</div>
            <p><b>{data.examples.invented.prompt}</b></p><p className="muted" style={{ whiteSpace: 'pre-line' }}>{data.examples.invented.completion.replace(/\*\*/g, '')}</p></div>
        )}
      </div>
    </div>
  );
}

interface Plan { summary?: string; focus?: string[]; marks?: { line: number; after_word: number; kind: string; note?: string }[]; drills?: { drill_id: string; why?: string }[] }

/** One training completion as the singer would read it; raw text when it is not a plan. */
function PlanExample({ text }: { text: string }) {
  let p: Plan | null = null;
  try { p = JSON.parse(text) as Plan; } catch { /* not JSON */ }
  if (!p?.summary) return <pre className="example">{text}</pre>;
  return (
    <div className="plan-example">
      <p>{p.summary}</p>
      {p.focus?.length ? <ul>{p.focus.map((f, i) => <li key={i}>{f}</li>)}</ul> : null}
      <p className="faint">{p.marks?.length ?? 0} breath marks · drills: {p.drills?.map((d) => d.drill_id.replace(/_/g, ' ')).join(', ') || '–'}</p>
    </div>
  );
}
