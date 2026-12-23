# Breath Map

**See every breath you sing.** Sing to your laptop camera. Breath Map reads your chest and belly breathing from the video,
finds where you ran out of air, and pencils breath marks onto your lyrics, like a voice teacher would.

**Demo video:** [youtu.be/oX5RFsy_nxg](https://youtu.be/oX5RFsy_nxg) (97 s)

[![Breath Map demo video](https://img.youtube.com/vi/oX5RFsy_nxg/maxresdefault.jpg)](https://youtu.be/oX5RFsy_nxg)

**Two challenge cuts** (made with [Remotion](video/), every number from a real run):

| [![Sentry cut: Breath Map × Sentry](docs/media/sentry-cut-poster.jpg)](docs/media/sentry-cut.mp4) | [![Presage cut: the live coach catches a singer running out of air](docs/media/presage-cut-poster.jpg)](docs/media/presage-cut.mp4) |
| --- | --- |
| **[Sentry cut](docs/media/sentry-cut.mp4)** (2:16): a coach agent that silently gave up, the trace that showed why, the fixes, and a real run of the agent next to its trace. | **[Presage cut](docs/media/presage-cut.mp4)** (1:45): breathing from a webcam, a live round of the breathing game (the maker's own, face blurred), the live coach, and 8 real singers. |

**Built with Adaption:** the coach agent running on Adaption writes the best breathing plans on songs it has never seen
(**0.941**, ahead of a local Qwen3.5-4B at 0.909 and the rule coach at 0.851), Adaption invented the singer Q&A behind
**Ask a coach** in six languages, and AutoScientist fine-tuned a laptop-sized coach. [More below](#a-coach-of-its-own-trained-with-adaption).

![A live take: Presage reads the singer's breathing from the camera](docs/screenshots/live.png)

> A singing practice tool, not a medical device. Breathing readings are estimates from video.

## How it works

```mermaid
flowchart LR
    cam["🎥 Camera<br/>24 fps"] --> presage["Presage SmartSpectra<br/>chest + belly breathing"]
    mic["🎤 Microphone"] --> phrases["Sung phrases<br/>loudness at 50 Hz"]
    mic --> whisper["Whisper<br/>word timings"]
    presage --> breaths["Breath analysis<br/>inhales · catch breaths · air left"]
    phrases --> breaths
    breaths --> coach{{"AI coach agent<br/>Adaption, Groq or Claude · 6 tools"}}
    whisper --> coach
    coach --> report["📄 Report<br/>breath marks on the lyrics<br/>drills · practice plan"]
    coach -. every model and tool call .-> sentry[("Sentry<br/>agent traces")]
```

```mermaid
flowchart LR
    o[get_overview] --> p[find_problem_spots] --> l[get_line_detail] --> m[place_breath_mark] --> d[prescribe_drill] --> f[finish]
```

The coach works through the take in up to 12 rounds. Marks are checked against the real words, and if the model fails, a
rule-based coach writes the report instead.

## Real results

A singer from the [URSing dataset](https://doi.org/10.5281/zenodo.6404999), measured on 14 December 2026 (Windows 11, Presage 3.5.0):

| Run | Breaths | From the belly | Ran out | Support score | Coach |
| --- | --- | --- | --- | --- | --- |
| Recorded video, first 60 s | 10 | 72% | 2 | 68 | Claude Opus 5.5 · 3 rounds · 7.6 s · $0.04 |
| Same singer through the live page, 30 s | 8 | 72% | 1 | 72 | Claude Opus 5.5 · 2 rounds · 7.4 s · $0.03 |

Breaths checked against each singer's isolated vocal track: eight URSing singers, the first 60 s of each (488 s in all,
108 silent gaps, Presage 3.5.0). A singer can only breathe in while silent, so a good reading puts its breaths in the
silent gaps. `npm run quality` scores this on `test/fixtures/ursing-*.json`, and CI runs it on every push:

| Singer | Gaps with a breath, camera alone | Breaths in a gap, camera alone | Gaps with a breath, camera + mic | Breaths in a gap, camera + mic | Control (wrong windows) |
| --- | --- | --- | --- | --- | --- |
| ACGN | 3/9 (33%) | 7/10 (70%) | **7/9 (78%)** | **11/12 (92%)** | 41% |
| ANHE | 12/19 (63%) | 12/19 (63%) | **16/19 (84%)** | **17/20 (85%)** | 65% |
| HUAA | 8/17 (47%) | 12/21 (57%) | **13/17 (77%)** | **18/22 (82%)** | 61% |
| IAMY | 3/10 (30%) | 4/13 (31%) | **7/10 (70%)** | **8/15 (53%)** | 38% |
| LWKU | 4/11 (36%) | 6/14 (43%) | **7/11 (64%)** | **9/14 (64%)** | 49% |
| SUPE | 13/19 (68%) | 18/21 (86%) | **15/19 (79%)** | **21/23 (91%)** | 70% |
| VSTC | 6/8 (75%) | 9/19 (47%) | **8/8 (100%)** | **11/20 (55%)** | 69% |
| WDXH | 6/15 (40%) | 9/16 (56%) | **12/15 (80%)** | **15/18 (83%)** | 50% |
| **All eight** | **51%** | **58%** | **79%** | **76%** | 57% |

Adding the microphone lifts the camera from 51% to **79%** of gaps found, and from 58% to **76%** of breaths in a gap.
The control times the camera with the wrong silent windows (shifted 2–4 s). On songs with a gap every 2–3 s a shifted
window often still lands near a real one, so the control is not zero, but the real windows beat it on every singer.
Three singers (IAMY, LWKU, VSTC) are harder: only 53–64% of their breaths land in a gap, so that is where the finder
has the most room to improve. A ninth clip (CARO) was left out: it is filmed in landscape with the chest out of frame,
and Presage found no breathing.

**Our own singing, too.** One 79 s live take of our own, sung into the app (not in the dataset): 31 breaths found and
four phrases where the air ran out.

Presage sees the chest and belly rise, but a rise is slow and often starts while the voice is still going, and short
catch breaths barely move the chest. The microphone knows exactly when the singer was silent, so each camera rise is
placed in the silent window it passes through, a rise that crosses two windows counts as two breaths, and an empty
window gets a catch breath only if the camera shows a small rise inside it. A window with no camera movement stays
empty: the microphone never adds a breath on its own, so about one gap in five stays empty.

| Coach agent run | Rounds | Tool calls | Tokens | Time | Cost | Outcome |
| --- | --- | --- | --- | --- | --- | --- |
| Groq `gpt-oss-120b` (sample song) | 12 | 12 (0 failed) | 33,284 | 90.9 s | $0.013 | finished on the last round |
| Adaption `deepseek-v4.1-flash` (sample song) | 5–6 | 8–9 marks, 3 drills (0 failed) | 22–28k | 19–26 s | <$0.01 | finished on its own |
| Claude Opus 5.5, low effort, cache warm (sample song) | 2–3 | 12–13 (0 failed) | 6.4k | 12.5 s | $0.033 | finished on its own |

## Presage SmartSpectra: breathing from an ordinary webcam

No straps, no sensors: Presage reads chest and belly breathing from the camera, live. The server hands it frames and
gets two breathing traces back (`server/presage/live.ts`):

```ts
const sdk = new mod.SmartSpectraSDK({ apiKey, requestedMetrics, enableTelemetry });
sdk.on('metrics', (buf) => {
  const d = readBreathing(messages, buf);   // breathing.upperTrace → chest, lowerTrace → belly
  chest.push(...d.chest); belly.push(...d.belly);
});
sdk.useCustomInput(mod.FrameTransform.kNone);
sdk.start();
// then, for every webcam frame from the browser: pushFrame(rgba, width, height, tsUs)
```

| ![A live take: the singer's camera, Presage's chest and belly traces, and a readiness hint](docs/screenshots/presage/live-traces.jpg) | ![Low and slow: a breathing game read by Presage, a round of 6/6 breaths and 3 stars](docs/screenshots/presage/low-and-slow.jpg) |
| --- | --- |
| **Live take.** The camera, Presage's chest (orange) and belly (green) traces, breaths per minute, and Presage's readiness hint ("Too much movement…") shown to the singer. | **Low and slow.** The same traces drive a game with no singing: 6 breaths a round, a star for leading with the belly and a star for breathing out slowly. |

Presage's readings are checked against real singers in CI ([table above](#real-results)), feed the
[live coach](#live-coaching-and-a-breathing-game-presage-in-real-time), and stay on this computer: video is never
saved and the SDK's telemetry is off ([Data](#data)).

![Presage developer portal: the API key Breath Map signs its SDK sessions with](docs/screenshots/presage/portal-dashboard.jpg)

## Sentry: more than traces

Sentry traces found two real bugs in the coach and measured a fix for its cost
([full write-up](docs/sentry-tracing.md)):

- **Thinking ate the budget.** On Adaption every chat span from round 3 stopped at exactly 1,200 output tokens with
  `finish_reasons: ["length"]` and no tool call. A bigger budget and a nudge after a cut-off reply took runs from
  12 rounds, 44–54 s and `gave_up` to 5–6 rounds, 19–26 s and `finished`, with less than half the tokens.
- **A broken tool call.** Conversations showed one take with 5 errors: on a song with no lyrics the agent asked for
  line 0 (`No line 0. Lines are 0..-1.`). The tools now say up front that there are no lines to mark.
- **Prompt caching, measured.** Claude's chat spans record cache reads: 4,887 of 4,893 input tokens from cache, and
  $0.033 a run instead of $0.053 (−37%).

![Sentry: a chat span cut off at 1.2K output tokens, finish_reasons length](docs/screenshots/sentry/05-before-finish-reason-length.jpg)

Straight from our Sentry project:

| ![Before: round after round of chat spans and no tool calls](docs/screenshots/sentry/04-before-nine-empty-rounds.jpg) | ![After the fix: 26.6 s, and tool calls from round two](docs/screenshots/sentry/06-after-fix-agent-span.jpg) |
| --- | --- |
| **Before:** round after round of chat spans, no tool calls, then `gave_up`. | **After:** the agent span finishes in 26.6 s, with tool calls from round two. |
| ![AI Agents dashboard: 103 LLM calls, 214 tool calls, 427,908 tokens](docs/screenshots/sentry/01-ai-agents-dashboard.jpg) | ![Issues: coach agent runs over budget, cost and time](docs/screenshots/sentry/11-issues-over-budget.jpg) |
| **AI Agents dashboard** over development: 103 model calls, 214 tool calls, 427,908 tokens. | **Over-budget issues:** a run cost $0.052 against a $0.05 budget; another took 19 s against the 15 s limit of the time (now 30 s). |
| ![Conversations: one take with 5 errors](docs/screenshots/sentry/08-conversations-list.jpg) | ![The broken tool call: No line 0. Lines are 0..-1.](docs/screenshots/sentry/07-broken-tool-call.jpg) |
| **Conversations:** one take stands out with 5 errors. | **The broken tool call** behind them, now fixed. |
| ![Claude chat span: 1,799 of 1,803 input tokens read from cache](docs/screenshots/sentry/13-claude-cache-read.jpg) | ![A singer's thumbs-down attached to the trace that wrote the plan](docs/screenshots/sentry/12-feedback-on-trace.jpg) |
| **Prompt caching:** 1,799 of 1,803 input tokens read from cache. | **Singer feedback** lands on the trace of the run that wrote the plan. |

| | What happens |
| --- | --- |
| Model calls | Every model call is a `gen_ai.chat` span: messages, reply, tool calls, `finish_reasons`, tokens in, out and cached. Adaption isn't auto-instrumented, so Breath Map writes these spans itself. |
| Conversations | The take's session id is the conversation id, so a coach run and the singer's follow-up questions show up as one conversation. |
| Coach feedback | 👍 / 👎 (and an optional note) under the coach's advice is saved with the take and sent to Sentry as **user feedback on the trace of the run that wrote it**, so a bad answer leads straight to its model and tool calls. |
| Agent budgets | Each coach run reports cost, latency and tokens as **metrics**. A run over `AGENT_BUDGET_USD` (default $0.05) or `AGENT_BUDGET_MS` (30 s) raises a **warning issue** with the run attached, so Sentry's issue alerts fire. |
| Cut-off replies | A model reply that hits its token limit looks fine to the API but loses the round. Any run with one raises **its own issue**, linked to the run's trace. |
| Camera pipeline | Live takes record Presage frames sent and failed, browser stalls, readiness codes (no face, chest not visible, too dark…) and reading coverage as span attributes and metrics, so bad lighting or a weak camera shows up across users. |
| Accuracy in CI | `.github/workflows/quality.yml` runs the tests and `npm run quality` on every push. With a `SENTRY_DSN` secret, each run is a trace with accuracy metrics for that commit, and falling below the floors (under 75% of gaps, under 72% of breaths in a gap, or less than 10 points over the control; set just under today's 79% and 76%) opens a Sentry **error issue**, like a crash would. |

## A coach of its own, trained with Adaption

Singers' 👍 plans, plans from the hosted agent on simulated takes, and Q&A that Adaption invents and translates become
one dataset; Adaption's AutoScientist trains a small coach on it; and a before/after score on held-out songs goes to
Sentry, so a worse coach shows up as an issue. Every step that spends credits shows a free estimate first and stops
above a cap. Details: [docs/adaption.md](docs/adaption.md); the run itself is logged in
[docs/adaption-progress.md](docs/adaption-progress.md).

![Coach training: 1,758 training rows, the before table, the finished AutoScientist run on Qwen3.5-4B, invented Q&A in six languages, and a plan the coach agent wrote](docs/screenshots/coach-training.png)

**Adaption's coach agent writes the best plans.** On 12 held-out takes (songs no training row used), the coach agent
running on Adaption (DeepSeek V4.1 Flash, reading the take and placing breaths with its tools) scores **0.941** and
beats the rule coach (**0.851**) on 92% of takes. A small Qwen3.5-4B running locally in Ollama comes second at
**0.909**, so a good coach can also run on the singer's own computer: free, offline and private. The training set: 86
plans from the coach agent (mean score 0.96) and 1,500 Q&A rows Adaption invented, half of them in Hindi, Spanish,
French, Portuguese and Japanese; AutoScientist fine-tuned Qwen3.5-4B on them for under a tenth of a credit. The run is
logged in [docs/adaption-progress.md](docs/adaption-progress.md).

**Ask a coach, in six languages.** Adaption's Adaptive Data invented 1,500 singer questions with voice-teacher answers
and translated half of them into Hindi, Spanish, French, Portuguese and Japanese, for 150 credits in about half an hour.
They ship in the app as **Ask a coach** (`#/ask`): pick a language, search "run out of air" or "lip trills", read the
answer. The 1,226 that read as a singer's own question are shown; the same rows also train the coach.

| ![Ask a coach in English: searching "run out of air"](docs/screenshots/ask-coach.png) | ![Ask a coach in Hindi](docs/screenshots/ask-coach-hindi.png) |
|---|---|

```bash
npm run adaption -- feedback && npm run adaption -- distill --takes 300
npm run adaption -- invent --rows 1000 --max-credits 150
npm run adaption -- train            # uploads and checks; add --yes to start AutoScientist
npm run adaption -- compare          # rules vs hosted vs trained, reported to Sentry
```

## Live coaching and a breathing game (Presage, in real time)

While you sing, Breath Map reads Presage's chest and belly traces four times a second and coaches you on the spot:
**"Breathe at the next comma"** when the air left in your last breath runs low mid-phrase, **"Let the belly lead"** after a
shallow chest breath, **"Nice low breath"** when the belly led. Your breaths line up as beads, coloured by how much came
from the belly, with a gauge of the air left and a streak of good breaths.

**Low and slow** (`#/practice/camera`) is a camera game with no singing: a lantern rises with your breathing, green when
the belly leads and orange from the chest. Six breaths make a round, and each breath earns a star for breathing low
and a star for breathing out slowly (at least 3 s and 1.5× the breath in). Nothing is recorded: frames go to Presage
and are dropped, and only your best score stays in your browser.

## Pages

| | |
| --- | --- |
| ![Home](docs/screenshots/home.png) **Home** | ![Sing setup](docs/screenshots/sing-setup.png) **Sing**: lyrics and consent |
| ![Report](docs/screenshots/report.png) **Report** of the recorded video | ![Report of the live take](docs/screenshots/live-report.png) **Report** of the live take |
| ![Agent runs](docs/screenshots/agent-runs.png) **Agent runs**: time, tokens, cost per run | ![How it works](docs/screenshots/how-it-works.png) **How it works** |
| ![Breath trainer](docs/screenshots/breath-trainer.png) **Breath trainer** | ![Progress](docs/screenshots/progress.png) **Progress** across takes |
| ![Sessions](docs/screenshots/sessions.png) **Sessions** | ![Impact](docs/screenshots/impact.png) **Impact** |
| ![Privacy](docs/screenshots/privacy.png) **Consent and data** | ![Report on a phone](docs/screenshots/report-mobile.png) **On a phone** |
| ![Coach training](docs/screenshots/coach-training.png) **Coach training**: data and runs behind the trained coach | ![Ask a coach](docs/screenshots/ask-coach.png) **Ask a coach**: breath Q&A in six languages, made with Adaption |

Also: practise one line with a pace guide, compare two takes line by line, and send your teacher a one-file handout.

## Run it

Node 20+. Presage runs on Apple Silicon Macs, Linux x64/arm64 and Windows x64.

```bash
npm install
cp .env.example .env     # add keys
npm run dev              # http://localhost:5173
```

| Key in `.env` | Turns on | Without it |
| --- | --- | --- |
| `PRESAGE_API_KEY` | Breathing from the camera | Phrases from the microphone only |
| `GROQ_API_KEY` | Coach agent, follow-up chat, Whisper word timings | Rule-based coach |
| `CLAUDE_API_KEY` + `COACH_PROVIDER=claude` | Claude as the coach agent (`CLAUDE_MODEL`, default `claude-opus-5-5`) | Groq coach |
| `ADAPTION_KEY` + `COACH_PROVIDER=adaption` | [Adaption](https://adaptionlabs.ai/) hosted models as the coach agent, same tool loop (`ADAPTION_MODEL`, default `deepseek-v4.1-flash-1017`) | Groq coach |
| `ADAPTION_TRAINED_URL` + `COACH_PROVIDER=adaption` | Breath Map's own coach, trained with Adaption AutoScientist ([docs/adaption.md](docs/adaption.md)) | Hosted coach |
| `SENTRY_DSN` | Traces of every coaching run | No tracing |

More options: `GROQ_MODEL`, `TRANSCRIBE_AUDIO=false` (keep audio local), `SENTRY_RECORD_AI_IO=false`, `SENTRY_TRACE_URL`,
`PRESAGE_PULSE=true`, `PORT`.

**On Windows:** Smart App Control blocks Presage's unsigned DLLs, and the Visual C++ Redistributable (x64) is needed.
Videos are converted to MJPEG AVI with ffmpeg first, because the OpenCV in Presage's Windows runtime can't open MP4.

## Check, test, screenshots

```bash
npm run check -- --fetch   # every real step: Presage, Groq, the coach agent, Adaption, Sentry, the app (PASS / FAIL per step, keys masked)
npm test                   # 122 tests
npm run ursing:check -- --dir scripts/ursing/clips/<song> --save-session   # Presage vs. a singer's vocal track
npm run ursing:fixture     # songs with saved Presage traces -> test/fixtures (traces + vocal loudness, no audio)
npm run quality            # accuracy table over every fixture: camera, camera + mic, control; reports to Sentry
npm run screenshots        # with the app running; FAKE_VIDEO / FAKE_AUDIO use a video as the webcam
```

The challenge videos are a Remotion project in [`video/`](video/): scenes are timed from each script and its measured
voice lines (`video/src/cuts/*/script.json`), and every voice line is transcribed back with Whisper to catch
mispronounced words. Large and licensed assets (recordings, screenshots, music) stay out of git; `video/scripts/` captures them again.

```bash
cd video && npm install
node scripts/vo3.mjs sentry --engine edge --edge-voice en-US-AndrewNeural   # voice lines + Whisper check
npx remotion render src/index.ts SentryCut out/sentry-cut.mp4             # or PresageCut; --props=props-nobgm.json for no music
```

## Data

Camera frames go only to the local server and Presage's SDK; live video is never saved. Presage's models run on this
computer: during a measured 40 s clip the SDK sent about 2 KB per frame to Presage (a raw frame is about 690 KB), and
Presage's telemetry is off (`PRESAGE_TELEMETRY=false`; the SDK's default is on). The coach (Adaption, Claude or Groq)
gets breathing numbers and lyrics, never video or audio. Sessions are files in `data/`, and every report has a Delete
button. No accounts, no analytics. The full table is on the app's **Consent and data** page (`#/privacy`).

## Credits

URSing dataset (University of Rochester, Zenodo 10.5281/zenodo.6404999, CC BY 4.0) · "Amazing Grace" (public domain) ·
Fraunces, Inter and JetBrains Mono (SIL OFL) · Video music: "Excavation" and "Warm" from Pixabay (Pixabay Content License).

More: [Sentry tracing write-up](docs/sentry-tracing.md)
