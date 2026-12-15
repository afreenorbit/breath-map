#!/usr/bin/env bash
# Serve the AutoScientist checkpoint with Ollama as "breath-coach", then score it next to the others.
#   bash scripts/adaption/serve-ollama.sh            (needs Ollama and `ollama pull qwen3.5:4b`)
# Unpacks data/adaption/coach-checkpoint.tgz (zstd-compressed tar) to data/adaption/checkpoint/, finds the LoRA adapter
# (adapter_config.json), writes a Modelfile and runs `ollama create breath-coach`.
set -euo pipefail
cd "$(dirname "$0")/../.."
OLLAMA=${OLLAMA:-ollama}
command -v "$OLLAMA" >/dev/null 2>&1 || OLLAMA="$LOCALAPPDATA/Programs/Ollama/ollama.exe"
BASE=${BASE:-qwen3.5:4b}
d=data/adaption
[ -f $d/coach-checkpoint.tgz ] || { echo "No $d/coach-checkpoint.tgz yet: run npm run adaption -- train --resume"; exit 1; }
rm -rf $d/checkpoint && mkdir -p $d/checkpoint
# Adaption sends a zstd tarball despite the .tgz name; Windows' bsdtar (and GNU tar with zstd) detect it.
if [ -x /c/Windows/System32/tar.exe ]; then /c/Windows/System32/tar.exe -xf $d/coach-checkpoint.tgz -C $d/checkpoint
else tar -xf $d/coach-checkpoint.tgz -C $d/checkpoint; fi
cfg=$(find $d/checkpoint -name adapter_config.json | head -1)
[ -n "$cfg" ] || { echo "No adapter_config.json in the checkpoint; contents:"; find $d/checkpoint | head -30; exit 1; }
adapter=$(cd "$(dirname "$cfg")" && pwd)
echo "Adapter: $adapter"; grep -E '"(base_model_name_or_path|r|lora_alpha)"' "$cfg" || true
printf 'FROM %s\nADAPTER %s\nPARAMETER temperature 0.3\n' "$BASE" "$adapter" > $d/Modelfile
"$OLLAMA" create breath-coach -f $d/Modelfile
echo "Served as breath-coach. Scoring it:"
npm run adaption -- compare --model rules --model adaption:deepseek-v4.1-flash-1017 --model "qwen3.5:4b@http://localhost:11434/v1" --model "breath-coach@http://localhost:11434/v1"
