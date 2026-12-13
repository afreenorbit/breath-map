# Draft for the Sentry challenge post (DEV, #sentrychallenge)

The rules ask for: the agent's setup, its performance (latency, tokens, cost), what went wrong and how you
debugged and fixed it, plus Sentry traces and screenshots, and a demo. This draft follows that order.
Everything in [brackets] is for you to fill in from your own runs: run `npm run check`, analyse two or
three real takes, then copy the numbers from the app's **Agent runs** page (`#/agent`) and take the
screenshots from Sentry. Write the post in your own words; this is a scaffold, not the post.

---

## What the agent does

Breath Map watches a singer's chest and belly breathing through the webcam (Presage SmartSpectra) and
hears their phrases through the microphone. The **breath coach agent** then reads that take and writes
breath marks onto the singer's own lyric sheet: keep this breath, breathe here instead, you ran out here.

It can't see the raw data. It has to ask for it through tools, so every claim it makes is backed by a
tool call you can inspect in the trace:

| Tool | What it returns or does |
| --- | --- |
| `get_overview` | song-level numbers: phrases, breaths, how often you ran out, belly share |
| `find_problem_spots` | lines where you ran out, caught breaths, or breathed from the chest |
| `get_line_detail` | one line's words, phrases, air at start and end, the breath before it |
| `place_breath_mark` | writes a mark onto the lyric sheet (validated: the line and word must exist) |
| `prescribe_drill` | picks a drill from a fixed library (it can't invent exercises) |
| `finish` | the summary and what to focus on next time |

Model: `openai/gpt-oss-120b` on Groq, falling back to `llama-3.3-70b-versatile` if that model is unavailable.

## How it's traced

One take is one trace:

```
breath_map.analyze_take              the whole take
├─ breath_map.transcribe             Whisper word timings (Groq)
├─ breath_map.breath_analysis        inhales, phrases, air estimate (attributes: breaths, ran_out, belly_share)
└─ invoke_agent breath_coach         gen_ai.invoke_agent: tokens, tool_calls, outcome, cost_usd
   ├─ chat openai/gpt-oss-120b       one per model call, with token counts (auto-instrumented)
   ├─ execute_tool get_overview      gen_ai.execute_tool: arguments + result
   ├─ execute_tool get_line_detail   red when the tool rejected the call, with the reason
   └─ …
```

Live singing adds a `breath_map.live_take` span with frames sent to Presage and samples received.
The session id is the Sentry conversation id, so the coach chat follow-ups group with the take.
Every `invoke_agent` span also carries the run's outcome, tool error count and estimated cost, and the
app's own Agent runs page shows the same numbers with a link straight to each trace (`SENTRY_TRACE_URL`),
so a singer's report and its trace are one click apart.

[Screenshot: the trace waterfall for one take]
[Screenshot: Insights → AI → Agents, showing the breath_coach agent]

## Performance

From the Agent runs page after [N] real takes:

| | |
| --- | --- |
| Median time per coaching run | [x s] (p95 [y s]) |
| Tokens per run | [n] |
| Estimated cost per run | [$x] (list price for gpt-oss-120b, $0.33 in / $0.71 out per million tokens) |
| Tool calls per run | [n], of which [k%] failed |

[One or two sentences on what dominates the time: usually the number of model rounds, not the tools,
which take about a millisecond each.]

## What went wrong, and how the traces showed it

These are the failure paths the agent hits and how each one looks in Sentry. They are built in and tested against a scripted
fake model (`test/api.test.ts`); replace or add to them with what you actually saw in your real traces.

1. **The model asks about a line that doesn't exist.** It sometimes calls `get_line_detail` with a line
   number past the end of the song. If that threw, the whole coaching run would fall over. Instead the
   tool answers with an error (`No line 99. Lines are 0..7.`), the `execute_tool` span is marked as
   an error with that message, and the model corrects itself on the next round. In the trace you see one
   red tool span followed by a good one.
2. **The model never calls `finish`.** It keeps reading data and never writes the summary. The trace shows
   round after round of read-only tools. Fix: on the last allowed round the agent forces `tool_choice` to
   `finish`; the outcome attribute says `forced_finish` so these runs are easy to filter.
3. **A mark in the wrong place.** `place_breath_mark` checks the line and word index, so a mark can't land
   in the middle of nowhere. The rejected call is visible in its span with the arguments the model sent.
4. **The model is unavailable.** A 404 or "decommissioned" error switches to the fallback model once and
   records `breath_map.model_fallback` on the agent span, so you can count how often it happens.
5. **Groq is down.** The agent span ends with an error and the exception is captured, and the singer still
   gets a report from the rule-based coach. The outcome on the Agent runs page is `failed`.

[Add one story of your own here: a trace that surprised you, what you changed, and the trace after the fix.]

## Try it

[Demo video link] · [Repo link] · No login needed. Without keys it runs in a reduced mode; with a Groq key and
a Sentry DSN in `.env`, `npm run check` sends a full trace and prints its id.
