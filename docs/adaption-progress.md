# Adaption training run: progress log

A running record of the coach-training run described in [adaption.md](adaption.md): what has run, what it produced,
the ids it created and what comes next. Working files live in `data/adaption/` on the training laptop (not in git);
`data/adaption/state.json` holds the open dataset and run ids, so every step below can be resumed from that machine.

## Status

| # | Step | Status | Result |
| --- | --- | --- | --- |
| 0 | `npm run check -- --fetch` | done (2026-12-15) | 1,499.99 Adaption credits available; 17 trainable models listed |
| 1 | `npm run adaption -- feedback` | done (2026-12-15) | 0 👍 / 0 👎 plans (no singer votes recorded yet) |
| 2 | `npm run adaption -- distill --takes 300` | next | |
| 3 | `npm run adaption -- invent --rows 1000 --max-credits 150` | pending | |
| 4 | `npm run adaption -- train --yes` | pending, needs approval of credits | |
| 5 | `npm run adaption -- compare` | pending | |

**Next command:** `npm run adaption -- distill --takes 300`

## Notes

### Step 0: check (2026-12-15)

- Adaption key works with free calls; balance **1,499.998682** credits.
- The free key check sent an invent estimate with no `dataset_prompt`, which the API now rejects (400). Fixed in
  `scripts/e2e.ts`.
- Trainable models reported by `GET /autoscientist/models`: google/gemma-3-4b-pt, google/gemma-4-31B-it,
  openai/gpt-oss-20b, openai/gpt-oss-120b, Llama-3.3-70B-Instruct-Reference, Llama-4-Scout-17B-16E-Instruct,
  Mixtral-8x7B-Instruct, two Nemotron models, Qwen3-4B-Base, Qwen3.5-2B / 4B / 9B / 122B-A10B, Qwen3.6-27B / 35B-A3B.
  **The pipeline's default `meta-llama/Llama-3.2-3B-Instruct` is not on the list**, so training needs
  `--train-model` set to one that is (a small instruct model such as `Qwen/Qwen3.5-4B`).
- Unrelated to Adaption: Presage's SDK is blocked on this laptop by Windows Smart App Control.

### Step 1: feedback (2026-12-15)

- No saved session has a 👍 or 👎 yet, so `feedback.jsonl` is empty. Training rows will come from distill and invent.
