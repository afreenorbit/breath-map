---
title: "My singing coach agent wasted 9 of its 12 rounds. Sentry showed me why."
published: false
tags: devchallenge, sentrychallenge, ai, observability
cover_image: https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/media/sentry-cut-poster.jpg
---

*This is a submission for the [Sentry Agent Tracing Challenge](https://dev.to/challenges/sentry-2026-12-02)*

## What I Built

**Breath Map** is a breath coach for singers. You sing to your laptop camera, it reads your breathing from the video, and an **AI coach agent** marks your lyric sheet the way a voice teacher would: keep this breath, breathe here instead, you ran out here.

This is the app reading my own breathing in its practice game. The light rises as I breathe in and sinks as I breathe out:

![Screen recording: a light rises and sinks with my breathing while breaths and stars are counted](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/presage/low-and-slow-live.gif)

*A real screen recording, cropped to the game. I blurred my face for privacy.*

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

{% embed https://youtu.be/idydsVACuLQ %}

**In the video:** the agent running in the real app (1:00), the same run in Sentry (1:11), and the new cut-off alert (1:17).

## Code

{% github afreenorbit/breath-map no-readme %}

**Try it, no login needed:** clone the repo, add a model key and a Sentry DSN to `.env`, run `npm install` and `npm run dev`, then `curl -X POST "localhost:8787/api/demo?coach=agent"` (on Windows, type `curl.exe`). The agent coaches a sample song and sends the full trace.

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
- **Budgets:** a run over $0.05 or 30 seconds opens a Sentry issue.
- **Cut-off replies:** a model reply that hits its token limit opens an issue of its own.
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
- Each run counts its cut-off rounds, and any run that has one opens a Sentry issue.

```ts
if (reply.truncated) truncated++;   // saved on the agent span, and opens an issue
if (!reply.calls.length) {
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

### 4. A comment made me check my own alert

A reader praised this post for making sure the regression "pages you next time". I checked, and it wouldn't have. I saved the count of cut-off rounds on the span, but only cost and time opened issues. My 15-second limit was also too tight: healthy runs take 19–26 seconds, so a real regression would have landed in an issue that was already open.

So cut-off replies now get their own issue, linked to the run's trace, and the time limit is 30 seconds:

![Sentry issue feed: "Coach replies cut off at the token limit" is its own issue, separate from the time budget](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/14-cut-off-issue.jpg)

To test it, I put the old 1,200-token limit back for one run:

| Same song, DeepSeek, December 23 | Cut-off rounds | Rounds | Time | Result | Trace |
| --- | --- | --- | --- | --- | --- |
| Old limit (1,200), with the nudge | 2 | 8 | 20.3 s | finished | `89e89cfd` |
| Current limit (4,000) | **1** | 7 | 27.5 s | finished | `e006dfda` |

The second row surprised me. Even with the bigger limit, one reply was still cut off, at exactly 4,000 output tokens. Its last breath mark came through without a note:

![The cut-off reply: 4K output tokens, and a place_breath_mark call with no note](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/15-cut-off-reply.jpg)

The run still finished, so nothing looked wrong from outside. Across the 8 runs I made at 4,000 tokens that day, 2 had one cut-off reply each. So the bug is much smaller, but not gone, and now I get told when it happens.

## Traces and Screenshots

**AI Agents dashboard:** 103 model calls, 214 tool calls and 427,908 tokens in one hour of testing.

![Sentry AI Agents dashboard](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/01-ai-agents-dashboard.jpg)

**One run, step by step:** 6 model calls, 21 tool calls, 28K tokens, 25.5 seconds and no errors (trace `6a27a602`).

![Sentry Agent Activity: each model call and tool call of one coaching run, in order](https://raw.githubusercontent.com/afreenorbit/breath-map/main/docs/screenshots/sentry/16-agent-activity.jpg)

**Budget issues:** runs that cost too much or take too long show up like any other bug. (Taken when the time limit was still 15 seconds.)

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
