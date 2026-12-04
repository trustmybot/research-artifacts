#!/bin/bash
# Usage: runprobe.sh <workdir> <python> <probe.py> <log> <tree>...
W="$1"; PY="$2"; P="$3"; LOG="$4"; shift 4
: > "$LOG"
for T in "$@"; do
  echo "=== tree $T" >> "$LOG"
  (cd "$W" && PYTHONPATH="$W/trees/$T" "$PY" -W ignore "$P" >> "$LOG" 2>&1)
done
cat "$LOG"
