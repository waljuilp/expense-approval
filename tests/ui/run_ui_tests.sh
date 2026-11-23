#!/usr/bin/env bash

set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUN_ID="${UI_TEST_RUN_ID:-$(date -u +%Y%m%dT%H%M%SZ)}"
REPORT_ROOT="$ROOT_DIR/.github/test-reports/$RUN_ID"
EXIT_CODE=0

run_suite() {
  local name="$1"
  local engine="$2"
  local channel="$3"
  local output_dir="$REPORT_ROOT/$name"

  mkdir -p "$output_dir"
  echo "Running UI tests in $name..."
  python3 -m robot \
    --variable "BROWSER_ENGINE:$engine" \
    --variable "BROWSER_CHANNEL:$channel" \
    --outputdir "$output_dir" \
    "$ROOT_DIR/tests/ui/expense_approval.robot"

  local result=$?
  if [[ $result -ne 0 ]]; then
    EXIT_CODE=$result
  fi
}

run_suite firefox firefox ""
run_suite chrome chromium chrome
run_suite edge chromium msedge

echo "UI test reports: $REPORT_ROOT"
exit "$EXIT_CODE"
