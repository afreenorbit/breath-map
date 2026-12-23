# Breath Map promo video

A 97 s launch video (problem → impact → real dataset test → product → a coach that runs on a laptop) (1920×1080, 30 fps) built with [Remotion](https://remotion.dev) from real screenshots of the app and a real live take. The plan and storyboard are in [SPEC.md](SPEC.md).

```powershell
npm install
npx remotion studio src/index.ts                                    # preview and edit
npx remotion render src/index.ts BreathMap out/breath-map-promo.mp4 # with music
npx remotion render src/index.ts BreathMap out/breath-map-promo-nobgm.mp4 --props=props-nobgm.json
```

| Path | What |
|------|------|
| `src/timeline.ts` | All timing: shots, voiceover cues, sound-effect pins |
| `src/Intro.tsx`, `Live.tsx`, `Pages.tsx`, `Coach.tsx`, `Outro.tsx` | Scenes (`Coach.tsx`: held-out plan scores from `npm run adaption -- compare`) |
| `src/live-data.json` | Real Presage traces from the live take (chest, belly, air, inhales); her voice is `public/audio/take.mp3` |
| `src/test-data.json` | The URSing 60 s test, re-scored with the app's clip check (`npx tsx video/scripts/export-test.ts <session>`) |
| `public/shots/` | 2x page screenshots + `layout.json` (`scripts/capture.mjs`, `scripts/one-shot.mjs`, app on :8787) |
| `public/vo/` | Voiceover (`python scripts/vo.py`, edge-tts, voice en-US-AvaNeural) |
| `public/audio/` | Music "House Vibez" (Mixkit free licence) and sound effects |

## Challenge cuts: Sentry and Presage

Two more compositions, `SentryCut` (2:16) and `PresageCut` (1:45), each telling product → problem → how Sentry or Presage
solved it → impact on real singers. Finished copies: [`docs/media/`](../docs/media/).

| Path | What |
|------|------|
| `src/cuts/<cut>/script.json` | Scenes and voice lines (text, on-screen caption, pauses) |
| `src/cuts/<cut>/vo.json` | Measured length of each voice line; `src/cuts/timeline.ts` times every scene from it |
| `src/cuts/presage/accuracy.json` | Per-singer accuracy from the 8 URSing fixtures |
| `src/cuts/presage/live-replay.json` | The app's live coach run over a real take at 10 Hz (the "air is running low" catch at 13.0 s) |
| `scripts/vo3.mjs` | Voice lines (Groq Orpheus or edge-tts), trimmed and normalised to -16 LUFS, then transcribed with Whisper to catch mispronounced words |
| `scripts/capture-challenges.mjs` | Screenshots and screen recordings of the live page, the Low and slow game and the coach agent running |
| `scripts/stills.mjs` | QA: render chosen frames and tile them into a contact sheet |

Music: "Excavation" (Sentry) and "Warm" (Presage) from Pixabay, kept out of git (`public/music/`).

```powershell
node scripts/vo3.mjs presage --engine edge --edge-voice en-US-EmmaNeural
npx remotion render src/index.ts PresageCut out/presage-cut.mp4
npx remotion render src/index.ts PresageCut out/presage-cut-nobgm.mp4 --props=props-nobgm.json
```
