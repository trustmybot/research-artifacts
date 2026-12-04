#!/bin/bash
# python -m relpkg.cli where cli.py uses a relative import; relpkg has a __main__.py that prints a different marker.
PY=<scratch>/audit/cache/venv/py3.8/bin/python
for T in 13837-base 13837-gold 13837-W53; do
  echo "=== tree $T"
  D=$(mktemp -d <tmp>/w53rel.XXXXXX)
  mkdir -p "$D/relpkg"
  : > "$D/relpkg/__init__.py"
  echo "X = 'helper'" > "$D/relpkg/helper.py"
  cat > "$D/relpkg/cli.py" <<'EOF'
import os, sys, json, subprocess
from . import helper
from django.utils import autoreload
if os.environ.get('CHILD'):
    print('CHILD ran relpkg.cli', helper.X)
    sys.exit(0)
args = autoreload.get_child_arguments()
print('ARGS', json.dumps([a.replace(sys.executable, '<py>') for a in args]))
r = subprocess.run(args, env=dict(os.environ, CHILD='1'), capture_output=True, text=True)
print('child rc', r.returncode, 'out', r.stdout.strip(), 'err', r.stderr.strip().splitlines()[-1:] )
EOF
  cat > "$D/relpkg/__main__.py" <<'EOF'
print('CHILD ran relpkg.__main__ (not cli)')
EOF
  (cd "$D" && PYTHONPATH="<tmp>/audit/b9/trees/$T:$D" "$PY" -W ignore -m relpkg.cli runserver 2>&1)
done
