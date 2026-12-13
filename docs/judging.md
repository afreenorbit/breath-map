# How Breath Map lines up with each hackathon

Checked against each hackathon's own page on 13 Dec 2026. Re-read the rules before you submit, in case they change.

## LaunchHacks V (Devpost) · ends 15 Dec, 6:00 PM PST (16 Dec, 7:30 AM IST)

Judged out of 100, five categories of 20 points. The rules page names Innovation, Product completion level and
Venture potential; the full rubric is an image on the rules page, so check it for the other two.

| Criterion | Where Breath Map shows it |
| --- | --- |
| Innovation: something new, a real problem, modern tech used in a new way | Breathing from a webcam applied to singing; breath marks pencilled onto the singer's own lyrics; an agent that must read the take's data before it coaches |
| Product completion | Full flow works: consent → live take → report → coach chat → practice plan → progress; works without keys in a reduced mode; 39 tests; one-command check |
| Venture potential | Voice teachers and choir directors assigning checkable breath homework; choirs and worship teams; music schools; a phone app later (Impact page, "Where this could go") |

Rules to meet:
- **Your own code, written during the event.** Fill in the `YOUR CODE` stubs (see README) and commit as you go so the
  version history shows your work.
- **Cite AI tools** in the project description: the README's "AI tools used" section lists them.
- **No outside code except templates.** npm packages are listed in `package.json`.
- **Submit:** a video of the project and the code repository.

## Presage SmartSpectra challenge (DEV) · due 27 Dec, 11:59 PM PST (28 Dec, 1:29 PM IST)

| Requirement | Where |
| --- | --- |
| At least one live Presage signal | Live chest (upper) and belly (lower) breathing traces and breathing rate, drawn as a ribbon while you sing (`server/presage/live.ts`, `web/src/components/Ribbon.tsx`) |
| Solo entry | You |
| DEV post + public repo + demo video | To do at submission |
| Consent & Data Handling section | README "Consent and data handling", the in-app consent step, and the `#/privacy` page |
| No medical claims | Footer, Impact page "What we don't claim", README note |

What makes it stand out: it uses Presage's *two* breathing traces (chest vs belly), not just a rate, and turns them into
something a singer acts on (breath marks on lyrics). The URSing clip check shows the breath finder tested on real singers.

## Sentry AI agent tracing challenge (DEV) · due 27 Dec, 11:59 PM PST (28 Dec, 1:29 PM IST)

| Judged on | Where |
| --- | --- |
| Meaningful use of Sentry | Every coaching run is traced; failed tool calls and model fallbacks show up as span errors, so you can debug why a singer got a bad mark |
| Trace clarity: model calls, tool calls, token usage | One trace per take (`breath_map.analyze_take` > Whisper, breath analysis, agent); `gen_ai.invoke_agent` span; `gen_ai.execute_tool` per tool with arguments and results; Groq chat spans with tokens; session id as conversation id (`server/coach/agent.ts`, `server/instrument.ts`) |
| Originality | An agent whose tools read real breathing data and write onto a lyric sheet |

For the post: screenshot the trace waterfall and the AI Agents view in Sentry after `npm run check`; the check prints the
trace id to search for.
