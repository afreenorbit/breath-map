/**
 * Varied SIMULATED takes for building and testing coaches: different public-domain songs and
 * different singers (belly or chest breathers, some running out, some taking catch breaths).
 * Nothing here is a real measurement; each take is generated from a seed, so runs repeat exactly.
 */
import type { RawSession } from '../../shared/types.js';
import { makeTake, rng, type ScriptPhrase } from '../demo/sample.js';

/** All public domain (traditional, or published before 1929). */
export const SONGS: { title: string; lyrics: string }[] = [
  { title: 'Amazing Grace', lyrics: 'Amazing grace, how sweet the sound\nThat saved a wretch like me\nI once was lost, but now am found\nWas blind, but now I see' },
  { title: 'Twinkle, Twinkle, Little Star', lyrics: 'Twinkle, twinkle, little star\nHow I wonder what you are\nUp above the world so high\nLike a diamond in the sky' },
  { title: 'Auld Lang Syne', lyrics: 'Should auld acquaintance be forgot\nAnd never brought to mind\nShould auld acquaintance be forgot\nAnd days of auld lang syne' },
  { title: 'Shenandoah', lyrics: 'Oh Shenandoah, I long to see you\nAway, you rolling river\nOh Shenandoah, I long to see you\nAway, I\'m bound away, across the wide Missouri' },
  { title: 'Scarborough Fair', lyrics: 'Are you going to Scarborough Fair\nParsley, sage, rosemary and thyme\nRemember me to one who lives there\nShe once was a true love of mine' },
  { title: 'Simple Gifts', lyrics: '\'Tis the gift to be simple, \'tis the gift to be free\n\'Tis the gift to come down where we ought to be\nAnd when we find ourselves in the place just right\n\'Twill be in the valley of love and delight' },
  { title: 'Home on the Range', lyrics: 'Oh, give me a home where the buffalo roam\nWhere the deer and the antelope play\nWhere seldom is heard a discouraging word\nAnd the skies are not cloudy all day' },
  { title: 'My Bonnie Lies over the Ocean', lyrics: 'My Bonnie lies over the ocean\nMy Bonnie lies over the sea\nMy Bonnie lies over the ocean\nOh, bring back my Bonnie to me' },
  // Held out from training data: only the before/after check sings these two.
  { title: 'Danny Boy', lyrics: 'Oh Danny boy, the pipes, the pipes are calling\nFrom glen to glen, and down the mountain side\nThe summer\'s gone, and all the roses falling\nIt\'s you, it\'s you must go and I must bide' },
  { title: 'Swing Low, Sweet Chariot', lyrics: 'Swing low, sweet chariot\nComing for to carry me home\nSwing low, sweet chariot\nComing for to carry me home' },
];
export const TRAIN_SONGS = SONGS.slice(0, 8);
export const HELD_OUT_SONGS = SONGS.slice(8);

/** One simulated singer singing one song. */
export function simulatedTake(id: string, song: { title: string; lyrics: string }, seed: number): RawSession {
  const rand = rng(seed * 7919 + 13);
  const r = (lo: number, hi: number) => lo + (hi - lo) * rand();
  const chesty = rand() < 0.4;          // this singer breathes mostly from the chest
  const tires = r(0.15, 0.45);          // how often a long line runs out
  const catches = r(0.05, 0.3);         // how often a comma gets a gasp
  const script: ScriptPhrase[] = [];
  song.lyrics.split('\n').filter(Boolean).forEach((line, i) => {
    const comma = line.indexOf(', ');
    const chest = () => Math.min(0.95, Math.max(0.1, (chesty ? 0.75 : 0.3) + r(-0.15, 0.15)));
    const gap = i === 0 ? r(2.5, 3.5) : r(0.8, 1.8);
    const words = line.split(' ').length;
    const runsOut = words >= 6 && rand() < tires * (words / 7);
    if (comma > 0 && rand() < catches) {
      script.push({ words: line.slice(0, comma + 1), gapBefore: gap, airStart: r(0.8, 0.95), airEnd: r(0.4, 0.55), chestShare: chest() });
      script.push({ words: line.slice(comma + 2), gapBefore: r(0.24, 0.32), airStart: r(0.55, 0.7), airEnd: runsOut ? r(0.03, 0.08) : r(0.25, 0.35), chestShare: Math.max(0.7, chest()), fade: runsOut });
    } else {
      script.push({ words: line, gapBefore: gap, airStart: r(0.75, 0.97), airEnd: runsOut ? r(0.03, 0.08) : r(0.3, 0.5), chestShare: chest(), fade: runsOut });
    }
  });
  return makeTake(id, { seed, script, lyrics: song.lyrics, title: `${song.title} (simulated)` });
}
