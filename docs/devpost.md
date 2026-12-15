# Breath Map: Devpost submission

**Name:** Breath Map

**Tagline (elevator pitch):** See every breath you sing. A webcam breath coach for singers, with a coach built on Adaption.

**Video:** https://youtu.be/oX5RFsy_nxg

**Repository:** https://github.com/afreenorbit/breath-map

**Built with:** typescript, react, node.js, express, vite, presage-smartspectra, whisper, groq, adaption, deepseek, qwen, ollama, sentry, remotion

---

## Inspiration

Breath is the part of singing nobody can see. Voice teachers watch a student's chest and belly and hear where they run out
of air, but most singers practise alone, with no one to tell them they gasped before the high note or took a shallow
chest breath. We wanted a coach that sees your breathing with nothing but the laptop camera you already have.

| ![Sing to your laptop camera](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/home.jpg) | ![Why breath matters](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/impact.jpg) |
|---|---|
| Sing to your laptop camera | Why breath matters |

## What it does

You sing to your laptop camera. Breath Map:

- reads your **chest and belly breathing** from the video in real time (Presage SmartSpectra), with no straps or sensors;
- hears your sung phrases and the words you sing (Whisper word timings);
- finds every place you **ran out of air**, every catch breath, and how much air you had left;
- hands the take to an **AI coach agent** that reads the analysis with six tools, places **breath marks on your
  lyrics** like a voice teacher's pencil, and prescribes drills for the exact problem it found;
- tracks **Progress** across takes, so you can watch your run-outs drop as you practise;
- **Ask a coach**: 1,226 breathing questions answered like a voice teacher would, in English, Hindi, Spanish, French,
  Portuguese and Japanese.

| ![A live take: chest and belly breathing from the webcam](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/live.jpg) | ![The report: breath marks on the lyrics, drills](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/report.jpg) | ![Progress: run-outs drop take after take](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/progress.jpg) |
|---|---|---|
| A live take: chest and belly breathing from the webcam | The report: breath marks on the lyrics, drills | Progress: run-outs drop take after take |

## How we used Adaption

Adaption runs through the whole coach:

1. **Coach agent on Adaption.** With `COACH_PROVIDER=adaption`, the app's tool-using coach agent runs on Adaption's
   hosted DeepSeek V4.1 Flash. On 12 held-out takes of songs no coach had seen, it scores **0.941** on our plan-quality
   rubric, ahead of a local Qwen3.5-4B (0.909) and our rule coach (0.851), and it beats the rule coach on **92%** of takes.
2. **Distilled coaching plans.** The agent coached simulated takes; 86 plans that passed our quality bar (mean score
   0.96) became training data, for about 0.7 credits.
3. **Adaptive Data.** Adaption invented **1,500 singer questions with voice-teacher answers**, half of them translated
   into Hindi, Spanish, French, Portuguese and Japanese, for 150 credits. They ship in the app as **Ask a coach**.
4. **AutoScientist.** We combined the plans and the Q&A into 1,758 rows and Adaption's AutoScientist fine-tuned
   **Qwen3.5-4B**, a coach small enough for a laptop, for under a tenth of a credit.
5. **Quality gate.** `npm run adaption -- compare` scores every coach on held-out songs and reports to Sentry, so a worse
   coach shows up as an issue. Every step that spends credits shows a free estimate first and stops above a cap.

| ![The coach agent on Adaption writes the best plans (0.941)](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/adaption-results.jpg) | ![Coach training: dataset, AutoScientist run, scores](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/coach-training.jpg) | ![Ask a coach: Q&A in six languages](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/ask-coach-hindi.jpg) |
|---|---|---|
| The coach agent on Adaption writes the best plans (0.941) | Coach training: dataset, AutoScientist run, scores | Ask a coach: Q&A in six languages |

## How we built it

TypeScript end to end: a React + Vite web app, an Express server, Presage SmartSpectra for breathing from video, Whisper
for word timings, and an agent loop (get_overview → find_problem_spots → get_line_detail → place_breath_mark →
prescribe_drill → finish) that runs on Adaption, Groq or Claude, with a rule-based coach as a fallback. Sentry traces
every model and tool call. The Adaption pipeline is a CLI (`npm run adaption -- check | feedback | distill | invent |
train | compare`). The demo video is made in Remotion from real screenshots of the app. 108 tests.

| ![Agent runs: every tool call traced in Sentry](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/agent-runs.jpg) | ![The breath trainer](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/breath-trainer.jpg) | ![Sessions](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/devpost/sessions.jpg) |
|---|---|---|
| Agent runs: every tool call traced in Sentry | The breath trainer | Sessions |

## Challenges we ran into

- Rate limits while distilling: we added backoff that honours Retry-After and ran the agent one take at a time.
- Reasoning models spend over 1,000 tokens thinking before they answer, so early scores came out low until we gave them
  room.
- Reading breathing from webcam video is noisy; we validated against a public singing dataset (URSing).
- The fine-tuned checkpoint is a LoRA adapter, and our local server could not load adapters, so the local coach in the
  app runs the base Qwen3.5-4B for now.

## Accomplishments that we're proud of

- A breath coach that works with nothing but a laptop camera.
- Adaption's coach agent writing plans that beat a hand-written rule coach on 92% of unseen songs.
- Coaching answers in six languages, so singers can learn in their own language.
- A measured, repeatable quality gate instead of guessing whether a coach got better.

## What we learned

How to measure an AI coach honestly with held-out songs, how much a good dataset matters, and how to build synthetic and
multilingual training data with Adaption instead of writing it by hand. We learned that the agent is only as good as its
tools: giving it real word timings and checking every breath mark against the actual lyrics did more for plan quality
than any prompt change. We learned that a small local model can come close to a hosted one when the task is narrow and
well specified. And we learned to keep a held-out set of songs from day one, because without it every change "felt" better.

## What's next for Breath Map

Serve the fine-tuned coach locally, so the best coach runs offline on the singer's own computer; collect singers' 👍/👎
on plans to train the next version; and bring Ask a coach answers into the report, in the singer's language. We want
to add a phone mode so singers can practise anywhere, and a teacher view where a voice teacher can see a student's
breath maps between lessons and assign drills. Longer term, Breath Map could follow a singer over months, showing how
phrase length and belly breathing grow, and suggest songs that stretch them just enough.
