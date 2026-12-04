#!/bin/bash
# One-command rebuild + rerun: venv, patch extraction, trees, then this sheet's run.sh.
# Uses tarballs from $AUDIT/cache/django and the packet files named in extract.py.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
AUDIT=$(cd "$HERE/../.." && pwd)
export B=${B:-$TMPDIR/audit/b3}
mkdir -p $B/dl $B/patches
cp -n $AUDIT/cache/django/django-*.tar.gz $B/dl/ 2>/dev/null || true
if [ ! -x $B/venv38/bin/python ]; then
  if [ -x $AUDIT/cache/venv/py3.8/bin/python ]; then ln -s $AUDIT/cache/venv/py3.8 $B/venv38; fi
fi
python3 -I "$HERE/extract.py" $B/patches
bash "$HERE/setup_trees.sh"
bash "$HERE/run.sh"
