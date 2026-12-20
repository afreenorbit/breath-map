import type { Cue, LiveRead } from '../lib/liveCoach';
import { BELLY_LED, LOW_BELLY } from '../lib/liveCoach';

const DOT: Record<Cue['kind'], string> = { low_air: 'var(--red)', belly: 'var(--chest)', good: 'var(--belly)', long_phrase: 'var(--gold)' };
const breathColor = (belly: number) => (belly >= BELLY_LED ? 'var(--belly)' : belly < LOW_BELLY ? 'var(--chest)' : 'var(--gold)');

/** What the live coach sees in Presage's breathing right now: a cue, the air left, and each breath so far. */
export function LiveCoachCard({ read, cue, settling }: { read: LiveRead; cue: Cue | null; settling: boolean }) {
  const recent = read.breaths.slice(-12);
  return (
    <div className="card live-coach" style={{ padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <div className="eyebrow">Live coach · from your breathing</div>
        {read.streak > 1 && <span className="chip"><span className="dot" style={{ background: 'var(--belly)' }} />{read.streak} belly breaths in a row</span>}
      </div>
      <div className={`live-cue${cue ? ` cue-${cue.kind}` : ''}`} role="status" aria-live="polite">
        <span className="dot" style={{ background: cue ? DOT[cue.kind] : 'var(--faint)' }} />
        {cue ? cue.text : settling ? 'Getting a read on your breathing…' : read.breaths.length ? 'Listening. Keep singing.' : 'Take a low breath and start singing.'}
      </div>
      <div className="air-gauge" aria-label={read.air === null ? 'Air left: not known yet' : `About ${Math.round(read.air * 100)}% of the last breath left`}>
        <span>air left</span>
        <div className="air-track"><div className="air-fill" style={{ width: `${(read.air ?? 0) * 100}%`, background: read.air !== null && read.air < 0.2 ? 'var(--red)' : 'var(--belly)' }} /></div>
        <span className="mono">{read.air === null ? '–' : `${Math.round(read.air * 100)}%`}</span>
      </div>
      <div className="breath-beads" aria-label={`${read.breaths.length} breaths so far`}>
        <span>breaths</span>
        <div>
          {recent.length === 0 ? <span className="faint">none yet</span> : recent.map((b) => (
            <span key={b.start} className="bead" title={`${Math.round(b.belly * 100)}% belly`}
              style={{ background: breathColor(b.belly), width: 10 + Math.min(1, b.depth) * 12, height: 10 + Math.min(1, b.depth) * 12 }} />
          ))}
        </div>
        <span className="mono">{read.breaths.length}</span>
      </div>
    </div>
  );
}
