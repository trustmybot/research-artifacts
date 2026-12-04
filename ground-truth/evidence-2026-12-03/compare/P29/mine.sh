#!/bin/bash
D=<scratch>/compare/P29
T=<tmp>/audit/b1/trees
for t in base gold P29; do
  PYTHONPATH=$T/11206-$t <tmp>/audit/b1/venv38/bin/python -W ignore $D/mine.py > $D/mine-$t.log 2>&1
done
paste -d'|' $D/mine-base.log $D/mine-gold.log $D/mine-P29.log | awk -F'|' '{split($1,a," -> "); split($2,b," -> "); split($3,c," -> "); flag=(b[2]==c[2])?"same":"DIFF"; print flag, a[1], "| B", a[2], "| G", b[2], "| C", c[2]}'
diff -u $T/11206-base/django/utils/numberformat.py $T/11206-P29/django/utils/numberformat.py
