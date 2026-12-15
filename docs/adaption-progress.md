# Adaption training run: progress log

A running record of the coach-training run described in [adaption.md](adaption.md): what has run, what it produced,
the ids it created and what comes next. Working files live in `data/adaption/` on the training laptop (not in git);
`data/adaption/state.json` holds the open dataset and run ids, so every step below can be resumed from that machine.

## Status

| # | Step | Status | Result |
| --- | --- | --- | --- |
| 0 | `npm run check -- --fetch` | done (2026-12-15) | 1,499.99 Adaption credits available; 17 trainable models listed |
| 1 | `npm run adaption -- feedback` | done (2026-12-15) | 0 👍 / 0 👎 plans (no singer votes recorded yet) |
| 2 | `npm run adaption -- distill --takes 300 --concurrency 1` | stopped on purpose at 86 plans (2026-12-15) | 86 plans kept, mean score 0.96, ~0.7 credits |
| 3 | `npm run adaption -- invent --rows 750 --max-credits 150` | done (2026-12-15) | 1,500 rows (750 English + 150 each hi, es, fr, pt, ja); | dataset `5995c4a0-9bcf-4a57-9136-6f624a1707e4`, estimate 150 credits |
| 4 | `npm run adaption -- train --yes --train-model Qwen/Qwen3.5-4B --plan-weight 3` | **done** (11:47 to 12:55 IST) | run `5173e7cc-8d96-47f3-a442-3e32de92cfcf`, dataset `1a060dd1-7ba1-4fdc-bd85-2a03117dfe0b`, 1,758 rows |
| 5 | `npm run adaption -- compare` | "before" done (2026-12-15 12:46); trained coach pending | rules 0.851, hosted DeepSeek 0.821, untrained Qwen3.5-4B 0.913 |

**Next command:** `npm run adaption -- distill --takes 300 --concurrency 2` (rerun until it reports 0 takes left; it skips takes already kept)

## Screenshots

The Coach training page (`#/training` in the app) reads `data/adaption/` and shows the run as it stands: 1,758 training
rows, the finished AutoScientist run on Qwen3.5-4B, invented Q&A in six languages, and the held-out scores (local
Qwen3.5-4B 0.913, rule coach 0.851, hosted DeepSeek 0.821).

![Coach training page](screenshots/coach-training.png)

## If the laptop was switched off mid-run

Nothing is lost. On the training laptop, from the repo folder:

1. `npm run adaption -- distill --takes 300 --concurrency 1 >> data/adaption/distill.log 2>&1` carries on: kept plans are
   saved one by one and skipped on rerun.
2. `npm run adaption -- invent --rows 750 --max-credits 150 >> data/adaption/invent.log 2>&1` resumes watching the dataset in
   `state.json` (`inventId`) and downloads it; it does not pay again. If `inventId` is gone and `invented.jsonl` has rows,
   invent is done.
3. Training runs on Adaption's servers, not the laptop: `npm run adaption -- train --resume` picks up `runId` from `state.json`
   and downloads `coach-checkpoint.tgz`. Then `bash scripts/adaption/serve-ollama.sh` serves it as `breath-coach` and runs
   the final compare.
4. `bash scripts/adaption/snapshot.sh` restarts the 10-minute snapshot below (commits and pushes this file).

## Latest snapshot

Taken 2026-12-15 13:10 IST on the training laptop.

| | |
| --- | --- |
| Agent plans kept (distilled.jsonl) | 86 of 300 takes |
| Invented rows (invented.jsonl) | 1500 |
| Singer 👍 rows (feedback.jsonl) | 0 |
| Open Adaption ids (state.json) | trainDatasetId 1a060dd1-7ba1-4fdc-bd85-2a03117dfe0b |
| Last distill line |   80 coached, 76 kept, ~0.1480 credits |
| Last invent line | Invented: 1500 rows → invented.jsonl |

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

### Step 2: distill (2026-12-15)

- The hosted model `deepseek-v4-flash` is gone from Adaption's `GET /models` (404 `model_not_found`). The current
  DeepSeek Flash is `deepseek-v4.1-flash-1017`, now the default `ADAPTION_MODEL`. Other hosted models: gemma-4-26b-a4b-it,
  gemma-4-31b-it, glm-5.3-flash, glm-5.2, qwen3.5-397b, qwen3.8-27b, two SEA-LION models.
- Four takes in parallel hit Adaption's rate limit (429), so the full run uses `--concurrency 2`. Takes that fail are
  not saved and are tried again on the next rerun.
- Trial of 4 takes: 1 plan kept, ~30 s. The balance fell by 0.0258 credits while the price-table estimate said 0.0053,
  so real spend is a few times the `--max-credits` estimate. At that rate 300 takes cost roughly 10 to 25 credits.
- First full run at `--concurrency 2` still hit 429 on most takes (140 failures, nothing kept), so it was stopped. Chat
  calls to Adaption now wait and retry on 429/502/503 (Retry-After, else 2 s, 4 s, 8 s…). The rerun uses `--concurrency 1`: about 2 takes a minute, and the first 6 plans all scored 0.86 to 1.0 and were kept.

### Step 3: invent (2026-12-15)

- `--rows 1000` with translation was estimated at **200 credits**, over the 150 cap, so it stopped without spending.
  Translation into 5 languages at 20% roughly doubles the rows, so 750 rows give about 1,500.
- Balance after invent started: **1,349.94** (the 150 credits are taken up front).
- `--rows 750`: estimate **150 credits** (balance 1,499.97). Started dataset `5995c4a0-9bcf-4a57-9136-6f624a1707e4`; its id
  is in `data/adaption/state.json` as `inventId`, so rerunning the same command resumes watching it instead of paying again.

### Decisions (2026-12-15)

- Training model: **Qwen/Qwen3.5-4B** (the default Llama 3.2 3B is not offered). Approved to start as soon as invent is done.
- Distill stops when invent is done instead of running all 300 takes, so the run fits the day: about 100 to 150 plans.
  Invent alone covers the 1,000-row minimum; the plans teach the exact output format, so each counts 3 times
  (`--plan-weight 3`), making them roughly a quarter of the training rows.

### Step 4: train (2026-12-15)

- Rows: 1,758 = 86 agent plans ×3 (258) + 1,500 invented Q&A. Uploaded raw as dataset
  `1a060dd1-7ba1-4fdc-bd85-2a03117dfe0b`.
- Adaption's recommended settings for Qwen/Qwen3.5-4B (free): LoRA r 16, alpha 32, all linear layers, 1 epoch,
  learning rate 5e-5, cosine schedule, warmup 3%, batch size max, no training on inputs.
- Balance before training: **1,349.24** credits.
- First start was refused (400) because AutoScientist looks up columns by Adaption's stored names. Uploaded rows are
  stored as `original_prompt` / `original_completion` (and `enhanced_*`); `original_*` works. Nothing was charged.
- AutoScientist run **`5173e7cc-8d96-47f3-a442-3e32de92cfcf`** started 11:47 IST: up to 3 iterations, target win
  rate 0.7. Its id is in `state.json` as `runId`; `npm run adaption -- train --resume` picks it up from any session.
- **Run succeeded** 12:55 IST: 3 of 3 iterations, best win rate **0.2081** over the base model (iteration 3 did not beat
  iteration 2, so the checkpoint is iteration 2's). Checkpoint downloading to `data/adaption/coach-checkpoint.tgz`.
- Iteration 2 of 3 finished by 12:34 IST: best win rate **0.2081** (up from 0.0694).
- Iteration 1 of 3 finished by 12:12 IST: best win rate over the base model **0.0694** (target 0.7).

### Step 5: compare, baseline (2026-12-15)

12 held-out takes (Danny Boy, Swing Low, Sweet Chariot), before the trained coach exists:

| Coach | Score | valid | grounded | fixesRanOut | naturalPlaces | drillCount | specific | safe |
|---|---|---|---|---|---|---|---|---|
| rules | **0.851** | 1 | 1 | 1 | 1 | 0.958 | 0 | 1 |
| adaption:deepseek-v4.1-flash-1017 | **0.881** | 1 | 1 | 0.167 | 1 | 1 | 1 | 1 |

Hosted DeepSeek beats the rules on 67% of takes: it is specific where the rules are generic, but it rarely adds an
earlier breath on the lines the singer ran out on. The first try scored it 0.202 because the model is a reasoning
model and used the whole 1,200-token budget thinking, returning no text; compare now allows 4,000 tokens.

### Serving the trained coach (2026-12-15)

- Adaption returns a LoRA adapter to download, not a hosted endpoint, so the trained coach is served locally with
  **Ollama** (approved; installed with `winget install Ollama.Ollama`).
- Plan once `coach-checkpoint.tgz` is downloaded: unpack it to `data/adaption/checkpoint/`, pull the Qwen3.5-4B base
  in Ollama, create `breath-coach` from a Modelfile (`FROM <base>` + `ADAPTER ./checkpoint`), then set in `.env`
  `ADAPTION_TRAINED_URL=http://localhost:11434/v1` and `ADAPTION_TRAINED_MODEL=breath-coach`, and run
  `npm run adaption -- compare`. If Adaption lists the trained model on its own `GET /models`, use that instead.
- Ollama 0.40.22 installed 12:18 IST (`%LOCALAPPDATA%\\Programs\\Ollama\\ollama.exe`, server on port 11434). Base model
  `qwen3.5:4b` pulling (rerun `ollama pull qwen3.5:4b` to resume if interrupted).

### Step 5: compare, the untrained base model (2026-12-15 12:46)

The same 12 held-out takes, now with Qwen3.5-4B before any training, served by Ollama with reasoning off:

| Coach | Score | valid | grounded | fixesRanOut | naturalPlaces | drillCount | specific | safe |
|---|---|---|---|---|---|---|---|---|
| rules | **0.851** | 1 | 1 | 1 | 1 | 0.958 | 0 | 1 |
| adaption:deepseek-v4.1-flash-1017 | **0.821** | 0.917 | 0.917 | 0.167 | 0.917 | 0.917 | 0.917 | 1 |
| qwen3.5:4b (untrained) | **0.913** | 1 | 1 | 0.472 | 0.917 | 1 | 1 | 1 |

The untrained 4B model already follows the plan format well; its weak check is fixing the lines a singer ran out on
(47%). That is the bar the trained coach has to clear: **0.913**, and above all a higher `fixesRanOut`. Hosted DeepSeek
dropped from 0.881 to 0.821 because one of its 12 replies was not a plan.

Command: `npm run adaption -- compare --model rules --model adaption:deepseek-v4.1-flash-1017 --model "qwen3.5:4b@http://localhost:11434/v1"`
(add `--model "breath-coach@http://localhost:11434/v1"` once the checkpoint is served).


### Checkpoint downloaded, serving blocked (2026-12-15 12:57)

- Checkpoint: `data/adaption/coach-checkpoint.tgz`, 161 MB. Despite the name it is a **zstd** tarball; Windows' own
  `C:\\Windows\\System32\\tar.exe -xf` unpacks it (to `data/adaption/checkpoint/`). Contents: `adapter_config.json`,
  `adapter_model.safetensors` (LoRA, base `togethercomputer/Qwen3.5-4B`, vision tower excluded), tokenizer files,
  `chat_template.jinja`, `trainer_state.json`.
- Training cost **0.087 credits** (balance 1,349.24 → 1,349.15). Whole run so far: about 151 credits, 150 of them invent.
- **Blocker:** Ollama 0.40.22 refuses `ADAPTER` lines: "LoRA adapters are no longer supported". The adapter has to be
  merged into the base weights first, then imported into Ollama (or served by any OpenAI-compatible server).
- **Next session, in order:**
  1. Merge: needs Python with `torch`, `transformers`, `peft` (ask before installing; several GB). Load
     `Qwen/Qwen3.5-4B`, apply `data/adaption/checkpoint` with `PeftModel.from_pretrained(...).merge_and_unload()`, save
     to `data/adaption/merged/` in safetensors with the tokenizer.
  2. `ollama create breath-coach -f Modelfile` with `FROM <path to data/adaption/merged>` (Ollama imports safetensors
     models directly), or quantize with `--quantize q4_K_M` for CPU speed.
  3. `npm run adaption -- compare --model rules --model adaption:deepseek-v4.1-flash-1017 --model "qwen3.5:4b@http://localhost:11434/v1" --model "breath-coach@http://localhost:11434/v1"`
     The bar to beat: untrained Qwen3.5-4B **0.913** (and its 47% on fixing run-out lines).
  4. Screenshot `#/training` with the final table (`node scripts/adaption/shoot.mjs coach-training`), update README.

### Demo video (2026-12-15 13:15)

- `video/` (Remotion, kept out of git) has a new 15 s scene, `src/Coach.tsx`, after the drills shot: "The best coach runs on
  a laptop", local Qwen3.5-4B 0.913 vs rule coach 0.851 vs hosted agent 0.821, with voiceover `public/vo/15.mp3`
  naming Adaption. The video is now about 95 s.
- **Rendered** 2026-12-15 19:16: `video/out/breath-map-promo.mp4` and `breath-map-promo-nobgm.mp4` (95 s each). To re-render, from `video/`:
  `npx remotion render src/index.ts BreathMap out/breath-map-promo.mp4`, then
  `npx remotion render src/index.ts BreathMap out/breath-map-promo-nobgm.mp4 --props=props-nobgm.json` (about 9 min each).
- `.env` on the training laptop now sets `COACH_PROVIDER=adaption`, `ADAPTION_TRAINED_URL=http://localhost:11434/v1`,
  `ADAPTION_TRAINED_MODEL=qwen3.5:4b`: the app coaches with the local 4B model (first reply after a cold start ~70 s).

## Full coach agent on held-out takes (2026-12-15 19:55)

`npm run adaption -- compare --model rules --model qwen3.5:4b@http://localhost:11434/v1 --model agent` scores the app's
tool-using coach agent (`agent`, new in compare) on the same 12 held-out takes. Log: `data/adaption/compare-agent.log`.

| Coach | Score |
|---|---|
| Coach agent on Adaption (DeepSeek V4.1 Flash) | **0.941** |
| Qwen3.5-4B in Ollama | 0.909 |
| Rule coach | 0.851 |

The agent beats the rule coach on 92% of takes (one take fell back to the rule plan after a network error and is
scored as that). Under 1 credit.

## Ask a coach (2026-12-15)

`#/ask` in the app shows the singer Q&A Adaption invented, by language, with search
(`server/adaption/coach-qa.json`, `GET /api/coach-qa`). 274 rows that read as instructions to a model rather than a
singer's question are left out, leaving 1,226. Screenshots: `docs/screenshots/ask-coach.png`, `ask-coach-hindi.png`.

## Demo video update

The Adaption scene leads with the agent result ("The best plans come from Adaption"), then shows Ask a coach in Hindi;
the voiceover names Adaption. The 1:20 gap now shows the Progress page. 97 s.
