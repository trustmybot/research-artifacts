#!/bin/bash
# usage: g1run.sh <python> <probe.py> <label=tree> ...
PY="$1"; P="$2"; shift 2
for LT in "$@"; do
  L="${LT%%=*}"; T="${LT#*=}"
  echo "=== $L"
  (cd "$(dirname "$P")" && TMPDIR=<tmp> PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$T" "$PY" -W ignore "$P" 2>&1)
done
