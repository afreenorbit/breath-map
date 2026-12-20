# Breath Map promo: spec

**Length** 75 s (Launch Hacks cut: problem and impact first, then the real dataset test) · 1920×1080 · 30 fps · English voiceover · BGM "House Vibez" (Mixkit free licence), plus a no-BGM render.

**Audience** singers, voice teachers, hackathon viewers. **One idea**: you can *see* your breath while you sing.

## Look (taken from the app, `web/src/styles.css`)
- Background `#140f1f`, with the app's three soft radial glows (lilac top-left, coral top-right, mint bottom).
- Headlines: Fraunces 600, tracking -0.02em. The key word is Fraunces italic 400 with the app's `gold → chest → lilac` gradient (the same treatment as the home hero).
- Body and captions: Inter. Eyebrows and step counters: JetBrains Mono, uppercase, 0.14em, gold.
- Data colours: chest `#ff7a59`, belly `#3ddbb4`, voice `#f5c26b`. The brand mark is the app's conic `.brand-dot` orb.
- Motion personality: *calm and caring*. Long ease-in-out camera moves, blur-slide text (y40→0, blur10→0, outCubic), no bounce or shake. One slam (logo) and one peak (outro).

## Real material
- Real 2x page screenshots from the running app (`scripts/capture.mjs`, `scripts/one-shot.mjs`) plus `layout.json` boxes.
- The live take is the real Presage session `943f97e8` (URSing ACGN clip as webcam): 8 breaths, 72 % belly, longest 3.6 s, 1 run-out, score 72, Claude coach 2 rounds / 7.4 s / $0.030. Traces in `src/live-data.json`.
- The singer clip is the same URSing clip that was fed in as the webcam.

## Storyboard (Launch Hacks cut, voice at +15 %)
| # | time | shot | source |
|---|------|------|--------|
| 1 | 0–5.4 | "I always run out on that line." on a lyric with a draining air meter → "Singers know where it hurts. Not *why*." | Impact page |
| 2 | 5.4–10.2 | "Pitch apps show every *wrong note*." → real headline "Breath is the part of singing *nobody can see*." | Impact page |
| 3 | 10.2–17 | Teacher's pencil tick → "Lessons cost money. Most singers never get one." | Impact page |
| 4 | 17–21.8 | **54 million** US choir singers, "Most practise alone." | Chorus America 2019 |
| 5 | 21.8–24.6 | Logo: "The same pencil, from a webcam." | |
| 6 | 24.6–39 | **Dataset test, live**: URSing singer sung into the app, her real voice (3.7 s with no voiceover), breaths drawn as she sings | session 943f97e8 + its mic recording |
| 7 | 39–50.7 | **The test**: breaths vs. her isolated vocal track, 10 found, 7 of 10 in silent gaps, 3 of 9 gaps; honest limit | session 970ecc07, re-scored by `server/eval/clipCheck.ts` (`scripts/export-test.ts`) |
| 8 | 50.7–57.5 | Her report: 72 % belly, 1 run-out | report page |
| 9 | 57.5–62.5 | Lyric sheet, pencil circle round the run-out line | report page |
| 10 | 62.5–66 | Practice plan drills | report page |
| 11 | 66–71.3 | Who it's for, four cards stepped with the voice | Impact page |
| 12 | 71.3–75.3 | Outro: "Find your *next breath*." | |

Presage and Sentry are kept light here; their own cuts come later.
