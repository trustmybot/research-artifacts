#!/bin/bash
# usage: cmp-summary.sh <sheet> <kinds...>  compares FAIL/ERROR/Ran/OK lines of reverify/<sheet>/tests-<k>.log with evidence/<sheet>/tests-<k>.log
R=<scratch>/audit/reverify
E=$R/../evidence
s=$1; shift
for k in "$@"; do
  new=$(grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED|missing" $R/$s/tests-$k.log | sed 's/ in [0-9.]*s//')
  echo "## $s $k"
  echo "$new"
  if [ -f $E/$s/tests-$k.log ]; then
    old=$(grep -E "^(FAIL|ERROR):|^Ran|^OK|^FAILED" $E/$s/tests-$k.log | sed 's/ in [0-9.]*s//')
    [ "$old" = "$new" ] && echo "=> SAME as record" || { echo "=> DIFF from record:"; echo "$old"; }
  else
    echo "=> no recorded log"
  fi
done
