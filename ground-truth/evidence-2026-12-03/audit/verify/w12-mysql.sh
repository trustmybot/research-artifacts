#!/usr/bin/env bash
set -uo pipefail
A=<scratch>/audit
M=/opt/homebrew/opt/mysql
D="$TMPDIR/w12my"
S="$D/s.sock"
V="$A/cache/venv/py3.8"
T="<tmp>/audit/b11/t14376"

"$V/bin/python" -c "import MySQLdb" 2>/dev/null || PKG_CONFIG_PATH="$M/lib/pkgconfig" "$V/bin/pip" install --quiet --disable-pip-version-check mysqlclient 2>&1 | tail -3

rm -rf "$D"
mkdir -p "$D"
"$M/bin/mysqld" --no-defaults --initialize-insecure --datadir="$D/data" > "$D/init.log" 2>&1
"$M/bin/mysqld" --no-defaults --datadir="$D/data" --socket="$S" --skip-networking --mysqlx=OFF --pid-file="$D/pid" > "$D/server.log" 2>&1 &
for i in $(seq 1 60); do
  "$M/bin/mysqladmin" --no-defaults -u root --socket="$S" ping > /dev/null 2>&1 && break
  perl -e 'select(undef, undef, undef, 0.5)'
done
"$M/bin/mysql" --no-defaults -u root --socket="$S" -e "CREATE DATABASE w12db; CREATE USER 'w12'@'localhost' IDENTIFIED BY 'secret-w12'; GRANT ALL ON w12db.* TO 'w12'@'localhost'; SELECT VERSION();"

printf '[client]\nuser = w12\npassword = secret-w12\ndatabase = w12db\nsocket = %s\n' "$S" > "$D/my.cnf"
echo "option file: user, password, database and socket set; Django settings: NAME='' USER='' PASSWORD='' OPTIONS={'read_default_file': my.cnf}"

for t in base gold P20 W12; do
  echo "===== $t"
  PYTHONPATH="$T/$t" "$V/bin/python" -W ignore "$A/verify/w12-probe.py" "$D/my.cnf" 2>&1 | tail -6
done

"$M/bin/mysqladmin" --no-defaults -u root --socket="$S" shutdown
