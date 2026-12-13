import { useState } from 'react';
import { BreathOrb } from '../components/BreathOrb';
import { api } from '../lib/api';
import { go } from '../lib/router';

export function Landing() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const trySample = async () => {
    setBusy(true); setErr('');
    try { const s = await api.demo(); go(`/report/${s.id}`); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <>
      <section className="hero">
        <div>
          <div className="eyebrow">A breath coach for singers</div>
          <h1>See every <em>breath</em> you sing.</h1>
          <p className="lead">
            Sing to your laptop camera. Breath Map watches your chest and belly move, finds where you ran out of air,
            and marks the lyrics with where to breathe instead. No straps, no sensors, no teacher needed.
          </p>
          <div className="hero-ctas">
            <a className="btn btn-primary" href="#/setup">Start singing</a>
            <button className="btn btn-ghost" onClick={trySample} disabled={busy}>{busy ? <span className="spinner" /> : null} Try the sample song</button>
          </div>
          {err && <p className="notice" style={{ marginTop: 16 }}>Couldn't load the sample: {err}. Is the server running?</p>}
        </div>
        <BreathOrb />
      </section>

      <section className="masonry">
        <div className="tile t-coral">
          <div className="eyebrow">01 · Sing</div>
          <h3>Just your camera</h3>
          <p>Presage SmartSpectra reads chest and belly breathing from ordinary webcam video, in real time, on your own computer.</p>
        </div>
        <div className="tile t-paper">
          <div className="big">’</div>
          <h3 style={{ color: 'var(--ink)' }}>Breath marks on your lyrics</h3>
          <p>Like a voice teacher's pencil: keep this breath, add one here, you ran out there.</p>
        </div>
        <div className="tile t-mint">
          <div className="eyebrow">02 · See</div>
          <h3>Chest or belly?</h3>
          <p>Low belly breaths give you more air for long lines. See which one you actually use, breath by breath.</p>
        </div>
        <div className="tile t-lilac">
          <div className="eyebrow">03 · Practise</div>
          <h3>A coach that reads your data</h3>
          <p>An AI coach goes line by line through your take and picks drills for what went wrong, not generic tips.</p>
        </div>
        <div className="tile" style={{ background: 'var(--panel)' }}>
          <div className="big" style={{ color: 'var(--gold)' }}>0</div>
          <h3>Videos uploaded</h3>
          <p>Your video stays on your machine. Only breath numbers and your lyrics go to the coach.</p>
        </div>
        <div className="tile t-coral">
          <div className="eyebrow">For</div>
          <h3>Choir kids, shower singers, worship teams, open-mic nights</h3>
          <p>Anyone who has ever gasped halfway through a chorus.</p>
        </div>
      </section>
    </>
  );
}
