#!/usr/bin/env bash
# Idempotent, non-interactive setup for the Visual Lean extraction spike, from a clean machine.
#   1. installs elan (the Lean toolchain manager) if missing; the toolchain pinned in
#      ./lean-toolchain (leanprover/lean4:v4.36.0) is downloaded by elan on first use;
#   2. fetches Mathlib and its dependencies at the revisions pinned in ./lake-manifest.json
#      and downloads Mathlib's prebuilt .olean cache (never builds Mathlib from source);
#   3. builds the extractor and the benchmark files.
# Safe to re-run: every step is a no-op once done.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v elan >/dev/null 2>&1 && [ ! -x "$HOME/.elan/bin/elan" ]; then
  tmp="$(mktemp -d)"
  curl -sSfL https://elan.lean-lang.org/elan-init.sh -o "$tmp/elan-init.sh"
  sh "$tmp/elan-init.sh" -y --default-toolchain none
  rm -rf "$tmp"
fi
export PATH="$HOME/.elan/bin:$PATH"

# Clones the pinned dependencies (first run only) and downloads the Mathlib cache.
lake exe cache get
# Builds the extractor executable and checks that the benchmarks compile.
lake build extract Bench
