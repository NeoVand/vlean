#!/usr/bin/env bash
# Idempotent, non-interactive setup for the Visual Lean extraction spike.
# Installs elan (Lean toolchain manager), fetches the pinned Mathlib and its
# prebuilt cache, and builds the extractor. Never builds Mathlib from source.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v elan >/dev/null 2>&1 && [ ! -x "$HOME/.elan/bin/elan" ]; then
  curl -sSfL https://elan.lean-lang.org/elan-init.sh -o /tmp/elan-init.sh
  sh /tmp/elan-init.sh -y --default-toolchain none
fi
export PATH="$HOME/.elan/bin:$PATH"

# Toolchain from ./lean-toolchain (leanprover/lean4:v4.36.0) is installed on first use.
lake --version
# Clone Mathlib + deps at the revisions in lake-manifest.json.
lake update mathlib 2>/dev/null || true   # no-op once manifest pins exist; see README
lake exe cache get
lake build extract Bench
