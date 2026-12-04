#!/bin/bash
# Run probe.py through the public ModelForm / modelform_factory API on base, gold and candidate, under py3.8 and py3.10.
source "$(dirname "$0")/common.sh"
for py in py3.8 py3.10; do
  PY=$AUDIT/cache/venv/$py/bin/python
  for t in base gold cand; do
    echo "=================== $py $t"
    run_probe "$WORK/W52/$t" "$HERE/probe.py"
  done
done
