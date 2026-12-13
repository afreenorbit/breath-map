/** The Breath Map pipeline as an SVG diagram (used on How it works and in the README). */
const steps = [
  { x: 20, label: 'Camera + mic', sub: 'your laptop', color: 'var(--paper)' },
  { x: 200, label: 'Presage SDK', sub: 'chest + belly traces', color: 'var(--chest)' },
  { x: 380, label: 'Breath analysis', sub: 'inhales · phrases · run-outs', color: 'var(--belly)' },
  { x: 560, label: 'Lyric alignment', sub: 'Groq Whisper words', color: 'var(--gold)' },
  { x: 740, label: 'Coach agent', sub: 'Groq · 6 tools', color: 'var(--lilac)' },
  { x: 920, label: 'Your report', sub: 'marks + drills', color: 'var(--paper)' },
];

export function Pipeline() {
  return (
    <svg className="pipeline" viewBox="0 0 1080 250" role="img" aria-label="Camera and microphone feed the Presage SDK, then breath analysis, lyric alignment and the coach agent, which produce your report. Sentry traces the agent.">
      <defs>
        <marker id="pa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="rgba(255,255,255,.5)" /></marker>
        <linearGradient id="pflow" x1="0" x2="1"><stop offset="0" stopColor="#f5c26b" /><stop offset="1" stopColor="#a98bff" /></linearGradient>
      </defs>
      {steps.slice(0, -1).map((s, i) => (
        <line key={i} x1={s.x + 150} y1={70} x2={steps[i + 1].x - 6} y2={70} stroke="rgba(255,255,255,.35)" strokeWidth={1.5} markerEnd="url(#pa)" />
      ))}
      <line x1={40} y1={70} x2={1040} y2={70} stroke="url(#pflow)" strokeWidth={2} strokeDasharray="4 14" className="pipe-flow" opacity={0.7} />
      {steps.map((s) => (
        <g key={s.label}>
          <rect x={s.x} y={30} width={150} height={80} rx={18} fill="rgba(20,15,31,.92)" stroke={s.color} strokeOpacity={0.7} />
          <circle cx={s.x + 20} cy={52} r={5} fill={s.color} />
          <text x={s.x + 32} y={57} className="pt">{s.label}</text>
          <text x={s.x + 16} y={88} className="ps">{s.sub}</text>
        </g>
      ))}
      <path d="M815 110 V 168 H 690" fill="none" stroke="rgba(169,139,255,.6)" strokeDasharray="5 5" markerEnd="url(#pa)" />
      <rect x={470} y={142} width={214} height={56} rx={16} fill="rgba(169,139,255,.14)" stroke="rgba(169,139,255,.6)" />
      <text x={490} y={166} className="pt">Sentry traces</text>
      <text x={490} y={186} className="ps">agent · tools · tokens · errors</text>
      <text x={20} y={232} className="ps">Video frames stay on the computer running Breath Map. The coach gets breath numbers and lyrics, never video.</text>
    </svg>
  );
}
