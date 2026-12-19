#!/usr/bin/env bash
# Stop hook for the overnight build. Claude Code runs this every time Claude tries to end
# a turn. Exit 2 sends Claude back to work with the message on stderr.
#
# Always blocks (the fix is always possible and cheap):
#   1. Pinned files (AGENTS.md, CLAUDE.md, SPEC.md, BUILD_STEPS.md, .claude/, the
#      overnight scripts) must match their fingerprints. Restore them with git.
#   2. No skipped, .only or todo tests.
# Blocks once in a row (if Claude was already sent back by this hook it may stop, so it
# can't loop all night; scripts/overnight.sh starts a fresh session instead):
#   3. npm test must pass with no fewer tests than the baseline.
#   4. Steps left in PROGRESS.md and no RUN COMPLETE: keep working.
set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:-$(pwd)}"

INPUT=$(cat 2>/dev/null || true)
ALREADY_SENT_BACK=false
if printf '%s' "$INPUT" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  ALREADY_SENT_BACK=true
fi

# Fingerprints ignore CR so Windows line endings (git autocrlf) don't trip them.
hash_file() {
  if command -v sha256sum >/dev/null 2>&1; then tr -d '\r' < "$1" | sha256sum | awk '{print $1}'
  else tr -d '\r' < "$1" | shasum -a 256 | awk '{print $1}'; fi
}

PINS=.claude/hooks/pins.sha256
if [ ! -f "$PINS" ]; then
  echo "Overnight guard: $PINS is missing. Restore it with: git checkout -- $PINS" 1>&2
  exit 2
fi
while read -r want file; do
  [ -z "${file:-}" ] && continue
  if [ ! -f "$file" ] || [ "$(hash_file "$file")" != "$want" ]; then
    echo "Overnight guard: $file is missing or changed. It is Tim's and pinned for this run. Restore it with: git checkout -- $file  (put any suggestion for it in PROGRESS.md under 'Notes from the run')." 1>&2
    exit 2
  fi
done < <(tr -d '\r' < "$PINS")

SKIPS=$(grep -rnE '\.(skip|only|todo)\(|\{[^}]*\b(skip|only|todo)[[:space:]]*:[[:space:]]*(true|"|'"'"')' \
  packages/*/test scripts/e2e $(find scripts apps -name '*.test.*' -not -path '*/node_modules/*' 2>/dev/null) 2>/dev/null \
  | grep -v node_modules | grep -v '/dist/' || true)
if [ -n "$SKIPS" ]; then
  echo "Overnight guard: skipped, .only or todo tests found. Never skip a test to get green; fix the code or block the step in PROGRESS.md:" 1>&2
  echo "$SKIPS" | head -20 1>&2
  exit 2
fi

soft_block() {
  if [ "$ALREADY_SENT_BACK" = true ]; then
    echo "Stopping is allowed this time (already sent back once). $1"
    exit 0
  fi
  echo "$1" 1>&2
  exit 2
}

BASELINE=$(tr -d '\r' < .claude/hooks/test-baseline 2>/dev/null | head -1)
BASELINE=${BASELINE:-0}
OUT=$(npm test 2>&1)
STATUS=$?
COUNT=$(printf '%s\n' "$OUT" | grep -E '^# tests [0-9]+' | awk '{s+=$3} END {print s+0}')
if [ $STATUS -ne 0 ]; then
  soft_block "npm test is failing. Fix it before you finish. If you can't without weakening a test, stash the change, mark the step blocked in PROGRESS.md with the error, and move on. Last output:
$(printf '%s\n' "$OUT" | tail -40)"
fi
if [ "$COUNT" -lt "$BASELINE" ]; then
  soft_block "npm test ran $COUNT tests, fewer than the baseline of $BASELINE. Tests must not be deleted or disabled. Restore them."
fi

if ! tr -d '\r' < PROGRESS.md 2>/dev/null | grep -qx "RUN COMPLETE"; then
  if grep -Eq '^\| *[0-9F]+ [^|]*\| *(not started|in progress)' PROGRESS.md 2>/dev/null; then
    soft_block "PROGRESS.md still has steps that are not started or in progress, and no RUN COMPLETE. Keep going with the next step (fresh subagent per step). If every remaining step is truly stuck, mark each one blocked with the reason, do the Final check, and end Run status with a line that says only RUN COMPLETE."
  fi
fi
exit 0
