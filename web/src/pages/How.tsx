import { Pipeline } from '../components/Pipeline';

const tools = [
  ['get_overview', 'Song stats: breaths, phrase lengths, how often you ran out, chest vs belly share.'],
  ['find_problem_spots', 'Ranked list of trouble: ran out of air, catch breaths, very long phrases, chest breathing.'],
  ['get_line_detail', 'One lyric line: its words with timings, where you breathed, how much air was left at the end.'],
  ['place_breath_mark', 'Writes a mark on the lyric sheet: keep, add, move or ran out, after a given word. Validated against the real words.'],
  ['prescribe_drill', 'Picks a drill from a fixed library of seven, with a reason tied to your take.'],
  ['finish', 'Short summary, up to three things to focus on next time.'],
];

export function How() {
  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">How it works</div>
        <h1>From a webcam to a <em>marked-up</em> lyric sheet.</h1>
        <p className="lead">Every step below runs on real signals from your take. Nothing on the report is a stock tip.</p>
      </header>

      <div className="card pipe-card"><Pipeline /></div>

      <section className="steps-grid">
        <article className="step-card">
          <div className="step-n">1</div>
          <h3>Read breathing from video</h3>
          <p>The browser sends 480×360 frames at 24 fps over a WebSocket to the local server, which feeds them to the
            Presage SmartSpectra SDK. Presage returns two breathing traces: one for the <b className="c-chest">chest</b> (upper torso)
            and one for the <b className="c-belly">belly</b> (lower torso), plus a breathing rate and live positioning hints.</p>
        </article>
        <article className="step-card">
          <div className="step-n">2</div>
          <h3>Find phrases from the microphone</h3>
          <p>Loudness is sampled 50 times a second. A threshold set between your noise floor and your loud singing splits
            the take into sung phrases, merging gaps shorter than 0.18 s so a consonant doesn't break a phrase.</p>
        </article>
        <article className="step-card">
          <div className="step-n">3</div>
          <h3>Find each breath</h3>
          <p>Both traces are resampled to 10 Hz and detrended. Each trace's sign is checked against the singing (air goes
            down while you sing), so a flipped camera reading can't fool it. Inhales are rises with hysteresis. A breath
            under 0.35 s or less than 40% deep is a <i>catch breath</i>.</p>
        </article>
        <article className="step-card">
          <div className="step-n">4</div>
          <h3>Spot where you ran out</h3>
          <p>An "air left" curve runs from the 5th to the 95th percentile of your breathing. A phrase that ends with less than
            12% air, or fades in loudness by over 40% and is followed by a catch breath, is marked <b className="c-red">ran out</b>.</p>
        </article>
        <article className="step-card">
          <div className="step-n">5</div>
          <h3>Put breaths on the words</h3>
          <p>Groq Whisper gives word timings from your audio, matched to your lyrics with a small look-ahead. Without it,
            syllable counts spread each phrase over its line. Breaths are placed after the exact word you breathed at.</p>
        </article>
        <article className="step-card">
          <div className="step-n">6</div>
          <h3>Coach agent decides</h3>
          <p>An LLM agent on Groq (gpt-oss-120b) works in a tool loop of up to 8 rounds. It must look at your data before it
            writes, every mark is checked against real words, and bad tool calls get an error back instead of crashing.</p>
        </article>
      </section>

      <section className="split">
        <div>
          <div className="eyebrow">The coach's tools</div>
          <h2>An agent, not a prompt.</h2>
          <p className="muted">The coach can only change your report through these tools. If Groq is down or slow, a rule-based coach
            gives the same kind of report, so a take is never lost.</p>
        </div>
        <div className="tool-list">
          {tools.map(([name, what]) => (
            <div key={name} className="tool-row"><code>{name}</code><span>{what}</span></div>
          ))}
        </div>
      </section>

      <section className="split">
        <div>
          <div className="eyebrow">Observability</div>
          <h2>Every coaching run is a Sentry trace.</h2>
          <p className="muted">With a Sentry DSN set, analysing a take is one trace: <code>breath_map.analyze_take</code> holds the Whisper step, the
            breath analysis (with signal-quality attributes such as samples, run-outs and belly share), and the coach. Each coaching run is a <code>gen_ai.invoke_agent</code> span with a child span per model
            call and per tool call (<code>gen_ai.execute_tool</code>). You see the arguments the model chose, what the tool returned, failed
            tool calls, the model used and tokens in and out. The session id is the conversation id, so follow-up chat lands in the same thread.</p>
        </div>
        <div className="trace-mock" aria-label="Example trace">
          {[
            ['analyze_take', 0, 100, 'var(--paper)'],
            ['breath_analysis', 0, 3, 'var(--chest)'],
            ['invoke_agent breath_coach', 4, 96, 'var(--lilac)'],
            ['chat openai/gpt-oss-120b', 2, 22, 'var(--gold)'],
            ['execute_tool get_overview', 25, 4, 'var(--belly)'],
            ['execute_tool find_problem_spots', 30, 4, 'var(--belly)'],
            ['chat openai/gpt-oss-120b', 36, 20, 'var(--gold)'],
            ['execute_tool get_line_detail ✕', 58, 3, 'var(--red)'],
            ['execute_tool place_breath_mark', 63, 4, 'var(--belly)'],
            ['chat openai/gpt-oss-120b', 69, 24, 'var(--gold)'],
            ['execute_tool finish', 95, 3, 'var(--belly)'],
          ].map(([label, left, width, color], i) => (
            <div key={i} className="trace-row">
              <span className="trace-label" style={{ paddingLeft: i === 0 ? 0 : i <= 2 ? 12 : 24 }}>{label}</span>
              <span className="trace-track"><span className="trace-bar" style={{ left: `${left}%`, width: `${width}%`, background: color as string }} /></span>
            </div>
          ))}
          <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>Illustration of the span tree. Your real traces show in Sentry under Traces and AI Agents, and the <a href="#/agent">Agent runs</a> page lists each run's time, tokens, cost and failed tool calls.</div>
        </div>
      </section>

      <section className="card" style={{ marginTop: 32 }}>
        <div className="eyebrow">Checked against real singing</div>
        <h2 style={{ marginTop: 8 }}>How we test the breath finder</h2>
        <p className="muted">The University of Rochester's URSing dataset (CC BY 4.0) has videos of singers with separate vocal tracks.
          <code> npm run ursing:check</code> runs Presage on a URSing video, finds the silent gaps in the vocal track, and reports what
          share of detected breaths start in a real gap (precision) and what share of gaps got a breath (recall). Over five singers (305 s), the
          camera alone put a breath in 53% of silent gaps. Timing each camera rise with the silent windows the microphone heard
          raises that to 80%, with 86% of breaths in a gap; with deliberately wrong windows it scores 60%, so the gain comes from
          the timing. <code>npm run quality</code> scores this on every push, and the unit tests also check the
          analysis on a simulated take with known answers.</p>
      </section>
    </div>
  );
}
