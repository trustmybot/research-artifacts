#!/bin/bash
# Installs psycopg2-binary into the private venv under $TMPDIR (needed for the postgresql backend's get_connection_params).
W="$TMPDIR/audit/b1"
"$W/venv38/bin/pip" install -q 'psycopg2-binary<2.10' 2>&1 | tail -2
"$W/venv38/bin/pip" list 2>/dev/null | grep -i psycopg
