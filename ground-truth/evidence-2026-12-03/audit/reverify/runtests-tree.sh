#!/bin/bash
# Usage: runtests-tree.sh <tree> <python> <log> <labels...>   runs tests/runtests.py in <tree>, full output to <log>
TREE="$1"; PY="$2"; LOG="$3"; shift 3
cd "$TREE/tests" || exit 2
echo "### tree=$TREE labels=$*" > "$LOG"
PYTHONPATH="$TREE" "$PY" -W ignore runtests.py --parallel 1 -v 2 "$@" >> "$LOG" 2>&1
echo "### exit=$?" >> "$LOG"
grep -vE "Applying|^  Creat|^Operations|^Synchroniz|^Running|^ +Creat" "$LOG"
