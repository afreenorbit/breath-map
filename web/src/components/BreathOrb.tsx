export function BreathOrb() {
  return (
    <div className="orb-wrap" aria-hidden>
      <div className="orb-ring" />
      <div className="orb-ring r2" />
      <div className="orb" />
      <div className="floating f1"><span className="dot" style={{ background: 'var(--belly)' }} /> &nbsp;Belly breath · deep</div>
      <div className="floating f2"><span className="dot" style={{ background: 'var(--red)' }} /> &nbsp;Ran out on “like me”</div>
      <div className="orb-label"><span className="in">BREATHE IN</span><span className="out">SING IT OUT</span></div>
    </div>
  );
}
