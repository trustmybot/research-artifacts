#!/usr/bin/env bash
set -uo pipefail
A="$(cd "$(dirname "$0")" && pwd)"
C="$A/cache"
mkdir -p "$C/django" "$C/venv"
grep -o '"base_commit": "[0-9a-f]*"' "$1" | cut -d'"' -f4 | sort -u > "$C/commits.txt"
fail=0
while read -r sha; do
  f="$C/django/django-$sha.tar.gz"
  if [ ! -s "$f" ]; then
    curl -sSL --fail -o "$f.part" "https://codeload.github.com/django/django/tar.gz/$sha" && mv "$f.part" "$f" || { echo "FAIL $sha"; fail=$((fail + 1)); }
  fi
done < "$C/commits.txt"
echo "tarballs: $(ls "$C/django" | grep -c 'tar.gz$') of $(wc -l < "$C/commits.txt"), failed $fail"
for v in 3.8 3.10 3.11 3.12; do
  d="$C/venv/py$v"
  [ -x "$d/bin/python" ] || "$HOME/.local/bin/python$v" -m venv "$d"
  "$d/bin/pip" install --quiet --disable-pip-version-check asgiref pytz sqlparse jinja2 pyyaml pillow docutils tblib bcrypt argon2-cffi tzdata numpy 2>&1 | tail -2
  [ "$v" = 3.8 ] && "$d/bin/pip" install --quiet --disable-pip-version-check backports.zoneinfo 2>&1 | tail -2
  echo "py$v: $("$d/bin/python" -V) $("$d/bin/pip" list 2>/dev/null | grep -c .) packages"
done
