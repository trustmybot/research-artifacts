# usage: run_probe.sh <sheet> <pyver> <script>
A=<scratch>/audit
s=$1; py=$2; scr=$3
P=$(cd $(dirname $0) && pwd)
for t in gold candidate base; do
  echo "===== $s $t"
  cd $P && PYTHONPATH=$TMPDIR/audit/b16/$s/$t:$P $A/cache/venv/$py/bin/python $scr 2>&1
done
