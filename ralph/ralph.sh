#!/usr/bin/env bash
# Optional fresh-session runner. Never run alongside another builder on the same tasks.
set -euo pipefail
cd "$(dirname "$0")/.."
limit=${1:-1}
[[ "$limit" =~ ^[1-6]$ ]] || { echo 'Choose 1 through 6 tasks.' >&2; exit 64; }
for gate in comparison blueprint direction; do
  grep -Fxq "Approved: $gate" docs/approvals.md || { echo "Awaiting $gate approval"; exit 2; }
done
[[ -s DESIGN.md && -s docs/blueprint.md ]] || exit 2
umask 077
mkdir -p ralph/logs
for ((i=1; i<=limit; i++)); do
  output=$(mktemp ralph/logs/result.XXXXXXXX)
  before=$(shasum activity.md)
  codex exec --model gpt-6.3-astra -c 'model_reasoning_effort="medium"' --sandbox workspace-write --output-last-message "$output" - < PROMPT.md
  [[ "$before" != "$(shasum activity.md)" ]] || { echo "No progress log"; exit 3; }
  case "$(tail -n 1 "$output")" in
    FOURTH_SEAT_FINISHED) exit 0 ;;
    FOURTH_SEAT_VERIFIED) ;;
    *) echo 'Review activity before continuing.'; exit 3 ;;
  esac
done
echo 'Task limit reached. Completion remains unverified.'
exit 4
