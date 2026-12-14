# How Breath Map lines up with each hackathon

Criteria re-read from each hackathon's own rules page on 13 Dec 2026. Re-read them before you submit, in case they change.

## LaunchHacks V (Devpost) · ends 15 Dec, 6:00 PM PST (16 Dec, 7:30 AM IST)

Judged out of 100: five categories of 20 points. The rules page and the overview page name three in text. The full
rubric is only an image (linked from the rules page and from the overview page's "Judging Criteria" section), and
image hosts can't be opened from where this was written, so **open it yourself and fill in the other two rows**.

| Criterion (their words) | How Breath Map aims for the full 20 |
| --- | --- |
| **Innovation:** "Does the project revolve around something new? Does it solve a significant problem in society? Is it impactful to society? Does it take advantage of modern technology in a way not commonly used before?" | Breathing read from an ordinary webcam, split into chest vs belly, applied to singing, which nobody does without a teacher or a chest strap. The output is a voice teacher's pencil marks on your own lyrics, plus a mic-only drill that checks you breathed at the marks. The Impact page makes the problem concrete (who it's for, before/after) and backs it with sourced facts: 54 million US choir singers (Chorus America, 2019) and a PLoS ONE study showing trained singers breathe more from the belly while singing. |
| **Product completion level** | The whole loop works end to end: consent → live take (or upload a recorded video) → report with replay, 2D and 3D views → AI coach and chat → practise one line and get scored → breath trainer → progress over takes. Works without keys in a reduced mode. 58 tests, a one-command check with your keys, a production build. |
| **"Could the project be further developed into a venture?"** | Voice teachers assigning checkable breath homework between lessons (already working: a student sends a one-file handout of a take, and compares takes line by line to show progress); choirs, worship teams and music schools; a phone app. See Impact → "Where this could go". Costs per coaching run are measured on the Agent runs page (fractions of a cent), which is the unit economics of a subscription. |
| [fourth category, from the rubric image] | [fill in] |
| [fifth category, from the rubric image] | [fill in] |

Not from the rubric, just what to point at if the two missing rows turn out to be the usual hackathon ones:
technical difficulty → two Presage SDK modes with clock alignment, signal processing for breath detection, a
tool-using AI agent with failure handling, 3D views, 69 tests; design and presentation → the Pages table in the
README, the 3D home page, the printable lyric sheet and the teacher handout.

Rules to meet:
- **Your own code, written during the event.** Fill in the `YOUR CODE` parts (see README) and commit as you go so the
  version history shows your work.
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
