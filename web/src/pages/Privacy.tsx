const rows: [string, string, string][] = [
  ['Camera video', 'The Breath Map server on the computer you run it on, which passes frames to the Presage SDK.', 'Not saved. Only the breathing numbers are kept.'],
  ['A video you upload', 'The local server, which reads its sound with ffmpeg and its breathing with the Presage SDK.', 'Deleted as soon as it has been read. Its sound is kept for replay until you delete the session.'],
  ['Presage SDK', 'Presage\'s servers, to check your API key and usage. Optional telemetry is off unless you set PRESAGE_TELEMETRY=true.', 'Per Presage\'s own terms.'],
  ['Heart rate (only if you turn it on)', 'Read by the Presage SDK from the same camera frames when PRESAGE_PULSE=true. Off by default.', 'In the session file as one number a second, until you delete it. Shown for practice only, never as a medical reading.'],
  ['Microphone loudness', 'The local server, as 50 numbers a second.', 'In the session file, until you delete it.'],
  ['Audio recording', 'The local server. If word timing is on, also Groq Whisper, to time the words.', 'In data/audio until you delete the session. Turn off with TRANSCRIBE_AUDIO=false.'],
  ['Lyrics and breath numbers', 'Groq, for the AI coach.', 'In the session file, until you delete it.'],
  ['Coach steps', 'Sentry, if you set SENTRY_DSN: prompts, tool calls, token counts. Turn off prompt text with SENTRY_RECORD_AI_IO=false.', 'Per your Sentry project settings.'],
];

export function Privacy() {
  return (
    <div className="page">
      <header className="page-head">
        <div className="eyebrow">Consent and data handling</div>
        <h1>Your camera, <em>your call.</em></h1>
        <p className="lead">Breath Map asks before it uses your camera or microphone, every take. Here is exactly where each piece of data goes.</p>
      </header>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead><tr><th>What</th><th>Where it goes</th><th>How long it's kept</th></tr></thead>
          <tbody>{rows.map(([a, b, c]) => <tr key={a}><td><b>{a}</b></td><td>{b}</td><td className="muted">{c}</td></tr>)}</tbody>
        </table>
      </div>
      <section className="steps-grid" style={{ marginTop: 24 }}>
        <article className="step-card"><h3>Consent</h3><p>Each take starts with a consent step. The camera and microphone turn on only after you tick it, and turn off when you press Stop.</p></article>
        <article className="step-card"><h3>Delete</h3><p>Every report has a Delete button that removes the session file and its audio. You can also empty the <code>data/</code> folder.</p></article>
        <article className="step-card"><h3>No accounts</h3><p>Breath Map has no sign-up and no tracking. The API keys belong to whoever runs it and live in their own <code>.env</code>.</p></article>
        <article className="step-card"><h3>Not medical</h3><p>Readings are estimates for singing practice. They are not a diagnosis and shouldn't be used as one.</p></article>
      </section>
    </div>
  );
}
