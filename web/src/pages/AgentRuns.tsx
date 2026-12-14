import { useEffect, useState } from 'react';
import { api, type AgentRunsData, type RunRow } from '../lib/api';
import { Loading } from '../components/Chrome';

export function AgentRuns() {
  const [data, setData] = useState<AgentRunsData | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.agentRuns().then(setData).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="center"><div className="notice">{err}</div></div>;
  if (!data) return <Loading>Loading agent runs…</Loading>;
  return <AgentRunsView data={data} />;
}

const ms = (x: number | null) => (x == null ? '–' : x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
const usd = (x: number | null) => (x == null ? '–' : '$' + (x < 0.01 ? x.toFixed(5) : x.toFixed(3)));
const OUTCOME: Record<RunRow['run']['outcome'], [string, string]> = {
  finished: ['Finished', 'var(--belly)'],
  forced_finish: ['Made to finish', 'var(--gold)'],
  gave_up: ['Gave up, rules filled in', 'var(--gold)'],
  failed: ['Failed, rule coach used', 'var(--red)'],
};

/** The coach agent's own report card: speed, tokens, cost and what went wrong, run by run. Rendered in tests. */
export function AgentRunsView({ data }: { data: AgentRunsData }) {
  const { summary: s, rows } = data;
  const [open, setOpen] = useState<string | null>(rows[0] ? rows[0].createdAt + rows[0].sessionId : null);
  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Under the hood · traced with Sentry</div>
        <h1>How the <em>coach agent</em> is doing</h1>
        <p className="lead">Every time the AI coach reads a take, it runs a loop of model calls and tool calls, and each run is traced in Sentry.
          This page shows the same runs from this computer: how long they took, what they cost, and which tool calls failed.</p>
      </header>

      {rows.length === 0 ? (
        <div className="card"><p className="muted">No agent runs yet. Each coaching run appears here once a take is analysed with a Groq or Claude key set (or after <code>npm run check</code>).</p></div>
      ) : (
        <>
          <div className="stats">
            <div className="stat"><div className="v">{s.runs}</div><div className="k">agent runs</div></div>
            <div className="stat"><div className="v">{ms(s.medianLatencyMs)}</div><div className="k">median time · p95 {ms(s.p95LatencyMs)}</div></div>
            <div className="stat"><div className="v">{s.meanTokens?.toLocaleString() ?? '–'}</div><div className="k">tokens per run</div></div>
            <div className="stat"><div className="v" style={{ color: 'var(--gold)' }}>{usd(s.totalCostUsd)}</div><div className="k">estimated cost, all runs</div></div>
            <div className="stat"><div className="v" style={{ color: s.toolErrorRate ? 'var(--red)' : 'var(--belly)' }}>{s.toolErrorRate == null ? '–' : `${Math.round(s.toolErrorRate * 100)}%`}</div><div className="k">tool calls that failed</div></div>
            <div className="stat"><div className="v">{s.fallbacks + s.failed}</div><div className="k">model fallbacks + failures</div></div>
          </div>

          <div className="grid-2" style={{ alignItems: 'start', marginTop: 24 }}>
            <div className="card">
              <div className="eyebrow">Tools the agent called</div>
              <table className="drill-table">
                <thead><tr><th>Tool</th><th>Calls</th><th>Failed</th><th>Mean time</th></tr></thead>
                <tbody>{s.byTool.map((t) => (
                  <tr key={t.name}><td><code>{t.name}</code></td><td>{t.calls}</td><td style={{ color: t.errors ? 'var(--red)' : undefined }}>{t.errors}</td><td>{t.meanMs} ms</td></tr>
                ))}</tbody>
              </table>
            </div>
            <div className="card tips">
              <h3>Reading a run in Sentry</h3>
              <ul>
                <li>Search Sentry for the run's trace id. The trace starts at <code>breath_map.analyze_take</code>.</li>
                <li><code>invoke_agent breath_coach</code> holds the loop, with total tokens, cost and outcome as attributes.</li>
                <li>Each <code>chat</code> span is one model call (Groq or Claude) with its own token counts.</li>
                <li>Each <code>execute_tool</code> span shows the arguments the model sent and what the tool answered. A red one is a failed call, and its result says why.</li>
              </ul>
            </div>
          </div>

          <div className="section-title"><h2>Runs</h2><span className="muted">newest first</span></div>
          <div className="runs">
            {rows.map((r) => {
              const key = r.createdAt + r.sessionId;
              const [label, color] = OUTCOME[r.run.outcome];
              const isOpen = open === key;
              const toolMs = r.run.tools.reduce((m, t) => Math.max(m, t.ms), 0.1);
              return (
                <div key={key} className={`card run${isOpen ? ' open' : ''}`}>
                  <button className="run-head" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen}>
                    <span className="run-dot" style={{ background: color }} />
                    <span className="run-title">{r.title}{r.simulated ? ' · sample' : ''}</span>
                    <span className="run-meta">{label}</span>
                    <span className="run-meta">{ms(r.run.latencyMs)}</span>
                    <span className="run-meta">{(r.run.inputTokens + r.run.outputTokens).toLocaleString()} tok</span>
                    <span className="run-meta">{usd(r.run.costUsd)}</span>
                  </button>
                  {isOpen && (
                    <div className="run-body">
                      <div className="run-facts">
                        <span>Model <b>{r.run.model}</b>{r.run.fallbackFrom ? ` (fell back from ${r.run.fallbackFrom})` : ''}</span>
                        <span><b>{r.run.rounds}</b> model calls</span>
                        <span><b>{r.run.tools.length}</b> tool calls</span>
                        <span>{r.run.inputTokens.toLocaleString()} in · {r.run.outputTokens.toLocaleString()} out</span>
                        {r.traceId && <span>Trace <code className="copyable" title="Click to copy" onClick={() => navigator.clipboard?.writeText(r.traceId!)}>{r.traceId}</code>{r.traceUrl && <> · <a href={r.traceUrl} target="_blank" rel="noreferrer">Open in Sentry ↗</a></>}</span>}
                        <a href={`#/report/${r.sessionId}`}>Open the take</a>
                      </div>
                      {r.run.error && <div className="notice" style={{ margin: '10px 0' }}>{r.run.error}</div>}
                      <ol className="tool-steps">
                        {r.run.tools.map((t, i) => (
                          <li key={i} className={t.ok ? '' : 'bad'}>
                            <code>{t.name}</code>
                            <span className="tool-bar"><span style={{ width: `${Math.max(3, (t.ms / toolMs) * 100)}%` }} /></span>
                            <span className="faint">{t.ms} ms</span>
                            {t.error && <span className="tool-err">{t.error}</span>}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="faint" style={{ marginTop: 16 }}>Cost is an estimate from list prices per million tokens: gpt-oss-120b $0.33 in / $0.71 out (Groq), Claude Opus 5.5 $4 / $20 (Anthropic), read December 2026. Set GROQ_PRICE_IN and GROQ_PRICE_OUT for other models.</p>
        </>
      )}
    </div>
  );
}
