const rows: [string, string, string][] = [
  ['Camera video', 'The Breath Map server on the computer you run it on, which passes frames to the Presage SmartSpectra SDK running inside that server.', 'Not saved. Only the breathing numbers are kept.'],
  ['What the Presage SDK sends to Presage', 'Presage\'s servers, over HTTPS, signed with the API key in .env: the SDK tracks you on this computer and sends Presage processed data to get the breathing reading back, and Presage counts the scan time against that key. We measured a 40 s video: one HTTPS connection to one Presage host, and about 2 KB sent per frame, far less than a frame itself (690 KB raw), so whole frames are not uploaded. Presage\'s docs do not list what that data contains.', 'Per Presage\'s terms and privacy policy.'],
  ['Presage SDK telemetry', 'Off in Breath Map (PRESAGE_TELEMETRY=false by default, although the SDK\'s own default is on). Turned on, Presage receives session summaries and device readiness reports, but no frames or breathing values.', 'Presage says these reports have no automatic expiry.'],
  ['A video you upload', 'The local server, which reads its sound with ffmpeg and its breathing with the Presage SDK.', 'Deleted as soon as it has been read. Its sound is kept for replay until you delete the session.'],
  ['Heart rate (only if you turn it on)', 'Read by the Presage SDK from the same camera frames when PRESAGE_PULSE=true. Off by default.', 'In the session file as one number a second, until you delete it. Shown for practice only, never as a medical reading.'],
  ['Live coach cues', 'Worked out in your browser from the breathing Presage returns. Only a count of each cue shown goes to the local server, and to Sentry if it is on.', 'The counts are in the session file until you delete it.'],
  ['Low and slow game', 'Camera only, no microphone. Frames go to the local server and the Presage SDK, the same as a take. The server saves nothing; scores stay in your browser.', 'Scores until you clear them on the game page.'],
  ['Microphone loudness', 'The local server, as 50 numbers a second.', 'In the session file, until you delete it.'],
  ['Audio recording', 'The local server. If word timing is on, also Groq Whisper, to time the words.', 'In data/audio until you delete the session. Turn off with TRANSCRIBE_AUDIO=false.'],
  ['Lyrics and breath numbers (the AI coach)', 'One AI service, chosen by whoever runs Breath Map: Groq (default), Anthropic Claude (COACH_PROVIDER=claude), Adaption\'s hosted models (COACH_PROVIDER=adaption), or a coach model running on this computer (ADAPTION_TRAINED_URL, e.g. Ollama: nothing leaves the machine). With no AI key, a rule-based coach runs locally. Never video or audio.', 'In the session file, until you delete it. Each AI service keeps API requests under its own terms.'],
  ['"Ask the coach" follow-ups', 'Groq, with the take\'s breath numbers and lyrics. Without a Groq key, answered locally from the numbers.', 'In the session file, until you delete it.'],
  ['Coach feedback (👍 / 👎 and a note)', 'Saved with the take; sent to Sentry as user feedback if Sentry is on.', 'In the session file until you delete it; in Sentry per your project settings.'],
  ['Traces (Sentry)', 'Only if you set SENTRY_DSN: the coach\'s prompts, replies, tool calls and token counts; camera pipeline counts (frames, stalls, readiness codes). Never video, audio or request bodies. Turn off prompt and reply text with SENTRY_RECORD_AI_IO=false.', 'Per your Sentry project settings.'],
  ['Ask a coach (Q&A page)', 'Nothing is sent: the questions and answers ship with the app and are searched in your browser.', 'Not applicable.'],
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
        <article className="step-card"><h3>Consent</h3><p>Each take starts with a consent step, and the camera game has its own. The camera (and, for a take, the microphone) turns on only after you tick it, and turns off when you press Stop. The red REC light shows while it is on.</p></article>
        <article className="step-card"><h3>Delete</h3><p>Every report has a Delete button that removes the session file and its audio. You can also empty the <code>data/</code> folder.</p></article>
        <article className="step-card"><h3>No accounts</h3><p>Breath Map has no sign-up and no tracking. The API keys belong to whoever runs it and live in their own <code>.env</code>.</p></article>
        <article className="step-card"><h3>Not medical</h3><p>Readings are estimates for singing practice. They are not a diagnosis and shouldn't be used as one, and the coach is told never to give medical advice.</p></article>
        <article className="step-card"><h3>Only you, only on purpose</h3><p>Breath Map reads only the person in front of the camera after they press Start. It has no background or remote monitoring, and nothing runs when the page is closed.</p></article>
      </section>
    </div>
  );
}
