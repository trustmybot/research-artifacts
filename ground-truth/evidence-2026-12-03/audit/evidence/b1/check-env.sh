#!/bin/bash
# Compares the self-downloaded tarballs with the shared cache and checks the local venv.
A=<scratch>/audit
W="$TMPDIR/audit/b1"
for f in "$W"/django-*.tar.gz; do
  b=$(basename "$f")
  if [ -f "$A/cache/django/$b" ]; then
    if cmp -s "$f" "$A/cache/django/$b"; then echo "same $b"; else echo "DIFF $b"; fi
  else
    echo "no cache copy $b"
  fi
done
"$W/venv38/bin/pip" list 2>/dev/null | grep -iE "psycopg|asgiref|pytz|sqlparse"
