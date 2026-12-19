#!/usr/bin/env bash
# Self-contained tests for the AnTT check action. No AnTT installation needed:
# a fake `antt` records its arguments and exits with a controllable status.
set -euo pipefail

ACTION_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
CHECK_SH="$ACTION_DIR/check.sh"
ACTION_YML="$ACTION_DIR/action.yml"

TMP_ROOT=$(mktemp -d)
trap 'rm -rf "$TMP_ROOT"' EXIT

pass=0

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

assert_eq() {
  local expected=$1 actual=$2 message=$3
  if [[ "$expected" != "$actual" ]]; then
    printf 'FAIL: %s\n  expected: %q\n  actual:   %q\n' \
      "$message" "$expected" "$actual" >&2
    exit 1
  fi
  pass=$((pass + 1))
  printf 'PASS: %s\n' "$message"
}

assert_contains() {
  local haystack=$1 needle=$2 message=$3
  if [[ "$haystack" != *"$needle"* ]]; then
    printf 'FAIL: %s\n  missing: %q\n  output:  %s\n' \
      "$message" "$needle" "$haystack" >&2
    exit 1
  fi
  pass=$((pass + 1))
  printf 'PASS: %s\n' "$message"
}

mkdir -p "$TMP_ROOT/bin"
cat > "$TMP_ROOT/bin/antt" <<'FAKE_ANTT'
#!/usr/bin/env bash
set -euo pipefail
: "${FAKE_ANTT_LOG:?FAKE_ANTT_LOG is required}"
{
  printf 'cwd=%s\n' "$PWD"
  if [[ -d "${HOME:-}/.cache/antt" ]]; then
    printf 'cache-dir=present\n'
  else
    printf 'cache-dir=absent\n'
  fi
  printf 'arg=%s\n' "$@"
} > "$FAKE_ANTT_LOG"
printf 'fake antt stdout\n'
printf 'fake antt stderr\n' >&2
exit "${FAKE_ANTT_EXIT:-0}"
FAKE_ANTT
chmod +x "$TMP_ROOT/bin/antt"

# Run check.sh with a clean environment. Extra arguments must be VAR=value pairs.
run_check() {
  local home=$1 log=$2
  shift 2
  env -i \
    PATH="$PATH" \
    HOME="$home" \
    FAKE_ANTT_LOG="$log" \
    FAKE_ANTT_EXIT="${FAKE_ANTT_EXIT:-0}" \
    "$@" \
    bash "$CHECK_SH"
}

# --- Argument passing -------------------------------------------------------

mkdir -p "$TMP_ROOT/home-default" "$TMP_ROOT/project-default"
status=0
output=$(run_check "$TMP_ROOT/home-default" "$TMP_ROOT/log-default" \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_PROJECT=. \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-default" \
  ANTT_CACHE=true 2>&1) || status=$?
assert_eq 0 "$status" "default invocation succeeds"
assert_contains "$output" "fake antt stdout" "antt stdout is forwarded"
assert_contains "$output" "fake antt stderr" "antt stderr is forwarded"
assert_eq "$(cd "$TMP_ROOT/project-default" && pwd)" \
  "$(sed -n 's/^cwd=//p' "$TMP_ROOT/log-default")" \
  "working-directory is honored"
assert_eq "present" \
  "$(sed -n 's/^cache-dir=//p' "$TMP_ROOT/log-default")" \
  "cache=true prepares ~/.cache/antt"
assert_eq $'arg=check\narg=.' \
  "$(grep '^arg=' "$TMP_ROOT/log-default")" \
  "default arguments are 'check .'"

# A relative antt-path is resolved from the starting directory, not
# working-directory.
mkdir -p "$TMP_ROOT/home-relative" "$TMP_ROOT/project-relative"
status=0
output=$(cd "$TMP_ROOT" && run_check "$TMP_ROOT/home-relative" \
  "$TMP_ROOT/log-relative" \
  ANTT_PATH=bin/antt \
  ANTT_PROJECT=. \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-relative" \
  ANTT_CACHE=false 2>&1) || status=$?
assert_eq 0 "$status" "relative antt-path works with working-directory"
assert_eq $'arg=check\narg=.' \
  "$(grep '^arg=' "$TMP_ROOT/log-relative")" \
  "relative antt-path is resolved from the starting directory"

# The cache and no-cache inputs are independent.
mkdir -p "$TMP_ROOT/home-cache-off" "$TMP_ROOT/project-cache-off"
status=0
output=$(run_check "$TMP_ROOT/home-cache-off" "$TMP_ROOT/log-cache-off" \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_PROJECT=. \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-cache-off" \
  ANTT_CACHE=false \
  ANTT_NO_CACHE=false 2>&1) || status=$?
assert_eq 0 "$status" "cache=false without no-cache succeeds"
assert_eq $'arg=check\narg=.' \
  "$(grep '^arg=' "$TMP_ROOT/log-cache-off")" \
  "cache=false does not add --no-cache"

mkdir -p "$TMP_ROOT/home-no-cache" "$TMP_ROOT/project-no-cache"
status=0
output=$(run_check "$TMP_ROOT/home-no-cache" "$TMP_ROOT/log-no-cache" \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_PROJECT=. \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-no-cache" \
  ANTT_CACHE=false \
  ANTT_NO_CACHE=true 2>&1) || status=$?
assert_eq 0 "$status" "no-cache=true succeeds"
assert_eq $'arg=check\narg=--no-cache\narg=.' \
  "$(grep '^arg=' "$TMP_ROOT/log-no-cache")" \
  "no-cache=true passes --no-cache"

mkdir -p "$TMP_ROOT/home-all" "$TMP_ROOT/project-all/proofs dir"
status=0
output=$(run_check "$TMP_ROOT/home-all" "$TMP_ROOT/log-all" \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_PROJECT="proofs dir" \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-all" \
  ANTT_ALLOW_HOLES=true \
  ANTT_NO_CACHE=true \
  ANTT_STEP_LIMIT=50000000 \
  ANTT_MEMORY_LIMIT=8GiB \
  ANTT_JOBS=4 \
  ANTT_CACHE=false 2>&1) || status=$?
assert_eq 0 "$status" "fully configured invocation succeeds"
assert_eq "absent" \
  "$(sed -n 's/^cache-dir=//p' "$TMP_ROOT/log-all")" \
  "cache=false does not prepare ~/.cache/antt"
assert_eq $'arg=check\narg=--allow-holes\narg=--no-cache\narg=--step-limit\narg=50000000\narg=--memory-limit\narg=8GiB\narg=-j\narg=4\narg=proofs dir' \
  "$(grep '^arg=' "$TMP_ROOT/log-all")" \
  "all options are passed as separate, quoted arguments"

# --- Cache input handling ---------------------------------------------------

status=0
output=$(run_check "$TMP_ROOT/home-bad-cache" "$TMP_ROOT/log-bad-cache" \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_CACHE=yes 2>&1) || status=$?
assert_eq 1 "$status" "invalid cache value fails"
assert_contains "$output" "cache must be 'true' or 'false'" \
  "invalid cache value has a clear error"

status=0
output=$(env -i PATH="$PATH" HOME="$TMP_ROOT/home-validate" \
  ANTT_CACHE=false bash "$CHECK_SH" --validate-only 2>&1) || status=$?
assert_eq 0 "$status" "--validate-only accepts valid inputs without antt"

status=0
output=$(env -i PATH="$PATH" HOME="$TMP_ROOT/home-validate" \
  ANTT_CACHE=TRUE bash "$CHECK_SH" --validate-only 2>&1) || status=$?
assert_eq 1 "$status" "--validate-only rejects invalid cache values"

# action.yml must restore ~/.cache/antt only when cache is true.
if grep -Fq 'uses: actions/cache@v4' "$ACTION_YML" \
  && grep -Fq 'path: ~/.cache/antt' "$ACTION_YML" \
  && grep -Fq "if: \${{ inputs.cache == 'true' }}" "$ACTION_YML"; then
  pass=$((pass + 1))
  printf 'PASS: action.yml gates actions/cache on the cache input\n'
else
  fail "action.yml is missing the expected actions/cache step"
fi

# --- Validation ------------------------------------------------------------

check_validation_failure() {
  local message=$1 expected=$2
  shift 2
  local status=0 output
  output=$(env -i PATH="$PATH" HOME="$TMP_ROOT/home-validation" \
    "$@" bash "$CHECK_SH" --validate-only 2>&1) || status=$?
  assert_eq 1 "$status" "$message"
  assert_contains "$output" "$expected" "$message (clear error)"
}

check_validation_failure "allow-holes rejects non-boolean" \
  "allow-holes must be 'true' or 'false'" ANTT_ALLOW_HOLES=yes
check_validation_failure "step-limit rejects zero" \
  "step-limit must be a positive integer" ANTT_STEP_LIMIT=0
check_validation_failure "jobs rejects negative values" \
  "jobs must be a positive integer" ANTT_JOBS=-1
check_validation_failure "memory-limit rejects option-like values" \
  "memory-limit must be a size" ANTT_MEMORY_LIMIT=--help
check_validation_failure "project rejects option-like values" \
  "project must be a path" ANTT_PROJECT=--allow-holes

# --- Failure propagation ---------------------------------------------------

mkdir -p "$TMP_ROOT/home-fail" "$TMP_ROOT/project-fail"
status=0
output=$(env -i PATH="$PATH" \
  HOME="$TMP_ROOT/home-fail" \
  FAKE_ANTT_LOG="$TMP_ROOT/log-fail" \
  FAKE_ANTT_EXIT=3 \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_PROJECT=. \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-fail" \
  bash "$CHECK_SH" 2>&1) || status=$?
assert_eq 3 "$status" "antt exit code is propagated"
assert_contains "$output" "fake antt stdout" "failing antt stdout is forwarded"
assert_contains "$output" "fake antt stderr" "failing antt stderr is forwarded"
assert_contains "$output" "antt check failed with exit code 3" \
  "failing antt run has a clear error"

status=0
output=$(env -i PATH="$PATH" HOME="$TMP_ROOT/home-missing" \
  ANTT_PATH="$TMP_ROOT/nope/antt" \
  ANTT_PROJECT=. \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-fail" \
  bash "$CHECK_SH" 2>&1) || status=$?
assert_eq 1 "$status" "missing antt executable fails"
assert_contains "$output" "antt-path is not an executable file" \
  "missing antt executable has a clear error"

status=0
output=$(env -i PATH="$PATH" HOME="$TMP_ROOT/home-missing" \
  ANTT_PATH="$TMP_ROOT/bin/antt" \
  ANTT_PROJECT=does-not-exist \
  ANTT_WORKING_DIRECTORY="$TMP_ROOT/project-fail" \
  bash "$CHECK_SH" 2>&1) || status=$?
assert_eq 1 "$status" "missing project fails"
assert_contains "$output" "project does not exist" \
  "missing project has a clear error"

printf '\nAll tests passed (%s assertions).\n' "$pass"