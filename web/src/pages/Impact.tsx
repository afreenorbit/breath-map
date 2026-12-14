export function Impact() {
  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Why this matters</div>
        <h1>Breath is the part of singing <em>nobody can see.</em></h1>
        <p className="lead">Pitch apps show you every wrong note. But when a line falls apart, the cause is often earlier:
          a breath taken too late, too shallow, or too high in the chest. That's what Breath Map makes visible.</p>
      </header>

      <section className="impact-grid">
        <div className="tile t-coral">
          <div className="eyebrow">The problem</div>
          <h3>"I always run out on that line."</h3>
          <p>Singers know where it hurts, but not why. Was the breath before it too small? Was it in the wrong place?
            Without a teacher watching, you just try again and hope.</p>
        </div>
        <div className="tile t-paper">
          <div className="eyebrow" style={{ color: '#b07a1d' }}>What teachers do</div>
          <h3 style={{ color: 'var(--ink)' }}>A pencil tick on the score</h3>
          <p>Voice teachers and choir directors mark breath points on the music and watch whether the belly or the shoulders move.
            Lessons cost money and time, and most people who sing never get them.</p>
        </div>
        <div className="tile t-mint">
          <div className="eyebrow">What Breath Map does</div>
          <h3>The same pencil, from a webcam</h3>
          <p>It measures chest and belly breathing on every take, marks your lyrics with where you breathed and where you should,
            and gives drills for the exact problem it saw.</p>
        </div>
      </section>

      <section className="facts">
        <div className="eyebrow">What the research says</div>
        <div className="facts-grid">
          <figure className="fact">
            <div className="fact-num">54 million</div>
            <figcaption>adults and children in the US sing in choruses, about 17% of people, up from 14% in 2008. Most of them
              practise their parts alone, between rehearsals.
              <cite><a href="https://chorusamerica.org/sites/default/files/CIS_SingingforaLifetime_pressrelease_final.pdf" target="_blank" rel="noreferrer">Chorus America, Chorus Impact Study, 2019</a></cite>
            </figcaption>
          </figure>
          <figure className="fact">
            <div className="fact-num">More belly</div>
            <figcaption>Trained classical singers drew more of their lung volume from the abdomen while singing than untrained
              people, though both breathed the same way at rest. That chest-versus-belly split is exactly what Breath Map reads.
              <cite><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4861272" target="_blank" rel="noreferrer">Salomoni, van den Hoorn &amp; Hodges, PLoS ONE, 2016</a></cite>
            </figcaption>
          </figure>
          <figure className="fact">
            <div className="fact-num">Before the note</div>
            <figcaption>The same study found the trained singers' belly wall moved inward just before each sung phrase. Good
              breathing happens before the sound starts, which is why Breath Map marks the breath, not the note.
              <cite><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4861272" target="_blank" rel="noreferrer">Salomoni et al., 2016</a></cite>
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="before-after">
        <div className="ba-col">
          <div className="eyebrow">Before</div>
          <div className="paper ba-paper">
            <p className="lyric-line">Amazing grace, how sweet the sound</p>
            <p className="lyric-line ran-out">That saved a wretch like me</p>
            <p className="ba-note">Ran out of air on "like me", again. No idea why.</p>
          </div>
        </div>
        <div className="ba-arrow" aria-hidden>→</div>
        <div className="ba-col">
          <div className="eyebrow">After one take</div>
          <div className="paper ba-paper">
            <p className="lyric-line">Amazing grace, how sweet the sound <span className="mark kept">’</span></p>
            <p className="lyric-line">That saved <span className="mark add">’</span> a wretch like me</p>
            <p className="ba-note">The breath before line 2 was a quick chest gasp. Add a low sip after "saved", then do 4 rounds of the hiss count.</p>
          </div>
        </div>
      </section>

      <section className="who">
        <div className="eyebrow">Who it's for</div>
        <h2>Anyone who sings without a coach in the room.</h2>
        <div className="who-grid">
          {[
            ['Choir and worship singers', 'Learn the director\'s breath marks at home, and see whether you actually took them.'],
            ['Music students', 'Practise exam and audition pieces between lessons, and bring your report to your teacher.'],
            ['Hobby and karaoke singers', 'Find out why the chorus falls apart, without paying for a lesson first.'],
            ['Voice teachers', 'Give students homework you can check: a report per take, with the breath marks you asked for.'],
          ].map(([h, p]) => (
            <div key={h} className="who-card"><h3>{h}</h3><p className="muted">{p}</p></div>
          ))}
        </div>
      </section>

      <section className="split">
        <div>
          <div className="eyebrow">What you get from one take</div>
          <h2>Specific, not generic.</h2>
        </div>
        <ul className="ticks">
          <li>Every breath on a timeline, coloured by chest or belly.</li>
          <li>Each line where you ran out of air, underlined.</li>
          <li>Breath marks on the words: keep, add, move.</li>
          <li>Two to four drills chosen for what went wrong, with steps.</li>
          <li>A coach you can ask "why did line 3 go wrong?" who answers from your numbers.</li>
          <li>Progress across takes: fewer run-outs, longer phrases, more belly.</li>
        </ul>
      </section>

      <section className="split">
        <div>
          <div className="eyebrow">Where this could go</div>
          <h2>From one singer to a whole choir.</h2>
        </div>
        <ul className="ticks">
          <li>Voice teachers assign breath marks as homework, and see each student's report after practice.</li>
          <li>Choir directors share one marked score; every singer checks their own breathing against it.</li>
          <li>Music schools and exam boards use it for practice between lessons.</li>
          <li>A phone version, since every singer already has a camera in their pocket.</li>
        </ul>
      </section>

      <section className="card honest">
        <div className="eyebrow">What we don't claim</div>
        <p>Breath Map is a practice tool, not a medical device. It doesn't diagnose anything about your voice or lungs, and the
          readings are estimates from video that depend on light, framing and clothing. If singing hurts, or you're short of breath
          when you're not singing, please see a doctor or a voice specialist.</p>
      </section>

      <div className="cta-band">
        <h2>Find your next breath.</h2>
        <div className="hero-ctas"><a className="btn btn-primary" href="#/setup">Start singing</a><a className="btn btn-ghost" href="#/practice">Try the breath trainer</a></div>
      </div>
    </div>
  );
}
