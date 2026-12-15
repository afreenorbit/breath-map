import { useEffect, useState } from 'react';
import { api, type CoachQaResult } from '../lib/api';
import { Loading } from '../components/Chrome';

const LANGS: [string, string][] = [['en', 'English'], ['hi', 'हिन्दी'], ['es', 'Español'], ['fr', 'Français'], ['pt', 'Português'], ['ja', '日本語']];
const PROMPTS = ['run out of air', 'quick breath', 'belly', 'lip trills', 'long phrase'];
const clean = (s: string) => s.replace(/\*\*/g, '');

/** Breath questions singers ask, answered like a voice teacher would, in six languages. */
export function AskCoach() {
  const [lang, setLang] = useState('en');
  const [q, setQ] = useState('');
  const [data, setData] = useState<CoachQaResult | null>(null);
  const [open, setOpen] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => api.coachQa(lang, q).then((d) => { setData(d); setOpen(0); }).catch(() => setData(null)), 150);
    return () => clearTimeout(t);
  }, [lang, q]);
  return <AskCoachView lang={lang} setLang={setLang} q={q} setQ={setQ} data={data} open={open} setOpen={setOpen} />;
}

export function AskCoachView({ lang, setLang, q, setQ, data, open, setOpen }: {
  lang: string; setLang: (l: string) => void; q: string; setQ: (q: string) => void; data: CoachQaResult | null; open: number; setOpen: (i: number) => void;
}) {
  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Ask a coach · {data ? data.total.toLocaleString() : '1,200'} answers in 6 languages · made with Adaption</div>
        <h1>Breathing questions, <em>answered</em></h1>
        <p className="lead">What singers ask a voice teacher about breath: running out of air, where to breathe, catch breaths, support and drills.
          Answers are short and practical, in your language. For pain or health worries they point you to a doctor or a voice teacher.</p>
      </header>

      <div className="qa-tabs" role="tablist">
        {LANGS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={lang === k} className={`chip${lang === k ? ' active' : ''}`} onClick={() => setLang(k)}>
            {label}{data?.counts[k] ? <span className="faint"> {data.counts[k]}</span> : null}
          </button>
        ))}
      </div>
      <input className="qa-search" placeholder="Search, e.g. run out of air" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search questions" />
      {lang === 'en' && !q && (
        <div className="qa-prompts">{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => setQ(p)}>{p}</button>)}</div>
      )}

      {!data ? <Loading>Loading answers…</Loading> : (
        <>
          <p className="muted" style={{ margin: '14px 0' }}>{data.matches.toLocaleString()} {data.matches === 1 ? 'answer' : 'answers'}{data.matches > data.items.length ? `, showing ${data.items.length}` : ''}</p>
          <div className="qa-list">
            {data.items.map((it, i) => (
              <div key={i} className={`card qa${open === i ? ' open' : ''}`}>
                <button className="qa-q" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>{clean(it.q)}</button>
                {open === i && <p className="qa-a">{clean(it.a)}</p>}
              </div>
            ))}
          </div>
        </>
      )}
      <p className="faint" style={{ marginTop: 20 }}>Questions and answers generated with Adaption's Adaptive Data and translated into Hindi, Spanish, French, Portuguese and Japanese. They are also part of the data used to train Breath Map's own coach.</p>
    </div>
  );
}
