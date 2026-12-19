#!/usr/bin/env bash
# Run `antt check` using the ANTT_* environment variables set by action.yml.
#
# Inputs are never evaluated as shell code. They are validated and passed to
# antt as quoted array elements, so whitespace, globs, and shell metacharacters
# in a path or limit cannot change the command that runs.
set -euo pipefail

fail() {
  printf '::error::%s\n' "$*" >&2
  exit 1
}

note() {
  printf '%s\n' "$*"
}

# Sets REPLY to "true" or "false"; rejects anything else.
parse_bool() {
  local name=$1 value=$2
  case "$value" in
    true) REPLY=true ;;
    false) REPLY=false ;;
    *) fail "$name must be 'true' or 'false' (got '$value')." ;;
  esac
}

validate_inputs() {
  parse_bool allow-holes "${ANTT_ALLOW_HOLES:-false}"
  ALLOW_HOLES=$REPLY
  parse_bool no-cache "${ANTT_NO_CACHE:-false}"
  NO_CACHE=$REPLY
  parse_bool cache "${ANTT_CACHE:-true}"
  CACHE=$REPLY

  PROJECT=${ANTT_PROJECT:-.}
  ANTT_BIN_INPUT=${ANTT_PATH:-antt}
  WORK_DIR=${ANTT_WORKING_DIRECTORY:-.}
  STEP_LIMIT=${ANTT_STEP_LIMIT:-}
  MEMORY_LIMIT=${ANTT_MEMORY_LIMIT:-}
  JOBS=${ANTT_JOBS:-}
  CACHE_KEY_PREFIX=${ANTT_CACHE_KEY_PREFIX:-antt}

  if [[ -z "$PROJECT" ]]; then
    fail "project must not be empty."
  fi
  if [[ "$PROJECT" == -* ]]; then
    fail "project must be a path, not a command-line option: '$PROJECT'."
  fi
  if [[ -z "$WORK_DIR" ]]; then
    fail "working-directory must not be empty."
  fi
  if [[ -z "$CACHE_KEY_PREFIX" ]]; then
    fail "cache-key-prefix must not be empty."
  fi
  if [[ -n "$STEP_LIMIT" && ! "$STEP_LIMIT" =~ ^[1-9][0-9]*$ ]]; then
    fail "step-limit must be a positive integer (got '$STEP_LIMIT')."
  fi
  if [[ -n "$JOBS" && ! "$JOBS" =~ ^[1-9][0-9]*$ ]]; then
    fail "jobs must be a positive integer (got '$JOBS')."
  fi
  if [[ -n "$MEMORY_LIMIT" ]]; then
    if [[ "$MEMORY_LIMIT" == -* || ! "$MEMORY_LIMIT" =~ ^[A-Za-z0-9.]+$ ]]; then
      fail "memory-limit must be a size such as 512MiB or 8GiB (got '$MEMORY_LIMIT')."
    fi
  fi
}

main() {
  validate_inputs

  if [[ "${1:-}" == "--validate-only" ]]; then
    exit 0
  fi
  if [[ $# -gt 0 ]]; then
    fail "unknown argument: '$1' (expected no arguments or --validate-only)."
  fi

  local start_dir=$PWD
  if [[ ! -d "$WORK_DIR" ]]; then
    fail "working-directory is not a directory: '$WORK_DIR'."
  fi
  cd -- "$WORK_DIR" || fail "cannot enter working-directory: '$WORK_DIR'."

  if [[ ! -e "$PROJECT" ]]; then
    fail "project does not exist: '$PROJECT' (resolved from $PWD)."
  fi

  # Resolve a relative antt-path from the directory the action started in,
  # not from working-directory, so the two inputs do not interfere.
  local antt_bin
  if [[ "$ANTT_BIN_INPUT" == */* ]]; then
    local antt_path=$ANTT_BIN_INPUT
    if [[ "$antt_path" != /* ]]; then
      antt_path="$start_dir/$antt_path"
    fi
    if [[ ! -f "$antt_path" || ! -x "$antt_path" ]]; then
      fail "antt-path is not an executable file: '$ANTT_BIN_INPUT'."
    fi
    antt_bin=$antt_path
  else
    antt_bin=$(command -v -- "$ANTT_BIN_INPUT") || fail "antt executable not found on PATH: '$ANTT_BIN_INPUT'. Install AnTT or set the antt-path input."
  fi

  # Match the path cached by action.yml. AnTT creates this directory itself,
  # but creating it here makes cache behavior explicit and testable.
  if [[ "$CACHE" == true ]]; then
    if [[ -z "${HOME:-}" ]]; then
      fail "HOME is not set; cannot locate the AnTT cache directory."
    fi
    local cache_dir="$HOME/.cache/antt"
    mkdir -p -- "$cache_dir" || fail "could not create AnTT cache directory: '$cache_dir'."
  fi

  local args=(check)
  if [[ "$ALLOW_HOLES" == true ]]; then
    args+=(--allow-holes)
  fi
  if [[ "$NO_CACHE" == true ]]; then
    args+=(--no-cache)
  fi
  if [[ -n "$STEP_LIMIT" ]]; then
    args+=(--step-limit "$STEP_LIMIT")
  fi
  if [[ -n "$MEMORY_LIMIT" ]]; then
    args+=(--memory-limit "$MEMORY_LIMIT")
  fi
  if [[ -n "$JOBS" ]]; then
    args+=(-j "$JOBS")
  fi
  args+=("$PROJECT")

  printf 'Running:'
  printf ' %q' "$antt_bin" "${args[@]}"
  printf '\n'

  local status=0
  "$antt_bin" "${args[@]}" || status=$?
  if [[ $status -ne 0 ]]; then
    printf '::error::antt check failed with exit code %s.\n' "$status" >&2
    exit "$status"
  fi

  note "antt check passed."
}

main "$@"