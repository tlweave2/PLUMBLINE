#!/usr/bin/env bash
# Runs the overnight build. Each session reads PROGRESS.md and picks up where the last one
# stopped, so a crash, a usage limit or a long session just means the next one carries on.
# Permission mode dontAsk: anything not allowed in .claude/settings.json is refused, not
# asked, so the run never sits at a prompt while you sleep.
# Usage (Git Bash on Windows, or any bash): bash scripts/overnight.sh [max-sessions]
set -u
cd "$(dirname "$0")/.."
MAX="${1:-12}"
mkdir -p .overnight
if tr -d '\r' < DECISIONS.md | grep -Eq '^- \*\*Q[0-9]+\*\* \[open\]'; then
  echo "DECISIONS.md still has open questions. Answer them before starting the run:"
  tr -d '\r' < DECISIONS.md | grep -E '^- \*\*Q[0-9]+\*\* \[open\]'
  exit 1
fi
for run in $(seq 1 "$MAX"); do
  if tr -d '\r' < PROGRESS.md | grep -qx "RUN COMPLETE"; then
    echo "PROGRESS.md says the run is complete. Done."
    break
  fi
  echo "=== Overnight session $run of $MAX, $(date) ==="
  start=$(date +%s)
  claude -p "$(cat scripts/overnight-prompt.txt)" \
    --permission-mode dontAsk \
    --output-format stream-json --verbose \
    > ".overnight/session-$run.jsonl" 2>&1
  code=$?
  echo "Session $run ended with exit code $code"
  # A usage limit or network blip ends a session within minutes. Wait longer then,
  # so the retries aren't used up before the limit resets.
  if [ $(( $(date +%s) - start )) -lt 300 ]; then
    echo "Session ended quickly (usage limit or error?). Waiting 30 minutes."
    sleep 1800
  else
    sleep 60
  fi
done
echo "Read PROGRESS.md: Run status, Blocked, Needs a person. Session logs are in .overnight/."
