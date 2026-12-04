#!/bin/bash
# Re-run batch-2 evidence against the existing trees in <tmp>/audit/b2/rerun (no rebuild).
# Usage: b2_run.sh <instance> <sheet> <swe-abs labels> <related labels> <probe or -> <trees...>
AUDIT=<scratch>/audit
WORK=<tmp>/audit/b2/rerun
PY=$AUDIT/cache/venv/py3.8/bin/python
INST=$1; SHEET=$2; ABS=$3; REL=$4; PROBE=$5; shift 5
for t in "$@"; do
  echo; echo "################ SWE-ABS $ABS on $t"
  (cd "$WORK/$INST-$t/tests" && PYTHONPATH="$WORK/$INST-$t" "$PY" -W ignore runtests.py --parallel 1 -v 2 $ABS 2>&1) | grep -E '\.\.\. |^Ran|^OK|^FAILED|Error:|^AssertionError|^django.core'
done
if [ "$REL" != "-" ]; then
  for t in "$@"; do
    [ "$t" = base ] && continue
    echo; echo "################ related $REL on $t"
    (cd "$WORK/$INST-$t/tests" && PYTHONPATH="$WORK/$INST-$t" "$PY" -W ignore runtests.py --parallel 1 -v 2 $REL 2>&1) | grep -E '^Ran|^OK|^FAILED|^(FAIL|ERROR):'
  done
fi
if [ "$PROBE" != "-" ]; then
  for t in "$@"; do
    echo; echo "################ probe $(basename "$PROBE") on $t"
    (cd "$WORK/$INST-$t/tests" && PYTHONPATH="$WORK/$INST-$t:$WORK/$INST-$t/tests" "$PY" "$PROBE" 2>&1)
  done
fi
