#!/bin/bash
PY=<scratch>/audit/cache/venv/py3.8/bin/python
D=<scratch>/compare/W38
T=<tmp>/audit/b11/t14771
cd $D
for pair in base=$D/base gold=$T/gold W38cand=$T/W38 P26cand=$T/P26; do
  label=${pair%%=*}; tree=${pair#*=}
  echo "===== $label"
  PYTHONPATH=$tree $PY -X utf8 -X dev -X importtime=0 -W ignore::DeprecationWarning probe.py runserver 2>/dev/null
  PYTHONPATH=$tree $PY probe.py runserver 2>/dev/null | head -1 | sed 's/^/no -X: /'
done
