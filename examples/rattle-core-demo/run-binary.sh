#!/usr/bin/env bash
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)

# The checked-in binary is an x86-64 Linux executable. Docker runs it on Linux hosts
# directly and on Apple Silicon through Docker Desktop's emulation.
docker run --rm --platform linux/amd64 \
  -v "$here/artifacts:/demo:ro" \
  ubuntu:24.04 \
  sh -c '/demo/sum; code=$?; printf "Rattle program exit status: %s\n" "$code"'