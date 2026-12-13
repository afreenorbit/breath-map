import { useEffect, useMemo, useState } from 'react';
import { api, type SessionSummary } from '../lib/api';
import { Loading } from '../components/Chrome';
import { TrendChart } from '../components/TrendChart';

export function Progress() {
  const [list, setList] = useState<SessionSummary[] | null>(null);
  const [err, setErr] = useState('');
  const [includeSample, setIncludeSample] = useState(false);
  useEffect(() => { api.list().then(setList).catch((e) => setErr(e.message)); }, []);

  const takes = useMemo(() => (list ?? [])
    .filter((s) => (includeSample || !s.simulated) && s.breaths !== null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [list, includeSample]);

  if (err) return <div className="notice">{err}</div>;
  if (!list) return <Loading>Loading your takes…</Loading>;

  const label = (s: SessionSummary) => `${s.title} · ${new Date(s.createdAt).toLocaleDateString()}`;
  const series = (f: (s: SessionSummary) => number | null) => takes.map((s) => ({ label: label(s), value: f(s) }));
  const withBreath = takes.filter((s) => s.hasBreathing);
  const best = takes.reduce<SessionSummary | null>((b, s) => (s.longestPhraseSec !== null && (!b || (s.longestPhraseSec ?? 0) > (b.longestPhraseSec ?? 0)) ? s : b), null);
  const hasSample = list.some((s) => s.simulated);

  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Progress</div>
        <h1>Are your breaths <em>getting better?</em></h1>
        <p className="lead">Every analysed take adds a point. Sing the same song a few times this week and watch the lines move.</p>
        {hasSample && (
          <label className="check" style={{ display: 'inline-flex', marginTop: 8 }}>
            <input type="checkbox" checked={includeSample} onChange={(e) => setIncludeSample(e.target.checked)} />
            <span>Include sample takes (simulated data)</span>
          </label>
        )}
      </header>

      {takes.length === 0 ? (
        <div className="card empty">
          <h2>No takes yet</h2>
          <p className="muted">Record a take and it shows up here. You can also tick "Include sample takes" after trying the sample song.</p>
          <a className="btn btn-primary" href="#/setup">Record a take</a>
        </div>
      ) : (
        <>
          <div className="stats">
            <div className="stat"><div className="v">{takes.length}</div><div className="k">takes analysed</div></div>
            <div className="stat"><div className="v">{best?.longestPhraseSec?.toFixed(1) ?? '–'}s</div><div className="k">longest phrase{best ? ` (${best.title})` : ''}</div></div>
            <div className="stat"><div className="v">{takes.reduce((n, s) => n + (s.ranOut ?? 0), 0)}</div><div className="k">run-outs, all takes</div></div>
            <div className="stat"><div className="v">{withBreath.length}</div><div className="k">takes with breathing data</div></div>
          </div>
          <div className="trend-grid">
            <TrendChart title="Times you ran out of air" points={series((s) => s.ranOut)} color="var(--red)" better="down" />
            <TrendChart title="Longest phrase" unit="s" points={series((s) => s.longestPhraseSec)} color="var(--gold)" better="up" />
            <TrendChart title="Average phrase" unit="s" points={series((s) => s.meanPhraseSec)} color="var(--lilac)" better="up" />
            <TrendChart title="Breathing from the belly" unit="%" points={series((s) => (s.hasBreathing && s.bellyShare !== null ? Math.round(s.bellyShare * 100) : null))} color="var(--belly)" better="up" />
            <TrendChart title="Catch breaths" points={series((s) => s.catchBreaths)} color="var(--chest)" better="down" />
            <TrendChart title="Breath support score (your formula)" points={series((s) => s.supportScore)} color="var(--paper)" better="up" />
          </div>
          <div className="section-title"><h2>Takes</h2></div>
          <div className="take-list">
            {[...takes].reverse().map((s) => (
              <a key={s.id} className="take-row" href={`#/report/${s.id}`}>
                <span className="take-title">{s.title}{s.simulated ? <span className="chip" style={{ marginLeft: 8 }}>sample</span> : null}</span>
                <span className="muted">{new Date(s.createdAt).toLocaleString()}</span>
                <span>{s.ranOut ?? '–'} ran out</span>
                <span>{s.longestPhraseSec?.toFixed(1) ?? '–'}s longest</span>
                <span>{s.hasBreathing && s.bellyShare !== null ? `${Math.round(s.bellyShare * 100)}% belly` : 'no breathing'}</span>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
