#!/bin/bash
A=<scratch>/audit
B=<tmp>/audit/b16/P05
for t in base gold candidate; do
  echo "== $t"
  PYTHONPATH=$B/$t $A/cache/venv/py3.10/bin/python -W ignore $A/reverify/P05/extra_probe.py 2>&1 | cut -c1-170 | grep -E "PROBE (python|json) ->|related|Error"
done
echo "== candidate diff"
git -C $B/candidate diff HEAD -- django | head -70
echo "== gold diff"
git -C $B/gold diff HEAD -- django | head -50
