# One command: bash rerun.sh  (extracts packets and builds trees under $TMPDIR/audit/b16, then runs tests and probes)
E=$(cd $(dirname $0) && pwd)
mkdir -p $TMPDIR/audit/b16 && /bin/cp -f $E/extract.py $TMPDIR/audit/b16/extract.py
bash $E/ex.sh > /dev/null
bash $E/build.sh > /dev/null
bash $E/rt.sh W11 py3.10 model_formsets.test_uuid
bash $E/run_probe.sh W11 py3.10 probe_16950.py
bash $E/run_probe.sh W11 py3.10 probe_16950_autopk.py
