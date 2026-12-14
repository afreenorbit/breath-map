# How Breath Map lines up with each hackathon

Criteria re-read from each hackathon's own rules page on 13 Dec 2026. Re-read them before you submit, in case they change.

## LaunchHacks V (Devpost) · ends 15 Dec, 6:00 PM PST (16 Dec, 7:30 AM IST)

Judged out of 100: five categories of 20 points each: **Innovation, Creativity, Completion, Impact, Technical
Skill**. The rubric chart (an image on the rules page, read from a screenshot on 14 Dec) gives each a 0-5, 5-10,
10-15 and 15-20 band. The top band, in their words, and what Breath Map shows for it:

| Category | Top band (15-20), their words | What Breath Map shows |
| --- | --- | --- |
| **Innovation** | "Your project uses little-to-no pre-existing systems and uses modern technologies in ways never used before to create a unique and innovative product, not relying on others' work at all." | Breathing read from an ordinary webcam and split into chest vs belly, applied to singing, which until now needed a teacher or a chest strap. The breath detection, phrase finding, lyric alignment, air estimate, coach tools, line scoring and 3D views are all written for this project; Presage, Groq and Sentry are services it calls, not things it wraps. |
| **Creativity** | "Your idea is extremely unique and innovative in a completely new tech genre; you are able to solve a unique problem/address a necessity in a creative way, taking advantage of technology in a highly modern way." | The output is a voice teacher's pencil marks on your own lyrics, not a chart of numbers; a practise-a-line mode that hears where you breathed; a 3D "air landscape" of the song; take-vs-take comparison; a one-file handout for your teacher. |
| **Completion** | "There are no missing parts to your submission; your project is well thought-out and follows an obviously advanced schematic/plan with no further steps required for a maximum score." | The whole loop works: consent → live take or uploaded video → report (replay, 2D and 3D) → AI coach and chat → practise a line → breath trainer → progress and comparison. Works without keys in a reduced mode, handles camera refusals and dropped connections, 72 tests, a one-command check with your keys, a production build, architecture diagram, README and docs. |
| **Impact** | "Your project could draw change and completely change the way a specific part/the entire whole of society functions." | 54 million people in the US sing in choirs (Chorus America, 2019), and most practise alone between rehearsals. Breath Map gives every one of them the breath feedback that only lessons gave before, and gives teachers homework they can check. Venture path on the Impact page (teachers, choirs, music schools, a phone app), with the cost per coaching run measured on the Agent runs page. |
| **Technical Skill** | "Your project uses many types of advanced technologies and modern systems, like APIs or even various programming languages, to demonstrate an advanced backend system with a well-polished usable final product." | TypeScript backend with a WebSocket live pipeline into the Presage SmartSpectra SDK (live frames and recorded video, with clock alignment), signal processing for breaths and phrases, Groq Whisper word timings, a tool-using Groq agent with model fallback and per-run telemetry, Sentry agent tracing, ffmpeg, three.js shaders, React front end, and Python for the dataset check. |

The rules page's text also asks "Could the project be further developed into a venture?": that sits under Impact above.

To score at the top of Innovation, say in the video and Devpost text which parts you wrote and which are services
you call, and show the support score and report line working.

Rules to meet:
- **Code written during the event.** You confirmed with the organizers that AI coding tools may be used. Commit
  as you go so the version history shows the work happened in the window.
- **Cite AI tools** in the project description: the README's "AI tools used" section lists them.
- **Submit:** a video of the project and the code repository.

## Presage SmartSpectra challenge (DEV) · due 27 Dec, 11:59 PM PST (28 Dec, 1:29 PM IST)

Judged on three criteria, in their words: **"Use of Underlying Technology"**, **"Usability and User Experience"**,
**"Originality and Creativity"**. Ties go to the post with the most positive reactions. Judges check the SDK use in
your public repo and demo video.

| Criterion | How Breath Map aims for the top score |
| --- | --- |
| Use of Underlying Technology | Uses both of Presage's breathing traces (upper = chest, lower = belly), not just a rate, in two SDK modes: live frames from the browser camera (`useCustomInput` + `sendFrame`) and recorded video (`useFile`), with clock alignment between the two. The traces drive breath detection, belly share and the air estimate (`server/presage/`, `server/analysis/breath.ts`). Live: a breathing ribbon, signal status and a live belly meter while you sing. Optional second signal: heart rate (`PRESAGE_PULSE=true`), filtered to Presage's stable confidence, shown as nerves settling over the take and compared on the lines where you ran out, and passed to the coach (`server/analysis/heart.ts`). |
| Usability and User Experience | Consent first, a 4-second settle countdown, clear signal status, a report that reads like a teacher's marked-up sheet, replay with the word lit up, practise-a-line with a pace guide, take-vs-take comparison line by line, a 3D hero and a 3D air view, print-ready lyric sheet, and reduced-motion settings respected. |
| Originality and Creativity | Breathing → breath marks on lyrics is new; chest vs belly is the thing singing teachers actually correct. |

Submission checklist (their list):
- [ ] DEV post using the template, tag `#presagechallenge`
- [x] Functional app with the SmartSpectra SDK and at least one live signal (breathing traces + breathing rate)
- [ ] Public repo with setup instructions (README Quick start is ready)
- [ ] Demo video showing the SDK integration and live signals (shot list: `docs/demo-video.md`)
- [x] **Consent and Data Handling section:** README "Consent and data handling", the in-app consent step, and `#/privacy`
      (covers camera consent, storage, sharing, retention, deletion, SDK telemetry, optional AI service use)
- [x] No login needed, so no test credentials

## Sentry AI agent tracing challenge (DEV) · due 27 Dec, 11:59 PM PST (28 Dec, 1:29 PM IST)

Judged on three criteria, in their words: **"Meaningful use of Sentry Agent Tracing"**, **"How clearly the traces are
explained"**, **"Originality and creativity"**. Ties go to the post with the most positive reactions.

| Criterion | How Breath Map aims for the top score |
| --- | --- |
| Meaningful use of Sentry Agent Tracing | One trace per take: `breath_map.analyze_take` > Whisper, breath analysis, `invoke_agent breath_coach` > a `chat` span per Groq call (tokens) > an `execute_tool` span per tool call (arguments, result, error status). Outcome, tool errors, model fallback and estimated cost are attributes on the agent span. Live takes get their own span. The traces are used to debug real failure paths, not just shown. |
| How clearly the traces are explained | The How it works page draws the span tree; the **Agent runs** page (`#/agent`) turns the same runs into time, tokens, cost and failed tool calls, with each run's trace id and, once `SENTRY_TRACE_URL` is set, a link straight to that trace (also on every report); `docs/sentry-post.md` is a draft write-up in the order the rules ask for. |
| Originality and creativity | An agent whose tools read real breathing data and write onto a lyric sheet; it can't coach without asking for the data first, so every mark is backed by a visible tool call. |

Submission checklist (their list):
- [ ] DEV post using the template, tag `#sentrychallenge`
- [x] AI agent instrumented with Sentry Agent Tracing, covering model calls, tool calls and token usage
- [ ] Write-up of setup, performance (latency, tokens, cost), what went wrong and how it was fixed: draft in
      `docs/sentry-post.md`, numbers from the Agent runs page after real runs
- [ ] Sentry traces and screenshots in the post (after `npm run check`, which prints the trace id)
- [ ] Demo video or working link
- [x] No login needed, so no test credentials

Note: each DEV challenge allows one entry per person, and both must be new projects.
