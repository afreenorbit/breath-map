import { useEffect, useMemo, useState } from 'react';
import type { RawSession } from '../../../shared/types';
import { compareTakes, type LineCompare, type StatCompare } from '../../../shared/compare.js';
import { api, type SessionSummary } from '../lib/api';
import { go } from '../lib/router';
import { Loading } from '../components/Chrome';

const when = (s: { createdAt: string }) => new Date(s.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** #/compare/<earlier id>/<later id> */
export function Compare({ a, b }: { a: string; b?: string }) {
  const [pair, setPair] = useState<[RawSession, RawSession] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!b) { setErr('Pick a second take to compare with.'); return; }
    Promise.all([api.get(a), api.get(b)]).then(([x, y]) => {
      // Always show the earlier take first, so "better" means better since then.
      setPair(x.createdAt <= y.createdAt ? [x, y] : [y, x]);
    }).catch((e) => setErr(e.message));
  }, [a, b]);
  if (err) return <div className="page"><div className="notice">{err}</div></div>;
  if (!pair) return <Loading>Loading both takes…</Loading>;
  if (!pair[0].analysis || !pair[1].analysis) return <div className="page"><div className="notice">Both takes need to be analysed first. Open each report once, then come back.</div></div>;
  return <CompareView a={pair[0]} b={pair[1]} />;
}

export function CompareView({ a, b }: { a: RawSession; b: RawSession }) {
  const c = useMemo(() => compareTakes(a.analysis!, b.analysis!), [a, b]);
  const both = a.analysis!.hasBreathing && b.analysis!.hasBreathing;
  return (
    <div className="page compare">
      <header className="page-head">
        <div className="eyebrow">Compare two takes</div>
        <h1>{c.better >= c.worse && c.better ? <>Your breathing <em>moved forward.</em></> : <>Line by line, <em>side by side.</em></>}</h1>
        <p className="lead">{c.headline}</p>
        <div className="compare-takes">
          <a className="take-pill take-a" href={`#/report/${a.id}`}><span className="dot" /> {a.title} · {when(a)}</a>
          <span className="faint">then</span>
          <a className="take-pill take-b" href={`#/report/${b.id}`}><span className="dot" /> {b.title} · {when(b)}</a>
        </div>
        {(a.simulated || b.simulated) && <div className="notice" style={{ marginTop: 14 }}>One of these is a simulated sample take, so its numbers are generated, not measured.</div>}
        {!both && <div className="notice" style={{ marginTop: 14 }}>One take has no breathing data, so only phrase lengths and breath counts are compared.</div>}
      </header>

      <div className="stats compare-stats">{c.stats.map((s) => <StatDelta key={s.key} s={s} />)}</div>

      <div className="section-title"><h2>Every line</h2><span className="muted">{both ? 'Air across each line, stretched to the same width' : 'Breaths per line'}</span></div>
      <div className="compare-lines">{c.lines.map((l) => <LineRow key={l.index} l={l} />)}</div>

      <div style={{ marginTop: 28, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {c.lines.find((l) => l.verdict === 'worse' && l.b) && (() => {
          const worst = c.lines.find((l) => l.verdict === 'worse')!;
          const idx = b.analysis!.lines.findIndex((x) => x.text === worst.text);
          return idx >= 0 ? <a className="btn btn-primary" href={`#/drill/${b.id}/${idx}`}>Practise “{worst.text.slice(0, 28)}{worst.text.length > 28 ? '…' : ''}”</a> : null;
        })()}
        <a className="btn" href="#/progress">See all your progress</a>
      </div>
    </div>
  );
}

function StatDelta({ s }: { s: StatCompare }) {
  const fmt = (v: number | null) => (v === null ? '–' : `${v}${s.unit}`);
  const tone = s.improved === null ? '' : s.improved ? 'up' : 'down';
  return (
    <div className={`stat delta ${tone}`}>
      <div className="v">{fmt(s.b)}</div>
      <div className="k">{s.label}</div>
      <div className="was">{s.a === s.b ? 'same as before' : `was ${fmt(s.a)}`}</div>
    </div>
  );
}

const W = 220, H = 46;
function path(c: number[]) {
  return c.map((v, i) => `${i ? 'L' : 'M'}${((i / (c.length - 1)) * W).toFixed(1)},${(H - 3 - v * (H - 6)).toFixed(1)}`).join(' ');
}

function LineRow({ l }: { l: LineCompare }) {
  const badge = { better: 'Better', worse: 'Needs work', same: 'Same', missing: '–' }[l.verdict];
  return (
    <div className={`compare-line ${l.verdict}`}>
      <div className="cl-text">
        <div className="cl-lyric">{l.text}</div>
        <div className="cl-why">{l.why}</div>
      </div>
      {(l.curveA.length > 0 || l.curveB.length > 0) ? (
        <svg className="cl-curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Air across the line: ${l.why}`}>
          <line x1="0" x2={W} y1={H - 3 - 0.12 * (H - 6)} y2={H - 3 - 0.12 * (H - 6)} className="low" />
          {l.curveA.length > 0 && <path d={path(l.curveA)} className="ca" />}
          {l.curveB.length > 0 && <path d={path(l.curveB)} className="cb" />}
        </svg>
      ) : (
        <div className="cl-counts">{l.a ? `${l.a.phrases} → ` : ''}{l.b ? `${l.b.phrases} breath${l.b.phrases === 1 ? '' : 's'}` : ''}</div>
      )}
      <span className={`cl-badge ${l.verdict}`}>{badge}</span>
    </div>
  );
}

/** On a report: pick another analysed take to compare with (same song first). */
export function CompareWith({ id, title }: { id: string; title: string }) {
  const [list, setList] = useState<SessionSummary[] | null>(null);
  useEffect(() => { api.list().then(setList).catch(() => setList([])); }, []);
  const others = (list ?? []).filter((s) => s.id !== id && s.breaths !== null)
    .sort((x, y) => Number(y.title.toLowerCase() === title.toLowerCase()) - Number(x.title.toLowerCase() === title.toLowerCase()) || y.createdAt.localeCompare(x.createdAt));
  if (!others.length) return null;
  return (
    <label className="compare-with no-print">
      <span className="lbl">Compare with</span>
      <select defaultValue="" onChange={(e) => e.target.value && go(`/compare/${e.target.value}/${id}`)}>
        <option value="" disabled>another take…</option>
        {others.map((s) => <option key={s.id} value={s.id}>{s.title} · {when(s)}</option>)}
      </select>
    </label>
  );
}
