# Sentry agent tracing in Breath Map

How the breath coach agent is set up, how each take is traced in Sentry, and what the traces
showed: two real bugs found and fixed, and a 37% cost cut that the traces measured.

## What the agent does

Breath Map watches a singer's chest and belly breathing through the webcam (Presage SmartSpectra) and
hears their phrases through the microphone. The **breath coach agent** reads that take and writes
breath marks onto the singer's own lyric sheet: keep this breath, breathe here instead, ran out here.

It can't see the raw data. It has to ask for it through tools, so every claim it makes is backed by a
tool call you can inspect in the trace:

| Tool | What it returns or does |
| --- | --- |
| `get_overview` | song-level numbers: phrases, breaths, how often the singer ran out, belly share |
| `find_problem_spots` | lines where the singer ran out, caught breaths, or breathed from the chest |
| `get_line_detail` | one line's words, phrases, air at start and end, the breath before it |
| `place_breath_mark` | writes a mark onto the lyric sheet (validated: the line and word must exist) |
| `prescribe_drill` | picks a drill from a fixed library (it can't invent exercises) |
| `finish` | the summary and what to focus on next time |

The same tool loop runs on three providers (`COACH_PROVIDER`):

| Provider | Model | Model calls traced by |
| --- | --- | --- |
| Adaption (hosted) | `deepseek-v4.1-flash-1017` | Breath Map's own `traceChat()` in [server/observe.ts](../server/observe.ts) |
| Anthropic | `claude-opus-5-5`, low effort, prompt caching on | Sentry's Anthropic integration plus `traceChat()` usage attributes |
| Groq | `openai/gpt-oss-120b` | Sentry's Groq integration |

Adaption's API is OpenAI-compatible but not auto-instrumented, so Breath Map writes the `gen_ai.chat`
span itself: provider, model, temperature, max tokens, the tools on offer, the messages sent, the reply text,
tool calls, `finish_reasons` and token usage including cached tokens. The trained coach (a fine-tuned
Qwen3.5-4B) goes through the same function.

## How it's traced

One take is one trace:

```
breath_map.analyze_take                 the whole take
├─ breath_map.transcribe                Whisper word timings (Groq)
├─ breath_map.breath_analysis           inhales, phrases, air estimate (breaths, ran_out, belly_share)
└─ invoke_agent breath_coach            gen_ai.invoke_agent: tokens (incl. cached), tool calls, outcome,
   │                                    cost_usd, truncated_rounds, conversation id
   ├─ chat deepseek-v4.1-flash-1017     gen_ai.chat: messages, reply, tool calls, finish_reasons, usage
   ├─ execute_tool get_overview         gen_ai.execute_tool: arguments + result
   ├─ execute_tool get_line_detail      red when the tool rejected the call, with the reason
   └─ …
```

- **Conversations.** The take's session id is set as the conversation id *before* the agent span starts
  (`Sentry.setConversationId`, plus `gen_ai.conversation.id` on the span). The coach run and the singer's
  "Ask the coach" follow-ups (Groq) then show up as one conversation in Sentry's Conversations view.
- **Live singing** adds a `breath_map.live_take` span: frames sent to Presage, samples received, readiness
  codes, and now how many live coaching cues the singer saw (`breath_map.live_cue.low_air`, `.belly`,
  `.good`, `.long_phrase`). The breathing game adds a `breathing game` transaction with its own cue counts.
- **Feedback.** 👍 / 👎 under the coach's advice is sent as Sentry user feedback on the trace of the run that
  wrote it.
- **Budgets.** Each run sends cost, latency and tokens as metrics. A run over `AGENT_BUDGET_USD` ($0.05) or
  `AGENT_BUDGET_MS` (30 s) raises a warning issue with the run attached.
- **Cut-off replies.** A run with any reply that hit its token limit raises its own warning issue, "Coach replies cut off
  at the token limit", linked to the run's trace. It has its own fingerprint, so it can't hide inside a slow-run issue.
  Failed runs and "Ask the coach" answers (`COACH_CHAT_MAX_TOKENS`, default 1,500) count too.
- **Privacy.** No video, no audio, ever. Prompts and replies are recorded only while `SENTRY_RECORD_AI_IO` is on
  (default on in development); turn it off and the spans keep only the numbers.

## What the traces showed

### 1. The Adaption coach wasted a quarter of its tokens on replies it never finished

Before the fix, the Adaption agent on the sample song took **12 rounds, 44–54 s and 52–62k tokens**, and ended
`gave_up` or `forced_finish` with 0–8 marks of its own. The AI Agents dashboard only said "slow". The chat spans
said why: from round 3 on, every model call stopped at **exactly 1,200 output tokens** with
`gen_ai.response.finish_reasons: ["length"]`, an empty reply and no tool call. DeepSeek V4.1 Flash thinks before it
calls a tool, and the thinking used up the whole `max_completion_tokens` budget. Nine rounds out of twelve were thrown
away, about **10.8k output tokens per run**.

Fix ([server/coach/llm.ts](../server/coach/llm.ts), [server/coach/agent.ts](../server/coach/agent.ts)):

- the output budget is now `COACH_MAX_TOKENS` (default 4,000) for Groq and Adaption;
- `ask()` reports a cut-off reply (`finish_reason === 'length'`, or Claude's `stop_reason === 'max_tokens'`);
- when a round is cut off with no tool call, the next message tells the model: think briefly, then call the next tool;
- the agent span counts cut-off rounds in `breath_map.truncated_rounds`, and any run with one raises an issue.

| Adaption agent, sample song | Rounds | Time | Tokens in / out | Outcome | Marks by the agent |
| --- | --- | --- | --- | --- | --- |
| Before (traces `eb99a819…`, `24e6ac6c…`) | 12 | 44–54 s | 41–50k / 10.5–12.3k | `gave_up` / `forced_finish` | 0–8 |
| After (traces `e9efe3ca…`, `f1cbda83…`, `36a8ab17…`) | 5–6 | 19–26 s | 18–23k / 4.4–5.2k | `finished` | 8–9, plus 3 drills |

Half the time, less than half the tokens, and every run finished on its own. With the room to think, the model also
started making parallel tool calls (five `get_line_detail` calls in one round).

### 2. A broken tool call on songs without lyrics

The Conversations view showed one conversation with **5 errors** (`970ecc07`, a URSing take that has no lyric sheet).
Its trace (`1413f517…`) has two red `get_line_detail` spans: the agent asked for line 0 and line 1, and the tool answered
`No line 0. Lines are 0..-1.`. The agent was told to coach line by line, but this take had no lines. It wasted a round
and then guessed.

Fix ([server/coach/tools.ts](../server/coach/tools.ts)): `get_overview` now says up front that the take has no lyrics,
so there are no lines or words to mark, and to coach from the overview and problem spots, prescribe drills, then
finish. `get_line_detail` and `place_breath_mark` answer the same way if they are called anyway. After the fix
(trace `f28f5166…`): 0 errors, 3 rounds, drills prescribed.

### 3. Claude prompt caching, measured span by span

Claude Opus 5.5 at low effort makes 12–13 parallel tool calls in 2–3 rounds, so its cost is mostly input: the long system
prompt and tool definitions, sent again every round. With `CLAUDE_CACHE` (default on) the request carries
`cache_control` on the system block and on the conversation. The chat spans record
`gen_ai.usage.cache_read.input_tokens` and `cache_creation.input_tokens`, and the cost estimate
([server/coach/cost.ts](../server/coach/cost.ts)) bills cache reads at 0.1× and writes at 1.25× the input price.

| Claude run, sample song | Cache read / written | Cost |
| --- | --- | --- |
| No cache (traces `2820f638…`, `1f348002…`) | – | $0.052–0.054 |
| Cache, first run (`0123a644…`) | 0 / 4,834 | $0.059 |
| Cache, warm (`14e7a5c2…`) | 4,887 of 4,893 input tokens read from cache | **$0.033** (−37%) |
| Warm, a different song (`cb7ecc30…`) | 3,298 read | $0.019 |

The first cached run costs a little more, because writing the cache costs 1.25×. Every later run within the cache window is
cheaper, and the uncached Claude runs were the ones raising the over-budget ($0.05) warning issues.

## Screenshots

| | |
| --- | --- |
| ![AI Agents dashboard](screenshots/sentry/01-ai-agents-dashboard.jpg) AI Agents: runs, cost, LLM calls, tokens, tool calls | ![Models, tools and traces](screenshots/sentry/02-ai-agents-models-tools-traces.jpg) Models and tools by volume, with the traces |
| ![Before: empty rounds](screenshots/sentry/04-before-nine-empty-rounds.jpg) Before: round after round of chat spans and no tool calls | ![finish_reasons length](screenshots/sentry/05-before-finish-reason-length.jpg) Why: 1.2K output tokens, `finish_reasons: [length]` |
| ![After the fix](screenshots/sentry/06-after-fix-agent-span.jpg) After: 26.6 s, 22K tokens, tool calls from round 2 | ![Broken tool call](screenshots/sentry/07-broken-tool-call.jpg) Broken tool call: `No line 0. Lines are 0..-1.` |
| ![Conversations](screenshots/sentry/08-conversations-list.jpg) Conversations: the no-lyrics take stands out with 5 errors | ![Conversation transcript](screenshots/sentry/09-conversation-transcript.jpg) One conversation: the coach run… |
| ![Follow-ups](screenshots/sentry/10-conversation-follow-ups.jpg) …and the singer's follow-up questions, grouped with it | ![Claude cache read](screenshots/sentry/13-claude-cache-read.jpg) Claude: 1,799 of 1,803 input tokens read from the cache |
| ![Over budget issues](screenshots/sentry/11-issues-over-budget.jpg) Budget warnings as issues | ![Feedback on the trace](screenshots/sentry/12-feedback-on-trace.jpg) A singer's 👎 with the trace that wrote the plan |

## Trying it

No login needed. With an Adaption, Claude or Groq key and a Sentry DSN in `.env`:

```bash
COACH_PROVIDER=adaption npm run dev
curl -X POST "localhost:8787/api/demo?coach=agent"   # coaches the sample song; coach.traceId in the reply is its trace
```

`npm run check` sends a full trace and prints its id; `npm test` covers the failure paths against a scripted model.
