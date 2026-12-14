# Breath Map

**See every breath you sing.** A singer sings to a laptop camera. Breath Map reads their chest and belly breathing from the video
(Presage SmartSpectra), finds where they ran out of air, and pencils breath marks onto their lyrics, like a voice teacher would.
An AI coach agent (Groq) goes through the take line by line and picks drills for what went wrong. Every coaching run is
traced in Sentry: model calls, tool calls, token usage and errors.

![How Breath Map works](docs/architecture.svg)

> Breath Map is a singing practice tool, not a medical device. Breathing readings are estimates from video.

## What's in it

| Page | What it does |
| --- | --- |
| Home `#/` | A 3D breathing hero (three.js: the belly fills and sound rises with the singing; flat fallback without WebGL), an example marked-up lyric sheet, one click to open a sample report |
| Sing `#/setup` → `#/live/<id>` | Paste lyrics, give consent, then sing: settle countdown, live chest/belly ribbon, live belly-share meter, breathing-signal status, positioning hints |
| Recorded video (from Sing) | An already recorded video (up to 3 min) can be uploaded instead: its sound and breathing are read on the local machine, then the video is deleted |
| Report `#/report/<id>` | Air-left timeline and a 3D air landscape that turns (playhead follows replay), lyric sheet with breath marks, replay with the current word lit up, stats, coach summary, follow-up chat, practice plan, print, "Send to your teacher" (one self-contained HTML handout with the marked lyrics, air chart and plan, no video or audio), compare with another take, delete |
| Practise a line `#/drill/<id>/<line>` | The singer sings one line into the mic: a pace guide walks the words, it hears where they breathed and scores the try against the coach's marks (placement, steady tone, fading out), with tries kept per line |
| Breath trainer `#/practice` | Microphone-only hiss timer with a noise-floor calibration, steadiness score and a 5-second target ladder |
| Progress `#/progress` | Run-outs, longest and average phrase, belly share and catch breaths charted across takes |
| Compare two takes `#/compare/<id>/<id>` | Pick another take from a report: every line side by side, matched by its words, with both air curves stretched to the same width, a verdict per line (better, same, needs work) and what changed in the numbers |
| Agent runs `#/agent` | The coach agent's report card: time, tokens, estimated cost and failed tool calls per run, each with its Sentry trace id |
| How it works `#/how` | The pipeline, the coach agent's tools and the Sentry trace shape, for judges and curious singers |
| Impact `#/impact` | Who it helps, before/after, and what it doesn't claim |
| Consent and data `#/privacy` | Exactly where camera, audio, lyrics and traces go, and how to delete them |

## Running locally

Requires **Node 20+**. Presage's SDK runs on Apple Silicon Macs, Linux x64/arm64 and Windows x64.

```bash
npm install
cp .env.example .env      # keys listed below
npm run dev               # server on :8787, web app on http://localhost:5173
```

Production-style: `npm run build && npm start`, then open http://localhost:8787.

### On Windows

- **Visual C++ runtime.** Presage's Windows runtime depends on a recent Microsoft Visual C++ Redistributable for Visual Studio 2015-2022 (x64), available from Microsoft's "Latest supported Visual C++ Redistributable downloads" page or with `winget install Microsoft.VCRedist.2015+.x64` (a new terminal picks it up). Without it the SDK reports "could not load packaged runtime … smartspectra_capi.dll".
- **Media Feature Pack** is required on "N" editions of Windows (Settings > Apps > Optional features > Add a feature).
- **Outside OneDrive.** The project runs best from a plain folder such as `C:\dev\breath-map`, since OneDrive can keep files online-only.
- **Python 3** is used for the dataset download (`--fetch`, `npm run ursing:fetch`). The scripts look for `python3`, `python` and `py -3`.

`npm run check` names any missing piece and its fix when the Presage SDK won't load.

Without keys everything runs in a reduced mode:
the **sample song** on the home page is a simulated take (clearly labelled), the breath trainer needs only a microphone,
and without a Groq key the coach falls back to built-in rules.

### Keys (all go in `.env`, never in code)

| Variable | Where to get it | What it turns on | Without it |
| --- | --- | --- | --- |
| `PRESAGE_API_KEY` | Presage developer portal (linked from the Presage challenge page) | Chest and belly breathing from the camera | Phrases from the microphone only |
| `GROQ_API_KEY` | https://console.groq.com/keys | AI coach agent, follow-up chat, Whisper word timing | Rule-based coach, syllable-based word timing |
| `SENTRY_DSN` | Sentry project → Settings → Client Keys (DSN) | Traces of every coaching run | No tracing |

Optional: `GROQ_MODEL` (default `openai/gpt-oss-120b`), `GROQ_PRICE_IN` and `GROQ_PRICE_OUT` (US$ per million tokens, for cost estimates on other models), `GROQ_WHISPER_MODEL`, `TRANSCRIBE_AUDIO=false` to keep audio
on the local machine, `SENTRY_RECORD_AI_IO=false` to keep prompt text out of Sentry, `SENTRY_TRACE_URL` (any trace's address in Sentry with `{trace}` in place of the trace id; reports, the Agent runs page and `npm run check` then link straight to each run's trace), `PRESAGE_TELEMETRY` (off by default), `PRESAGE_PULSE=true` to also read heart rate from the camera and show how nerves settle over a take (off by default, practice only), `PORT`.

## End-to-end check (one command)

```bash
npm run check -- --fetch     # first run: also downloads one URSing song to test Presage on (a few minutes)
npm run check                # later runs
npm run check -- --video my-take.mp4   # any 30-60 s clip of someone singing
npm run check -- --skip-presage        # skips Presage, so no credits are used
```

It runs each real step and prints `PASS`, `FAIL`, `WARN` or `SKIP` with the error:

1. Node version and ffmpeg
2. Presage SDK loads on this computer
3. Presage reads chest and belly breathing from the video
4. Breaths line up with the silent gaps in the singer's vocal track (needs the URSing vocal file)
5. Groq answers, and Groq Whisper returns word timings
6. The AI coach agent coaches the sample song with its tools and places breath marks
7. Sentry receives the agent trace (it prints the trace id to search for in Sentry → Traces or Insights → AI → Agents)
8. The app server starts and serves a report

Key values are never printed: they are masked even inside error messages. The output is also saved to `e2e-report.txt`.

## Tests

```bash
npm test          # 80 tests: analysis, support score and report line, heart rate, take comparison, teacher handout, coach rules, agent loop and run records, live WebSocket, practise-a-line scoring, 3D geometry, every page rendered, the check script
npm run typecheck
```

The agent tests run the real server against a scripted stand-in for Groq and a stand-in Sentry endpoint, and check that the
Sentry envelopes contain `gen_ai.invoke_agent`, `gen_ai.execute_tool` spans with arguments and results, a failed tool call,
token usage, and Sentry's automatic Groq chat span, and that no key ever appears in them.

## Testing on real singers: the URSing dataset

The [URSing dataset](https://doi.org/10.5281/zenodo.6404999) (University of Rochester, CC BY 4.0) has videos of singers with
isolated vocal tracks. The zip is 16.8 GB, so the fetch script downloads only the requested files:

```bash
npm run ursing:list                          # list songs
npm run ursing:fetch -- --first              # the first song that has a video and a vocal track
npm run ursing:check -- --dir scripts/ursing/clips/<song>   # Presage breaths vs. gaps in the vocal track
npm run ursing:check -- --dir scripts/ursing/clips/<song> --save-session   # open the result as a report
```

`--save-traces out.json` keeps Presage's output and `--traces out.json` reuses it, so credits are spent only once.

Measured on 14 December 2026 (Windows 11, Presage SmartSpectra 3.5.0), first 60 s of song `ACGN`:

| | |
| --- | --- |
| Presage samples | 1,393 chest, 1,287 belly |
| Sung phrases in the vocal track | 8, with 9 silent gaps |
| Breaths Presage found | 10 |
| Breaths that started while the voice was silent | 7 of 10 (70%) |
| Silent gaps with a breath in them | 3 of 9 (33%) |
| Belly share, longest phrase, support score (report) | 72%, 4.4 s, 68 |
| Same singer through the live page, 30 s | 22 breaths/min while singing, 6 phrases, 5 breaths, 79% belly, score 74 |

Most breaths Presage finds fall in real gaps, but it misses about two gaps in three: short catch breaths between
phrases barely move the chest. Presage asked the singer to hold still; she sways slightly, which adds noise.

On Windows the OpenCV inside Presage's runtime cannot open MP4 or WebM, so videos are converted to MJPEG AVI with
ffmpeg first (this also applies the rotation of phone videos). Smart App Control blocks Presage's unsigned DLLs.

## Screenshots

Screenshots live in `docs/screenshots/` and are taken with Playwright:

```bash
npm run build && npm start                 # terminal 1
npx playwright install chromium            # once (or set CHROME_PATH to an installed Chrome)
npm run screenshots                        # terminal 2: home, how it works, impact, setup, report, trainer, progress, sessions, privacy, agent runs, live, mobile report
```

The sample report is coached by the real Groq agent when `GROQ_API_KEY` is set. `REPORT_ID=<session id>` shows a saved
session instead: the report shots here are the real URSing run above (`ursing:check --save-session`), coached by the rule
coach because Groq's free tier daily request limit was used up. For the live shots the URSing singer stands in for a
webcam: 30 s of her video and vocal track are fed to Chrome as its camera and microphone (`FAKE_VIDEO`, `FAKE_AUDIO`), so
Presage reads her breathing live and the take becomes the report in `live-report.png`.

| | |
| --- | --- |
| ![Home](docs/screenshots/home.png) | ![Report](docs/screenshots/report.png) |
| ![Live](docs/screenshots/live.png) | ![Breath trainer](docs/screenshots/breath-trainer.png) |
| ![How it works](docs/screenshots/how-it-works.png) | ![Progress](docs/screenshots/progress.png) |
| ![Sing setup](docs/screenshots/sing-setup.png) | ![Impact](docs/screenshots/impact.png) |
| ![Agent runs](docs/screenshots/agent-runs.png) | ![Privacy](docs/screenshots/privacy.png) |
| ![Sessions](docs/screenshots/sessions.png) | ![Report on a phone](docs/screenshots/report-mobile.png) |
| ![Report of the live take](docs/screenshots/live-report.png) | |

## How it works (short version)

1. **Video → breathing.** The browser streams 480×360 frames at 24 fps over a WebSocket to the local server, which feeds the
   Presage SmartSpectra Node SDK. Presage returns an upper (chest) and lower (belly) breathing trace and a rate.
2. **Microphone → phrases.** Loudness at 50 Hz, a threshold between noise floor and loud singing, short gaps merged.
3. **Breaths.** Traces resampled to 10 Hz and detrended; each trace's sign is checked against the singing; inhales found
   with hysteresis; quick or shallow ones are catch breaths. An air-left curve marks phrases that ran out.
4. **Words.** Groq Whisper word timings matched to the lyrics, or syllable spreading without it.
5. **Coach agent.** Groq (`openai/gpt-oss-120b`) in a tool loop of up to 12 rounds with six tools
   (`get_overview`, `find_problem_spots`, `get_line_detail`, `place_breath_mark`, `prescribe_drill`, `finish`). Marks are
   validated against the real words. On model errors it retries with a fallback model, then falls back to rules.
6. **Sentry.** Analysing a take is one trace: `breath_map.analyze_take` → `breath_map.transcribe`, `breath_map.breath_analysis`
   (samples, phrases, run-outs, belly share as attributes) and the coach. Each live take is a `breath_map.live_take` span with
   frames sent and samples received. The coach is one `gen_ai.invoke_agent` span per run, `gen_ai.execute_tool` per tool call with arguments, results and errors,
   Groq chat spans with tokens, and the session id as the conversation id so follow-up chat joins the same thread.

Code map: `server/presage` (SDK, live and file), `server/analysis` (signal, phrases, breath, align, analyze),
`server/coach` (agent, tools, context, drills, fallback), `server/instrument.ts` (Sentry), `web/src` (React app),
`scripts/e2e.ts` (the check), `scripts/ursing` (dataset tools), `test/`.

## Consent and data handling

- The camera and microphone turn on only after the consent step for each take, and off when the singer presses Stop.
- Video frames go only to the Breath Map server on the computer running it, which passes them to the Presage SDK.
  Live video is never saved. An uploaded video is deleted as soon as it has been read; its sound is kept for replay. Presage's SDK talks to Presage's servers to check the API key and usage; its optional telemetry is off.
- The AI coach (Groq) receives breathing numbers and the lyrics, never video. If word timing is on, the audio recording is
  sent to Groq Whisper. Set `TRANSCRIBE_AUDIO=false` to keep audio local.
- Sentry (if configured) receives the coach's steps: prompts, tool calls, token counts. No audio or video.
  `SENTRY_RECORD_AI_IO=false` keeps prompt and response text out.
- Sessions are JSON files in `data/sessions`, audio in `data/audio`. Each report has a Delete button that removes both.
- No accounts and no analytics. Not a medical device; readings are estimates.

## Support score, warm-up and report line

Three pieces turn a take's numbers into the score and the words at the top of each report. They are tested in `test/yourCode.test.ts`:

| File | What it does |
| --- | --- |
| `server/analysis/yourCode.ts` → `breathSupportScore()` | 0–100 score on the report and Progress: phrases that didn't run out (40), belly share (25), steady air use (20), few gasps (15). No score without breathing data. |
| `server/analysis/yourCode.ts` → `pickWarmup()` | Which warm-up the coach puts first: root cause first (chest breathing → belly drill), then running out, gasps, short phrases |
| `web/src/yourCode/encouragement.ts` → `encouragement()` | The line at the top of each report: what went well, then one thing to try |

## AI tools used

- **Claude (Anthropic)** wrote most of this project's code, tests and docs with Afreen directing it, including the support score, warm-up choice and report line (the LaunchHacks organizers confirmed AI coding tools are allowed).
- **Groq**: `openai/gpt-oss-120b` runs the coach agent and chat; `whisper-large-v3-turbo` times the sung words.
- **Presage SmartSpectra**: breathing from video.

## Credits

- URSing dataset: University of Rochester Multi-Modal Singing Dataset, Zenodo, DOI 10.5281/zenodo.6404999, CC BY 4.0.
- "Amazing Grace" lyrics (John Newton, 1779) are in the public domain.
- Fonts: Fraunces, Inter and JetBrains Mono (SIL Open Font License), self-hosted via Fontsource.

See [docs/judging.md](docs/judging.md) for how Breath Map maps to each hackathon's criteria, [docs/sentry-tracing.md](docs/sentry-tracing.md) for the Sentry agent tracing write-up, and [docs/demo-video.md](docs/demo-video.md) for the demo outline.
