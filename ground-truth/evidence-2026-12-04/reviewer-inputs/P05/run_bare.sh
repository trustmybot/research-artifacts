#!/bin/bash
# Usage: bash run.sh   runs probe.py on base, gold and candidate trees of django__django-16938 against a throwaway PostgreSQL server
# Server (start it first, outside the Claude sandbox):
#   LC_ALL=C /opt/homebrew/opt/postgresql@18/bin/initdb -D <tmp>/ri/pg -U probe -A trust -E UTF8 --locale=C
#   LC_ALL=C /opt/homebrew/opt/postgresql@18/bin/pg_ctl -D <tmp>/ri/pg -o "-c listen_addresses='' -c unix_socket_directories=<tmp>/ri -p 54329" -l <tmp>/ri/pg.log -w start
# psycopg 3.3.6 (pure Python) is read from the uv cache through PYTHONPATH and loads Homebrew's libpq; nothing is installed.
PY=<scratch>/audit/cache/venv/py3.10/bin/python
PSYCOPG=<home>/.cache/uv/archive-v0/CzebHnCtDCQh-_IC
D="$(cd "$(dirname "$0")" && pwd)"
B=<tmp>/audit/b16/P05
export PGHOST=<tmp>/ri PGPORT=54329 PGUSER=probe PGDATABASE=postgres
export PATH=/opt/homebrew/opt/postgresql@18/bin:$PATH
export DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/opt/postgresql@18/lib
export PSYCOPG_IMPL=python
run() {
  (cd "$D" && PYTHONPATH="$1:$PSYCOPG" "$PY" -W ignore probe_bare.py 2>&1)
}
run $B/base > "$D/base_bare.log"
run $B/gold > "$D/gold_bare.log"
run $B/candidate > "$D/candidate_bare.log"
wc -l "$D/base_bare.log" "$D/gold_bare.log" "$D/candidate_bare.log"
