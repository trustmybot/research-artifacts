#!/bin/bash
# Real `python -m` invocations for django__django-14311 on gold and candidate trees.
# Each entry module prints get_child_arguments(); the script then re-runs those child args (as the
# autoreloader would) from the same cwd and reports whether the child starts.
# Layout: $D/site holds the entry modules (like an installed package dir), $D/proj is the cwd and holds
# projsettings.py, which the entry modules import (as a manage-style entry point imports settings).
W=${W:-$TMPDIR/audit/b10}
PY=<scratch>/audit/cache/venv/py3.8/bin/python
D="$TMPDIR/audit/b10/w09-real"
rm -rf "$D"; mkdir -p "$D/site/pkg" "$D/site/pkg/sub" "$D/proj" "$D/dirapp"
cat > "$D/proj/projsettings.py" <<'EOF'
VALUE = 'settings-imported'
EOF
ENTRY='
import os, sys, __main__
import projsettings
from django.utils import autoreload
if os.environ.get("CHILD") == "1":
    print("child started ok:", projsettings.VALUE)
    sys.exit(0)
print("spec:", (__main__.__spec__.name, __main__.__spec__.parent) if __main__.__spec__ else None)
args = autoreload.get_child_arguments()
print("child args:", [a if not str(a).startswith(os.environ["D"]) else "<D>" + str(a)[len(os.environ["D"]):] for a in map(str, args)])
import subprocess
r = subprocess.run(args, env=dict(os.environ, CHILD="1"), capture_output=True, text=True)
print("child exit:", r.returncode, (r.stdout + r.stderr).strip().splitlines()[-1:] )
'
printf '%s\n' "$ENTRY" > "$D/site/custom_module.py"
printf '%s\n' "$ENTRY" > "$D/site/pkg/mod.py"
printf '%s\n' "$ENTRY" > "$D/site/pkg/sub/__main__.py"
touch "$D/site/pkg/__init__.py" "$D/site/pkg/sub/__init__.py"
printf '%s\n' "$ENTRY" > "$D/dirapp/__main__.py"
export D
for T in W09-gold W09-candidate; do
  echo "=== tree $T"
  cd "$D/proj"
  for M in custom_module pkg.mod pkg.sub; do
    echo "## python -m $M runserver"
    PYTHONPATH="$W/trees/$T:$D/site" "$PY" -m "$M" runserver 2>&1
  done
  echo "## python <directory with __main__.py> runserver"
  PYTHONPATH="$W/trees/$T:$D/site:$D/proj" "$PY" "$D/dirapp" runserver 2>&1
done
