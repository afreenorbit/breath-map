---
title: "Breath Map: Sentry showed my singing coach was throwing away a quarter of its thinking"
published: false
tags: sentrychallenge, devchallenge, ai, observability
cover_image: https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/05-before-finish-reason-length.jpg
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02).*

## What I Built

**Breath Map** is a breath coach for singers. You sing to your laptop camera. Presage SmartSpectra reads your chest and
belly breathing from the video, the microphone finds your sung phrases, and an **AI coach agent** writes breath marks
onto your own lyric sheet, the way a voice teacher pencils them in: keep this breath, breathe here instead, you ran
out here.

The agent can't see the raw data. It has to ask for it through six tools (`get_overview`, `find_problem_spots`,
`get_line_detail`, `place_breath_mark`, `prescribe_drill`, `finish`), so everything it tells a singer is backed by a tool
call. The same tool loop runs on three providers: **Adaption** (DeepSeek V4.1 Flash), **Claude Opus 5.5** and
**Groq** (gpt-oss-120b).

## Demo

{% embed https://youtu.be/oX5RFsy_nxg %}

The Sentry cut (1:39): [watch it on GitHub](https://github.com/afreenorbit/breath-map/blob/main/docs/media/sentry-cut.mp4).

<!-- TODO: upload docs/media/sentry-cut.mp4 to YouTube and swap the embed above for it -->

## Code

{% github afreenorbit/breath-map %}

The tracing lives in [`server/observe.ts`](https://github.com/afreenorbit/breath-map/blob/main/server/observe.ts) and
[`server/coach/agent.ts`](https://github.com/afreenorbit/breath-map/blob/main/server/coach/agent.ts). The full write-up
is in [`docs/sentry-tracing.md`](https://github.com/afreenorbit/breath-map/blob/main/docs/sentry-tracing.md).

## How I Traced My Agent with Sentry

One sung take is one trace:

```
breath_map.analyze_take
├─ breath_map.transcribe              Whisper word timings
├─ breath_map.breath_analysis         breaths, ran_out, belly_share
└─ invoke_agent breath_coach          tokens (incl. cached), cost, outcome, truncated_rounds
   ├─ chat deepseek-v4.1-flash-1017   messages, reply, tool calls, finish_reasons, usage
   ├─ execute_tool get_overview       arguments + result
   ├─ execute_tool get_line_detail    red when the tool rejected the call
   └─ …
```

- **Agent and tool spans.** `gen_ai.invoke_agent` around the loop and `gen_ai.execute_tool` around every tool, with
  arguments and results. A rejected call (a line that doesn't exist, a word index off the end) marks its span as an
  error with the reason, and the model gets that reason back.
- **Model calls on a provider Sentry doesn't know.** Groq and Anthropic are auto-instrumented. Adaption's API is
  OpenAI-compatible but isn't, so I wrote `traceChat()`: a `gen_ai.chat` span with provider, model, max tokens, the tools
  on offer, input messages, reply text, tool calls, `gen_ai.response.finish_reasons` and token usage including cached
  tokens. Without it the Adaption runs were a black box in the AI Agents dashboard.
- **Conversations.** The take's session id becomes the conversation id (`Sentry.setConversationId` *before* the agent
  span starts, plus `gen_ai.conversation.id`). The coach run and the singer's "Ask the coach" follow-ups group into one
  conversation.
- **Feedback on the trace.** The 👍 / 👎 under the coach's advice goes to Sentry as user feedback attached to the trace of
  the run that wrote it.
- **Budgets as issues.** Every run sends cost, latency and tokens as metrics. A run over $0.05 or 15 s raises a warning
  issue.
- **Live takes.** Frames sent to Presage, samples back, readiness codes and the live coaching cues a singer saw are span
  attributes and metrics.

No video or audio ever goes to Sentry. Prompt and reply text can be switched off with `SENTRY_RECORD_AI_IO=false`.

## What the Traces Showed

### Performance: the Adaption coach was thinking itself out of room

The AI Agents dashboard said the Adaption agent was slow: **12 rounds and 44–54 s** to coach a 2-minute song, ending
`gave_up` or `forced_finish` with few marks of its own.

![Round after round of chat spans and no tool calls](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/04-before-nine-empty-rounds.jpg)

### What went wrong

Opening the chat spans showed it. From round 3 on, every model call had exactly **1.2K output tokens** and
`finish_reasons: ["length"]`, with an empty reply and no tool call:

![1.2K output tokens, finish_reasons length](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/05-before-finish-reason-length.jpg)

DeepSeek V4.1 Flash reasons before it calls a tool, and its reasoning was using up my whole 1,200-token
`max_completion_tokens`. Nine rounds in twelve were thrown away: about **10.8k wasted output tokens per run**, and the
loop ran out of rounds before the coach finished.

### How I fixed it

- the output budget is now `COACH_MAX_TOKENS` (default 4,000);
- `ask()` reports cut-off replies (`finish_reason: "length"`, or Claude's `max_tokens`);
- after a cut-off round with no tool call, the agent tells the model to think briefly and call the next tool;
- the agent span counts cut-off rounds (`breath_map.truncated_rounds`), so a regression shows up in Sentry.

| Adaption agent, sample song | Rounds | Time | Tokens in / out | Outcome |
| --- | --- | --- | --- | --- |
| Before | 12 | 44–54 s | 41–50k / 10.5–12.3k | `gave_up` / `forced_finish` |
| After | 5–6 | 19–26 s | 18–23k / 4.4–5.2k | `finished`, 8–9 marks, 3 drills |

![After the fix: 26.6 s, 22K tokens, and tool calls from round two](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/06-after-fix-agent-span.jpg)

Half the time, less than half the tokens, and every run finished on its own. With room to think, the model also started
making parallel tool calls.

## Traces and Screenshots

| | |
| --- | --- |
| ![AI Agents dashboard](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/01-ai-agents-dashboard.jpg) | ![Models and tools](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/02-ai-agents-models-tools-traces.jpg) |
| AI Agents: runs, cost, LLM calls, tokens, tool calls | Three models and six tools by volume |
| ![Over budget](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/11-issues-over-budget.jpg) | ![Feedback](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/12-feedback-on-trace.jpg) |
| Budget warnings as issues | A singer's 👎, linked to the trace that wrote the plan |

## Bonus

### Conversations, and a broken tool call they surfaced

The Conversations view groups each take's coach run with the singer's follow-up questions:

| | |
| --- | --- |
| ![Conversation](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/09-conversation-transcript.jpg) | ![Follow-ups](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/10-conversation-follow-ups.jpg) |

It also made one conversation stand out, with **5 errors**:

![Conversations: one with 5 errors](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/08-conversations-list.jpg)

That take had no lyric sheet. The agent was told to coach line by line, so it asked for line 0 and line 1, and the tool
answered `No line 0. Lines are 0..-1.`:

![Broken tool call](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/07-broken-tool-call.jpg)

Now `get_overview` says up front that the take has no lyrics, so there are no lines to mark, and to coach from the
overview, prescribe drills and finish. The line tools give the same answer if they're called anyway. After the fix:
0 errors, 3 rounds, drills prescribed.

### Wasted tokens: prompt caching, measured

Claude Opus 5.5 at low effort coaches a song in 2–3 rounds with 12–13 parallel tool calls, so its cost is mostly input:
the system prompt and tool definitions, sent again every round. I turned on prompt caching and recorded the cache
reads and writes on every chat span:

![1,799 of 1,803 input tokens read from cache](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/13-claude-cache-read.jpg)

| Claude run, sample song | Cache read / written | Cost |
| --- | --- | --- |
| No cache | – | $0.052–0.054 (over the $0.05 budget) |
| First cached run | 0 / 4,834 | $0.059 |
| Warm cache | 4,887 of 4,893 read | **$0.033 (−37%)** |

The first cached run costs a little more (a cache write is 1.25× the input price). After that every run is under budget,
and the over-budget warnings stopped.

**Try it:** no login needed. Clone the repo, put an Adaption, Claude or Groq key and a Sentry DSN in `.env`, run
`npm run dev`, then `curl -X POST localhost:8787/api/demo`.
