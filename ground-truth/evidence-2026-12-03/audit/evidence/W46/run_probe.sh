#!/bin/bash
# Usage: run_probe.sh <workdir> <probe.py> <tree> [<tree> ...]
# Runs the probe once per tree with PYTHONPATH=<workdir>/trees/<tree>.
W="$1"; P="$2"; shift 2
for T in "$@"; do
  echo "=== tree $T"
  (cd "$W" && PYTHONPATH="$W/trees/$T" "$W/venv38/bin/python" -W ignore "$P" 2>&1)
done
