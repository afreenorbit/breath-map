#!/usr/bin/env bash
# Every N seconds (default 600): write the Adaption run's counts into docs/adaption-progress.md, then commit and push it.
# Run from the repo root:  bash scripts/adaption/snapshot.sh [seconds]
cd "$(dirname "$0")/../.."
every=${1:-600}
export GIT_AUTHOR_NAME="Afreen Hossain" GIT_AUTHOR_EMAIL="131018705+afreenorbit@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
while true; do
  d=data/adaption
  n() { [ -f "$d/$1" ] && grep -c . "$d/$1" || echo 0; }
  inv=$(grep -E "Estimate|Started|Resuming|Invented|✖|running|succeeded|failed" $d/invent.log 2>/dev/null | tail -1)
  dis=$(grep -E "coached|done|cap|✖" $d/distill.log 2>/dev/null | tail -1)
  ids=$(node -e "const s=require('./$d/state.json');console.log(['inventId','trainDatasetId','runId'].filter(k=>s[k]).map(k=>k+' '+s[k]).join(', ')||'none open')" 2>/dev/null)
  snap="## Latest snapshot

Taken $(date '+%Y-%m-%d %H:%M %Z') on the training laptop.

| | |
| --- | --- |
| Agent plans kept (distilled.jsonl) | $(n distilled.jsonl) of 300 takes |
| Invented rows (invented.jsonl) | $(n invented.jsonl) |
| Singer 👍 rows (feedback.jsonl) | $(n feedback.jsonl) |
| Open Adaption ids (state.json) | $ids |
| Last distill line | ${dis:-–} |
| Last invent line | ${inv:-–} |
"
  python - "$snap" <<'PY'
import sys, re
p = 'docs/adaption-progress.md'; s = open(p, encoding='utf-8').read(); snap = sys.argv[1]
s = re.sub(r'## Latest snapshot\n.*?(?=\n## |\Z)', snap.rstrip() + '\n', s, flags=re.S) if '## Latest snapshot' in s else s.replace('## Notes', snap + '\n## Notes', 1)
open(p, 'w', encoding='utf-8').write(s)
PY
  git add docs/adaption-progress.md && git commit -qm "Adaption run snapshot" 2>/dev/null && git push -q 2>/dev/null
  sleep "$every"
done
