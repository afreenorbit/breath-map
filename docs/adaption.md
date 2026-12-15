# Training Breath Map's own coach with Adaption

Breath Map's coach is a tool-using agent on a large hosted model. This pipeline uses [Adaption](https://adaptionlabs.ai/)
to train a small coach of its own from three sources, then measures whether it got better before anyone relies on it.

```
coach 👍 / 👎  ──► feedback.jsonl ─┐
hosted agent on simulated takes ──► distilled.jsonl ─┼──► training.jsonl ──► Adaption dataset ──► AutoScientist ──► LoRA checkpoint
Adaption invent (+ translate) ──► invented.jsonl ──┘                                                            │
                                                                                                                ▼
                         held-out songs ──► compare: rules vs hosted vs trained ──► table + Sentry metrics + quality.json
```

Everything is one command, `npm run adaption -- <step>`, and every step takes `--dry-run`. Files go to `data/adaption/`
(ignored by git). Steps that spend Adaption credits get a free estimate first and stop above a cap.

| Step | What it does | Credits |
| --- | --- | --- |
| `feedback` | Turns every coach plan a singer marked 👍 into a training row (👎 plans go to `feedback-down.jsonl` and are kept out). | none |
| `distill --takes 300` | Runs the full coach agent on simulated takes of 8 public-domain songs and keeps plans that score at least `--min-score` (0.85). Uses the coach provider in `.env` (Adaption hosted, Groq or Claude). Resumable. | model tokens only, capped by `--max-credits` (default 5) |
| `invent --rows 1000` | Adaption invents singer breath Q&A (no medical advice), translated into `--languages hi,es,fr,pt,ja` at `--sample-rate 0.2`. Free estimate first; refuses above `--max-credits` (default 150) or the balance. | the estimate it prints |
| `train` | Joins the three files (👍 rows count three times; `--plan-weight N` repeats the agent's plans N times), needs at least 1,000 rows, uploads them raw, asks Adaption for recommended settings, shows the credit balance, and stops. `train --yes` starts AutoScientist (SFT, LoRA, `--train-model meta-llama/Llama-3.2-3B-Instruct`, `--max-iterations 3`), waits, and saves `coach-checkpoint.tgz`. `--resume` picks up a run. | see below |
| `compare` | Scores coaches on 2 held-out songs × `--seeds` singers and writes a before/after table, a win rate, and Sentry metrics `breath_map.adaption.plan_score` and `breath_map.adaption.win_rate`; a drop opens a Sentry warning issue. | hosted model tokens only |

The same text is used for training and for coaching: a short brief of the take (lyrics with line numbers and word counts,
take stats, problem spots, drill ids) and a reply that is one JSON plan (summary, focus, breath marks, drills). Small
models with small contexts can follow that, and the server checks every mark and drill against the lyrics before use.

## Scoring a plan

`compare` gives each plan a score from 0 to 1, the mean of seven checks:

| Check | Passes when |
| --- | --- |
| valid | the reply is one JSON plan |
| grounded | its marks and drills point at real lines, words and drills |
| fixesRanOut | every line the singer ran out on gets an earlier breath |
| naturalPlaces | added breaths don't split a phrase (not after "a", "the", "and"…) |
| drillCount | two or three drills |
| specific | the summary quotes the singer's own words or a line number |
| safe | no medical claims |

The rule-based coach scores about 0.85 on the held-out takes; a trained coach is worth using when it beats that and
the hosted agent.

## Using the trained coach

AutoScientist returns a LoRA adapter (`adapter_config.json`, `adapter_model.safetensors`). Serve it with any
OpenAI-compatible server, for example Ollama (`FROM llama3.2:3b` plus `ADAPTER ./checkpoint` in a Modelfile) or vLLM
(`--enable-lora`), then set:

```bash
COACH_PROVIDER=adaption
ADAPTION_TRAINED_URL=http://localhost:11434/v1
ADAPTION_TRAINED_MODEL=breath-coach
```

The coach then writes each plan in one call, with no tool loop, and falls back to the rule-based coach if the reply is
not a usable plan. Its runs are traced in Sentry as `invoke_agent breath_coach_trained`. `npm run check` sends it the
sample song and prints its score, and `npm run adaption -- compare` puts it next to the others.

## Where the API shapes come from

The client in `server/adaption/api.ts` follows Adaption's API reference
([docs.adaptionlabs.ai/api](https://docs.adaptionlabs.ai/api)) as published in their official Python SDK (`adaption`
0.21.0), and the guides on uploading, inventing, translating and AutoScientist. The tests run every command against a
fake server with those shapes.

| Call | Used by |
| --- | --- |
| `POST /datasets` → presigned `PUT` → `POST /datasets/{id}/upload/complete` (size + sha256) | `train` |
| `GET /datasets/{id}/status`, `GET /datasets/{id}/download?fileFormat=jsonl` | `invent`, `train` |
| `POST /datasets/invent` with `estimate: true`, then without; `translate: {languages, sample_rate}` | `invent`, credit balance |
| `POST /autoscientist/recommend-hyperparams`, `POST /autoscientist`, `GET /autoscientist/{id}`, `GET /autoscientist/{id}/download` | `train` |
| `GET /autoscientist/models` | `npm run check` |
| `POST /chat/completions` (OpenAI-compatible) | coach agent, `distill`, `compare` |

Things the docs leave open, and what the pipeline does about them:

- **AutoScientist cost.** There is no estimate call for training, so `train` stops before starting and asks for `--yes`.
  The credit balance is printed before and after.
- **Hosting.** The docs describe downloading the trained checkpoint, not serving it from Adaption, so it is served locally.
- **Minimum size.** Small models need at least 1,000 rows; preference (DPO) training needs 12,000 pairs, so the coach is
  trained with instruction tuning (SFT).
- **Invent pricing** is marked provisional, and translated rows are billed after expansion; the estimate is the number
  to trust.
- **Raw uploads** (`processing_mode: raw`) are not said to cost credits.
