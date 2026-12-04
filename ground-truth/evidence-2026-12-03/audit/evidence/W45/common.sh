#!/bin/bash
# Shared helpers for batch-6 evidence scripts. Source it; then call extract_packet / build_tree / run_django_tests / run_probe.
# Trees live under $WORK (default $TMPDIR/audit/b6); Django tarballs come from the audit cache.
set -e
AUDIT=${AUDIT:-<scratch>/audit}
WORK=${WORK:-$TMPDIR/audit/b6}
PY=${PY:-$AUDIT/cache/venv/py3.8/bin/python}
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "$WORK"

extract_packet() {
  case "$1" in
    *.json) python3 -I "$HERE/extract.py" "$1" "$2" >/dev/null ;;
    *.md) python3 -I "$HERE/md_extract.py" "$1" "$2" >/dev/null ;;
  esac
}

build_tree() {
  local sha=$1 dest=$2; shift 2
  rm -rf "$dest"; mkdir -p "$dest"
  tar -xzf "$AUDIT/cache/django/django-$sha.tar.gz" -C "$dest" --strip-components=1
  for p in "$@"; do
    (cd "$dest" && patch -p1 --no-backup-if-mismatch -s < "$p")
  done
  echo "built $dest from $sha + $*"
}

run_django_tests() {
  local tree=$1; shift
  (cd "$tree/tests" && PYTHONPATH="$tree" "$PY" -W ignore runtests.py --parallel 1 -v 2 "$@" 2>&1) || true
}

run_probe() {
  local tree=$1 script=$2; shift 2
  (cd "$tree/tests" && PYTHONPATH="$tree:$tree/tests" "$PY" -W ignore "$script" "$@" 2>&1) || true
}
