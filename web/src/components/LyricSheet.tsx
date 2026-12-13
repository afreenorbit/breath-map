import type { Analysis, BreathMark } from '../../../shared/types';

const SYMBOL: Record<BreathMark['kind'], string> = { kept: '’', add: '’', move: '’', ran_out: '×' };
const LABEL: Record<BreathMark['kind'], string> = { kept: 'Good breath, keep it', add: 'Add a breath', move: 'Breathe here instead', ran_out: 'Ran out of air' };

/** The lyrics on a paper sheet with breath marks between the words. */
export function LyricSheet({ a, marks, now }: { a: Analysis; marks: BreathMark[]; now?: number | null }) {
  return (
    <div className="paper">
      <h3>Your breath map</h3>
      {a.lines.map((line) => {
        const lineMarks = marks.filter((m) => m.lineIndex === line.index);
        const ranOut = line.phraseIndexes.some((i) => a.phrases[i]?.ranOut);
        const at = (k: number) => lineMarks.filter((m) => m.afterWord === k).map((m, j) => (
          <span key={`${k}-${j}`} className={`mark ${m.kind}`} aria-label={LABEL[m.kind]}>
            {SYMBOL[m.kind]}
            <span className="tip"><b>{LABEL[m.kind]}</b><br />{m.note}</span>
          </span>
        ));
        return (
          <p key={line.index} className={`lyric-line${ranOut ? ' ran-out' : ''}${now != null && line.start != null && line.end != null && now >= line.start && now <= line.end + 0.3 ? ' playing' : ''}`}>
            <span className="num">{String(line.index + 1).padStart(2, '0')}</span>
            {at(0)}
            {line.words.map((w, k) => (
              <span key={k} className={now != null && w.start != null && w.end != null && now >= w.start && now < w.end + 0.15 ? 'word-now' : undefined}>{w.text}{at(k + 1)}{k < line.words.length - 1 ? ' ' : ''}</span>
            ))}
          </p>
        );
      })}
      <div className="mark-legend">
        <span><b style={{ color: '#2fae8e' }}>’</b> breath to keep</span>
        <span><b style={{ color: '#d39a2c' }}>’</b> breathe here instead / add</span>
        <span><b style={{ color: '#FF5A6E' }}>×</b> ran out of air</span>
        <span>Hover a mark for the coach’s note</span>
      </div>
    </div>
  );
}
