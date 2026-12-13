import type { LyricLine, Phrase, WordStamp } from '../../shared/types.js';

export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z']/g, '');
  if (!w) return 0;
  const groups = w.replace(/([^aeiouytd])ed$/, '$1').replace(/([^aeiouy])es$/, '$1').replace(/([^aeiouy])e$/, '$1').match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

export const splitWords = (line: string) => line.split(/\s+/).map((w) => w.trim()).filter(Boolean);
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

export function parseLyrics(lyrics: string): LyricLine[] {
  return lyrics
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^\[.*\]$/.test(l))
    .map((text, index) => ({
      index,
      text,
      syllables: splitWords(text).reduce((a, w) => a + countSyllables(w), 0),
      start: null,
      end: null,
      phraseIndexes: [],
      words: splitWords(text).map((t) => ({ text: t, start: null, end: null })),
    }));
}

/** Uses Whisper word timestamps: walks the lyric words and the heard words together. */
function alignWithWords(lines: LyricLine[], heard: WordStamp[]): boolean {
  let h = 0, matched = 0, total = 0;
  for (const line of lines) {
    for (const w of line.words) {
      total++;
      const target = norm(w.text);
      for (let look = 0; look < 6 && h + look < heard.length; look++) {
        if (norm(heard[h + look].word) === target) {
          w.start = heard[h + look].start;
          w.end = heard[h + look].end;
          h = h + look + 1;
          matched++;
          break;
        }
      }
    }
  }
  if (total === 0 || matched / total < 0.5) return false;
  // Fill words Whisper missed by interpolating between neighbours.
  const all = lines.flatMap((l) => l.words);
  for (let i = 0; i < all.length; i++) {
    if (all[i].start !== null) continue;
    const prev = [...all.slice(0, i)].reverse().find((x) => x.end !== null);
    const next = all.slice(i + 1).find((x) => x.start !== null);
    const s = prev?.end ?? next?.start ?? 0;
    const e = next?.start ?? s + 0.3;
    all[i].start = s;
    all[i].end = Math.max(s, e);
  }
  return true;
}

/**
 * Without word timings: spread the lyrics' syllables evenly over the time the
 * singer was actually singing. Rough, but good enough to place a breath mark
 * at the right word in most lines.
 */
function alignWithSyllables(lines: LyricLine[], phrases: { start: number; end: number }[]) {
  const voiced = phrases.reduce((a, p) => a + (p.end - p.start), 0);
  const totalSyl = lines.reduce((a, l) => a + l.syllables, 0);
  if (voiced <= 0 || totalSyl === 0) return false;
  const timeAt = (sylPos: number) => {
    let left = (sylPos / totalSyl) * voiced;
    for (const p of phrases) {
      const d = p.end - p.start;
      if (left <= d) return p.start + left;
      left -= d;
    }
    return phrases[phrases.length - 1].end;
  };
  let pos = 0;
  for (const line of lines) {
    for (const w of line.words) {
      const syl = countSyllables(w.text);
      w.start = timeAt(pos);
      w.end = timeAt(pos + syl);
      pos += syl;
    }
  }
  return true;
}

export function alignLyrics(lines: LyricLine[], phrases: Phrase[], heard?: WordStamp[]): 'words' | 'syllables' | 'none' {
  if (lines.length === 0 || phrases.length === 0) return 'none';
  let mode: 'words' | 'syllables' | 'none' = 'none';
  if (heard && heard.length > 3 && alignWithWords(lines, heard)) mode = 'words';
  else if (alignWithSyllables(lines, phrases)) mode = 'syllables';
  if (mode === 'none') return mode;

  for (const line of lines) {
    const starts = line.words.map((w) => w.start).filter((x): x is number => x !== null);
    const ends = line.words.map((w) => w.end).filter((x): x is number => x !== null);
    line.start = starts.length ? Math.min(...starts) : null;
    line.end = ends.length ? Math.max(...ends) : null;
  }
  // Each phrase belongs to the line it overlaps most.
  for (const ph of phrases) {
    let best = -1, bestOv = 0;
    for (const line of lines) {
      if (line.start === null || line.end === null) continue;
      const ov = Math.min(ph.end, line.end) - Math.max(ph.start, line.start);
      if (ov > bestOv) { bestOv = ov; best = line.index; }
    }
    ph.lineIndex = best >= 0 ? best : null;
    if (best >= 0) {
      lines[best].phraseIndexes.push(ph.index);
      ph.text = wordsBetween(lines[best], ph.start, ph.end);
    }
  }
  return mode;
}

function wordsBetween(line: LyricLine, s: number, e: number) {
  return line.words
    .filter((w) => w.start !== null && w.end !== null && w.end > s - 0.05 && w.start < e + 0.05)
    .map((w) => w.text)
    .join(' ');
}

/** Number of words of `line` sung before time t (where a breath at t would sit). */
export function wordIndexAt(line: LyricLine, t: number): number {
  let k = 0;
  for (const w of line.words) {
    if (w.start !== null && w.start < t) k++;
  }
  return k;
}
