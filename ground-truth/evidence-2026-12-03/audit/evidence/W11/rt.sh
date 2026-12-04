# usage: rt.sh <sheet> <pyver> <labels...>
A=<scratch>/audit
s=$1; py=$2; shift 2
PY=$A/cache/venv/$py/bin/python
for t in gold candidate base; do
  echo "===== $s $t"
  cd $TMPDIR/audit/b16/$s/$t/tests && PYTHONPATH=$TMPDIR/audit/b16/$s/$t $PY runtests.py --parallel 1 -v 2 "$@" 2>&1 | grep -E "(ok|FAIL|ERROR|Error|error|skipped|^Ran|^OK|FAILED)" | grep -vE "^(Creating|Cloning|Destroying)" | tail -60
done
