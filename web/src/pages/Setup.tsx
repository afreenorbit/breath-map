import { useEffect, useState } from 'react';
import type { Health } from '../../../shared/types';
import { api } from '../lib/api';
import { go } from '../lib/router';

const SAMPLE = `Amazing grace, how sweet the sound
That saved a wretch like me
I once was lost, but now am found
Was blind, but now I see`;

export function Setup() {
  const [title, setTitle] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [agree, setAgree] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.health().then(setHealth).catch(() => setHealth(null)); }, []);

  const start = async () => {
    setBusy(true); setErr('');
    try { const s = await api.create(title || 'Untitled song', lyrics); go(`/live/${s.id}`); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  const f = health?.features;
  return (
    <div className="grid-2" style={{ marginTop: 24 }}>
      <div className="card">
        <div className="eyebrow">Step 1 · Your song</div>
        <h2 style={{ fontSize: 34, margin: '8px 0 20px' }}>What are you singing?</h2>
        <div className="form-row">
          <label className="lbl" htmlFor="t">Song title</label>
          <input id="t" className="in" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Amazing Grace" />
        </div>
        <div className="form-row">
          <label className="lbl" htmlFor="l">Lyrics, one line per sung line</label>
          <textarea id="l" className="in" value={lyrics} onChange={(e) => setLyrics(e.target.value)} placeholder="Paste the lyrics you'll sing…" />
          <button className="chip" style={{ justifySelf: 'start' }} onClick={() => { setTitle('Amazing Grace'); setLyrics(SAMPLE); }}>Use “Amazing Grace” (public domain)</button>
        </div>
      </div>

      <div className="card consent">
        <div className="eyebrow">Step 2 · Consent and your data</div>
        <h2 style={{ fontSize: 28 }}>Before you start</h2>
        <ul style={{ paddingLeft: 18, margin: 0 }}>
          <li><b>Camera and microphone</b> are used only while you record. Video frames go to the Breath Map server running on <i>this computer</i>, which runs the Presage SDK.</li>
          <li><b>Presage</b> checks your API key and usage with Presage's servers. Its optional telemetry is turned <b>off</b> by default (PRESAGE_TELEMETRY=false).</li>
          <li><b>The AI coach</b> (Groq) receives breathing numbers and your lyrics, never video. If word timing is on, your <b>audio recording</b> is sent to Groq Whisper to time the words.</li>
          <li><b>Sentry</b> (if set up) receives traces of the coach's steps: prompts, tool calls and token counts. No audio or video.</li>
          <li>Sessions are saved in <code>data/</code> on this computer. You can delete any session from its report.</li>
          <li>This is a practice tool, not a medical device. Readings are estimates.</li>
        </ul>
        <label className="check">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I understand and agree to use my camera and microphone for this session.</span>
        </label>
        {health && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="chip"><span className="dot" style={{ background: f?.presage && health.presageSdk === 'loaded' ? 'var(--belly)' : 'var(--red)' }} />Breathing {f?.presage ? (health.presageSdk === 'loaded' ? 'on' : 'SDK missing') : 'needs Presage key'}</span>
            <span className="chip"><span className="dot" style={{ background: f?.coachAgent ? 'var(--belly)' : 'var(--gold)' }} />Coach {f?.coachAgent ? 'AI' : 'basic'}</span>
            <span className="chip"><span className="dot" style={{ background: f?.sentry ? 'var(--belly)' : 'var(--faint)' }} />Tracing {f?.sentry ? 'on' : 'off'}</span>
          </div>
        )}
        {health && !f?.presage && <div className="notice">No Presage key yet, so this take can only find your phrases from the microphone. Add PRESAGE_API_KEY to .env for breathing.</div>}
        {err && <div className="notice">{err}</div>}
        <button className="btn btn-primary" disabled={!agree || !lyrics.trim() || busy} onClick={start}>Continue to the camera</button>
      </div>
    </div>
  );
}
