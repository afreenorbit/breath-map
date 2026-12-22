---
title: "My singing coach agent wasted 9 of its 12 rounds. Sentry showed me why."
published: false
tags: devchallenge, sentrychallenge, ai, observability
cover_image: https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/media/sentry-cut-poster.jpg
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

## What I Built

**Breath Map** is a breath coach for singers. You sing to your laptop camera, it reads your breathing from the video, and an **AI coach agent** marks your lyric sheet the way a voice teacher would: keep this breath, breathe here instead, you ran out here.

The agent never sees the raw data. It has to ask for it through six tools, so every piece of advice can be traced back to a tool call:

| Tool | What it does |
| --- | --- |
| `get_overview` | Song totals: phrases, breaths, how often the singer ran out |
| `find_problem_spots` | Lines where the singer ran out, gasped or breathed from the chest |
| `get_line_detail` | One line: its words, the air at the start and end, the breath before it |
| `place_breath_mark` | Puts a mark on the lyric sheet, after checking the line and word exist |
| `prescribe_drill` | Picks an exercise from a fixed list, so it can't invent one |
| `finish` | Writes the summary and what to work on next |

- **Harness:** my own tool loop in TypeScript (Node.js), up to 12 rounds per song
- **Models:** DeepSeek V4.1 Flash (hosted by Adaption), Claude Opus 5.5, or gpt-oss-120b on Groq

## Demo

{% embed https://youtu.be/1nfeLikXMhM %}

## Code

{% github afreenorbit/breath-map no-readme %}

**Try it, no login needed:** clone the repo, add a model key and a Sentry DSN to `.env`, run `npm install` and `npm run dev`, then `curl -X POST localhost:8787/api/demo`. It coaches a sample song and sends the full trace.

## How I Traced My Agent with Sentry

I used `@sentry/node`. One song is one trace:

```
analyze_take
├─ transcribe               word timings
├─ breath_analysis          breaths, where the air ran out
└─ invoke_agent             total tokens, cost, outcome
   ├─ chat                  messages, reply, tokens, finish reason
   ├─ execute_tool          arguments and result, red if it failed
   └─ …
```

- **Model calls:** Sentry traces Groq and Claude automatically. Adaption isn't covered, so I write those `gen_ai.chat` spans myself (code below).
- **Tool calls:** every tool gets a span. If a tool rejects a call, the span turns red and shows the reason.
- **Conversations:** the coach run and the singer's follow-up questions share one conversation ID.
- **Budgets:** a run over $0.05 or 15 seconds opens a Sentry issue.
- **Feedback:** a singer's 👍 / 👎 is attached to the trace that wrote the advice.

This is the core of the span I write by hand. The last line is the one that solved the case:

```ts
Sentry.startSpan({ name: `chat ${model}`, op: 'gen_ai.chat', attributes }, async (span) => {
  const reply = read(await callModel());
  span.setAttributes({
    'gen_ai.usage.input_tokens': reply.inputTokens,
    'gen_ai.usage.output_tokens': reply.outputTokens,
    'gen_ai.response.tool_calls': JSON.stringify(reply.toolCalls),
    'gen_ai.response.finish_reasons': JSON.stringify([reply.finishReason]),
  });
});
```

No video or audio is ever sent to Sentry. Prompts and replies can be switched off too, leaving only the numbers.

## What the Traces Showed

### 1. How it performed

On DeepSeek, coaching one song took **12 rounds and 44–54 seconds**. It often gave up before finishing. The trace showed call after call to the model with no tools in between:

![Before: a long run of model calls with no tool calls between them](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/04-before-nine-empty-rounds.jpg)

### 2. What went wrong

I opened one of those calls. It had stopped at **1.2K output tokens** with finish reason **`length`**: an empty reply and no tool call.

![The model call was cut off: 1.2K output tokens, finish reason "length"](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/05-before-finish-reason-length.jpg)

The model thinks before it acts, and the thinking alone used up my 1,200-token limit. **Nine of the 12 rounds produced nothing**, about 10,800 wasted tokens per run.

### 3. How I fixed it

- Raised the output limit to 4,000 tokens.
- When a reply is cut off, the agent now tells the model to think briefly and call the next tool.
- Each run records how many rounds were cut off, so I'll see it if this comes back.

```ts
if (!reply.calls.length) {
  if (reply.truncated) truncated++;   // saved on the agent span
  llm.note(reply.truncated
    ? 'Your last reply ran out of room before it called a tool. Think briefly, then call the next tool straight away.'
    : 'Please use the tools, and call finish when you are done.');
}
```

| Same song, DeepSeek | Before | After |
| --- | --- | --- |
| Rounds | 12 | **5–6** |
| Time | 44–54 s | **19–26 s** |
| Total tokens | 52–62K | **22–28K** |
| Breath marks placed by the agent | 0–8 | **8–9, plus 3 drills** |
| Result | gave up or was forced to stop | **finished on its own** |
| Traces | `eb99a819`, `24e6ac6c` | `e9efe3ca`, `f1cbda83`, `36a8ab17` |

![After: 26.6 seconds, 22K tokens, and tool calls from the start](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/06-after-fix-agent-span.jpg)

Half the time and less than half the tokens. With room to think, the model also began calling several tools at once: five `get_line_detail` calls in one round. The cost was under $0.01 a run either way, so cost alone would never have revealed this bug.

## Traces and Screenshots

**AI Agents dashboard:** 103 model calls, 214 tool calls and 427,908 tokens in one hour of testing.

![Sentry AI Agents dashboard](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/01-ai-agents-dashboard.jpg)

**Budget issues:** runs that cost too much or take too long show up like any other bug.

![Sentry issues: one run over the cost budget, one over the time budget](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/11-issues-over-budget.jpg)

**Feedback:** a 👎 leads straight to the trace behind the advice.

![User feedback linked to the agent's trace](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/12-feedback-on-trace.jpg)

## Bonus

### Conversations show the whole coaching session

The coach's run and the singer's later questions sit in one place, so I can read a session from start to finish:

![A conversation: the singer asks what to practise first and the coach answers](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/10-conversation-follow-ups.jpg)

### Conversations led me to a broken tool call

One conversation stood out with **5 errors**:

![Conversations view: one conversation has 5 errors](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/08-conversations-list.jpg)

That song had no lyrics, but the agent still asked for line 0. The tool's answer was no help: `No line 0. Lines are 0..-1.`

![The broken tool call and its confusing error](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/07-broken-tool-call.jpg)

The cause was my prompt: it said to coach line by line, but this song (trace `1413f517`) had no lines. Now the first tool tells the agent when there are no lyrics, and to go straight to drills. Next run (`f28f5166`): **0 errors in 3 rounds**.

### Wasted tokens: a 37% cheaper Claude run

With Claude, most of the cost was sending the same instructions again every round. I turned on prompt caching and used the traces to check that it worked:

![1,799 of 1,803 input tokens read from the cache](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/13-claude-cache-read.jpg)

| Claude, same song | Input tokens from cache | Cost per run | Trace |
| --- | --- | --- | --- |
| No cache | none | $0.052–0.054 (over budget) | `2820f638`, `1f348002` |
| First run, filling the cache | 0 | $0.059 | `0123a644` |
| Cache in use | 4,887 of 4,893 | **$0.033 (−37%)** | `14e7a5c2` |

The first run costs slightly more because writing to the cache costs extra. Every run after that, while the cache is warm, is cheaper.

**What I learned:** "the agent is slow" told me nothing. One field on one span, `finish_reasons: length`, told me everything.
