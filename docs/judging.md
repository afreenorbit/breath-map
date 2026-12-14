# How Breath Map lines up with each hackathon

Criteria as published on each hackathon's own rules page (read 13 Dec 2026).

## LaunchHacks V (Devpost) · ends 15 Dec, 6:00 PM PST (16 Dec, 7:30 AM IST)

Judged out of 100: five categories of 20 points each: **Innovation, Creativity, Completion, Impact, Technical
Skill**. The rubric gives each a 0-5, 5-10, 10-15 and 15-20 band. The top band, in their words, and what Breath Map shows for it:

| Category | Top band (15-20), their words | What Breath Map shows |
| --- | --- | --- |
| **Innovation** | "Your project uses little-to-no pre-existing systems and uses modern technologies in ways never used before to create a unique and innovative product, not relying on others' work at all." | Breathing read from an ordinary webcam and split into chest vs belly, applied to singing, which until now needed a teacher or a chest strap. The breath detection, phrase finding, lyric alignment, air estimate, coach tools, line scoring and 3D views are all written for this project; Presage, Groq and Sentry are services it calls, not things it wraps. |
| **Creativity** | "Your idea is extremely unique and innovative in a completely new tech genre; you are able to solve a unique problem/address a necessity in a creative way, taking advantage of technology in a highly modern way." | The output is a voice teacher's pencil marks on the singer's own lyrics, not a chart of numbers; a practise-a-line mode that hears where the singer breathed; a 3D "air landscape" of the song; take-vs-take comparison; a one-file handout for a teacher. |
| **Completion** | "There are no missing parts to your submission; your project is well thought-out and follows an obviously advanced schematic/plan with no further steps required for a maximum score." | The whole loop works: consent → live take or uploaded video → report (replay, 2D and 3D) → AI coach and chat → practise a line → breath trainer → progress and comparison. Works without keys in a reduced mode, handles camera refusals and dropped connections, 80 tests, a one-command end-to-end check with real keys, a production build, architecture diagram, README and docs. |
| **Impact** | "Your project could draw change and completely change the way a specific part/the entire whole of society functions." | 54 million people in the US sing in choirs (Chorus America, 2019), and most practise alone between rehearsals. Breath Map gives every one of them the breath feedback that only lessons gave before, and gives teachers homework they can check. Venture path on the Impact page (teachers, choirs, music schools, a phone app), with the cost per coaching run measured on the Agent runs page. |
| **Technical Skill** | "Your project uses many types of advanced technologies and modern systems, like APIs or even various programming languages, to demonstrate an advanced backend system with a well-polished usable final product." | TypeScript backend with a WebSocket live pipeline into the Presage SmartSpectra SDK (live frames and recorded video, with clock alignment), signal processing for breaths and phrases, Groq Whisper word timings, a tool-using Groq agent with model fallback and per-run telemetry, Sentry agent tracing, ffmpeg, three.js shaders, React front end, and Python for the dataset check. |

The rules page's text also asks "Could the project be further developed into a venture?": that sits under Impact above.

Rules met:
- **Code written during the event,** with the commit history showing the work inside the window. The organizers confirmed that AI coding tools may be used.
- **AI tools cited:** the README's "AI tools used" section lists them, and says which parts are Breath Map's own and which are services it calls.
- **Submission:** a demo video and this repository.

## Presage SmartSpectra challenge (DEV) · due 27 Dec, 11:59 PM PST (28 Dec, 1:29 PM IST)

Judged on three criteria, in their words: **"Use of Underlying Technology"**, **"Usability and User Experience"**,
**"Originality and Creativity"**. Ties go to the post with the most positive reactions. The SDK use is visible in this
repository and the demo video.

| Criterion | How Breath Map aims for the top score |
| --- | --- |
| Use of Underlying Technology | Uses both of Presage's breathing traces (upper = chest, lower = belly), not just a rate, in two SDK modes: live frames from the browser camera (`useCustomInput` + `sendFrame`) and recorded video (`useFile`), with clock alignment between the two. The traces drive breath detection, belly share and the air estimate (`server/presage/`, `server/analysis/breath.ts`). Live: a breathing ribbon, signal status and a live belly meter during the take. Optional second signal: heart rate (`PRESAGE_PULSE=true`), filtered to Presage's stable confidence, shown as nerves settling over the take and compared on the lines where the singer ran out, and passed to the coach (`server/analysis/heart.ts`). |
| Usability and User Experience | Consent first, a 4-second settle countdown, clear signal status, a report that reads like a teacher's marked-up sheet, replay with the word lit up, practise-a-line with a pace guide, take-vs-take comparison line by line, a 3D hero and a 3D air view, print-ready lyric sheet, and reduced-motion settings respected. |
| Originality and Creativity | Breathing → breath marks on lyrics is new; chest vs belly is the thing singing teachers actually correct. |

Requirements covered:
- Functional app with the SmartSpectra SDK and live signals (breathing traces and breathing rate).
- Public repository with setup instructions (README, "Running locally").
- Demo video showing the SDK integration and live signals (outline: `docs/demo-video.md`).
- **Consent and data handling:** README "Consent and data handling", the in-app consent step, and `#/privacy`
  (camera consent, storage, sharing, retention, deletion, SDK telemetry, optional AI service use).
- No login needed, so no test credentials.

## Sentry AI agent tracing challenge (DEV) · due 27 Dec, 11:59 PM PST (28 Dec, 1:29 PM IST)

Judged on three criteria, in their words: **"Meaningful use of Sentry Agent Tracing"**, **"How clearly the traces are
explained"**, **"Originality and creativity"**. Ties go to the post with the most positive reactions.

| Criterion | How Breath Map aims for the top score |
| --- | --- |
| Meaningful use of Sentry Agent Tracing | One trace per take: `breath_map.analyze_take` > Whisper, breath analysis, `invoke_agent breath_coach` > a `chat` span per Groq call (tokens) > an `execute_tool` span per tool call (arguments, result, error status). Outcome, tool errors, model fallback and estimated cost are attributes on the agent span. Live takes get their own span. The traces are used to debug real failure paths, not just shown. |
| How clearly the traces are explained | The How it works page draws the span tree; the **Agent runs** page (`#/agent`) turns the same runs into time, tokens, cost and failed tool calls, with each run's trace id and, once `SENTRY_TRACE_URL` is set, a link straight to that trace (also on every report); `docs/sentry-tracing.md` explains the setup, trace shape and failure paths in the order the rules ask for. |
| Originality and creativity | An agent whose tools read real breathing data and write onto a lyric sheet; it can't coach without asking for the data first, so every mark is backed by a visible tool call. |

Requirements covered:
- AI agent instrumented with Sentry Agent Tracing, covering model calls, tool calls and token usage.
- Write-up of setup, performance (latency, tokens, cost) and failure paths: `docs/sentry-tracing.md`, with live per-run numbers on the Agent runs page.
- `npm run check` sends a full trace and prints its id (and a direct link when `SENTRY_TRACE_URL` is set).
- No login needed, so no test credentials.
