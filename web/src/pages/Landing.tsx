import { useState } from 'react';
import { BreathScene } from '../components/BreathScene';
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
        <BreathScene />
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
          <h3>Videos sent to the coach</h3>
          <p>Video goes only to the Breath Map server on your computer. The coach sees breath numbers and lyrics. <a href="#/privacy">Where your data goes</a></p>
        </div>
        <div className="tile t-coral">
          <div className="eyebrow">For</div>
          <h3>Choir kids, shower singers, worship teams, open-mic nights</h3>
          <p>Anyone who has ever gasped halfway through a chorus.</p>
        </div>
      </section>

      <section className="split" style={{ alignItems: 'center' }}>
        <div>
          <div className="eyebrow">What a take gives you</div>
          <h2>Your lyrics, <em>pencilled in.</em></h2>
          <p className="muted">After you press Stop, Breath Map lines your breaths up with your words. Green ticks are breaths to keep, gold dashed ticks are
            breaths to add, red ones are where the air ran out. Hover a mark to see why.</p>
          <div className="hero-ctas" style={{ marginTop: 18 }}>
            <button className="btn btn-ghost" onClick={trySample} disabled={busy}>Open the sample report</button>
            <a className="btn btn-ghost" href="#/how">How it works</a>
          </div>
        </div>
        <div className="paper" aria-label="Example lyric sheet with breath marks">
          <h3>Amazing Grace · take 3</h3>
          <p className="lyric-line"><span className="num">1</span>Amazing grace, how sweet the sound <span className="mark kept">’<span className="tip">Good low breath. Keep it.</span></span></p>
          <p className="lyric-line"><span className="num">2</span>That saved <span className="mark add">’<span className="tip">Add a quick sip here so "like me" has air.</span></span> a wretch like me</p>
          <p className="lyric-line"><span className="num">3</span>I once was lost, <span className="mark kept">’<span className="tip">Your breath at the comma worked.</span></span> but now am found</p>
          <p className="lyric-line ran-out"><span className="num">4</span>Was blind, but now I see <span className="mark ran_out">×<span className="tip">Ran out here. Air was at 6%.</span></span></p>
        </div>
      </section>

      <section className="feature-band">
        <a className="feature" href="#/practice">
          <div className="eyebrow">No camera needed</div>
          <h3>Breath trainer</h3>
          <p>Time a steady hiss with your microphone and climb a 5-second ladder. A long even hiss is the control a long line needs.</p>
          <span className="feature-go">Open the trainer →</span>
        </a>
        <a className="feature" href="#/progress">
          <div className="eyebrow">Across takes</div>
          <h3>See yourself improve</h3>
          <p>Run-outs, longest phrase, and how much you breathe from the belly, charted take after take.</p>
          <span className="feature-go">See progress →</span>
        </a>
        <a className="feature" href="#/impact">
          <div className="eyebrow">Why it matters</div>
          <h3>A voice teacher's pencil, for everyone</h3>
          <p>Most people who sing never get lessons. Breath Map gives them the feedback a teacher would.</p>
          <span className="feature-go">Read about the impact →</span>
        </a>
      </section>

      <section className="built-on">
        <span className="faint">Built on</span>
        <span><b>Presage</b> SmartSpectra · breathing from video</span>
        <span><b>Groq</b> · coach agent and Whisper</span>
        <span><b>Sentry</b> · AI agent tracing</span>
      </section>
    </>
  );
}
