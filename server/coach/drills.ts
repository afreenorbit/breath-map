import type { Drill } from '../../shared/types.js';

/** Practice exercises the coach can prescribe. Plain singing exercises, not medical advice. */
export const DRILLS: Record<string, Drill> = {
  lip_trill: {
    id: 'lip_trill', name: 'Lip trills', minutes: 3,
    why: 'Keeps the airflow steady and easy, so you stop pushing at the end of a line.',
    steps: ['Relax your lips and blow through them so they buzz like a motorboat.', 'Slide up and down a comfortable five-note scale on one breath.', 'Aim for an even buzz from start to finish; stop before you feel strained.'],
  },
  hiss_count: {
    id: 'hiss_count', name: 'Slow hiss count', minutes: 4,
    why: 'Trains you to spend air slowly, which makes long phrases last.',
    steps: ['Breathe in low through your nose for 4 counts.', 'Hiss out on "sss" as slowly and evenly as you can while counting in your head.', 'Write down your count. Try to add one or two each day without squeezing.'],
  },
  belly_book: {
    id: 'belly_book', name: 'Book on the belly', minutes: 3,
    why: 'Helps you feel breathing that moves the belly instead of lifting the shoulders and chest.',
    steps: ['Lie on your back with a light book on your belly.', 'Breathe in so the book rises while your chest stays fairly still.', 'Breathe out slowly and let the book sink. Repeat 10 times, then try it standing with a hand on your belly.'],
  },
  staggered_sips: {
    id: 'staggered_sips', name: 'Quick low sips', minutes: 3,
    why: 'Practises short, silent top-up breaths for places where there is no time for a full breath.',
    steps: ['Speak the line in rhythm and take a quick sip of air through a slightly open mouth at the marked comma.', 'Keep the sip low (belly moves) and silent.', 'Sing the line on one note with the sip, then with the melody.'],
  },
  sirens: {
    id: 'sirens', name: 'Sirens on "ng"', minutes: 2,
    why: 'Warms up the voice gently and shows where you start to run short of air.',
    steps: ['Hum on "ng" (as in "sing").', 'Glide from low to high and back like a siren on one breath.', 'Notice the point where air feels short; breathe there next time instead of pushing through.'],
  },
  phrase_ladder: {
    id: 'phrase_ladder', name: 'Phrase ladder', minutes: 5,
    why: 'Builds up a long line a few words at a time so you can plan where the air goes.',
    steps: ['Sing just the first two words of the hard line, then breathe.', 'Add two more words each time until the whole line fits in one breath.', 'If it never fits, use the suggested breath mark and practise it on purpose.'],
  },
  mark_rehearsal: {
    id: 'mark_rehearsal', name: 'Rehearse the breath marks', minutes: 4,
    why: 'Breathing at planned places is what makes a song feel easy.',
    steps: ['Read the lyric sheet and pencil in the gold marks.', 'Speak the lyrics in rhythm, breathing only at the marks.', 'Sing it through once slowly, then at full speed.'],
  },
};

export const drillIds = Object.keys(DRILLS);
