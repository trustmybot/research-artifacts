#!/bin/bash
# usage: run.sh <sheet> <py> <script> <base_tree> <gold_tree> <cand_tree>
C=<scratch>/compare
V=<scratch>/audit/cache/venv
s=$1; py=$2; scr=$3; shift 3
names=(base gold cand)
i=0
for t in "$@"; do
  echo "===== $s ${names[$i]}"
  cd "$C/$s" && TMPDIR=<tmp> PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$t:$t/tests" "$V/$py/bin/python" "$C/$s/$scr" 2>&1 | tail -40
  i=$((i+1))
done
