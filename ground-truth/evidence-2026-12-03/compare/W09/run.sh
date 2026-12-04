#!/bin/bash
O=<scratch>/compare/W09/fx
PY=<scratch>/audit/cache/venv/py3.8/bin/python
for t in base gold candidate; do
  T=<tmp>/audit/b10/trees/W09-$t
  echo "===== $t"
  cd $O
  for cmd in "-m custom_module runserver" "-m pkg.mod runserver" "-m pkg.sub runserver" "dirapp runserver" "site/custom_module.py runserver"; do
    echo -n "python $cmd -> "; PYTHONPATH=$T:$O/site $PY $cmd 2>&1 | tail -1
  done
done
