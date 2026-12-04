# One command: bash rerun.sh  (extracts packets and builds trees under $TMPDIR/audit/b16, then runs tests and probes)
E=$(cd $(dirname $0) && pwd)
mkdir -p $TMPDIR/audit/b16 && /bin/cp -f $E/extract.py $TMPDIR/audit/b16/extract.py
bash $E/ex.sh > /dev/null
bash $E/build.sh > /dev/null
bash $E/rt.sh W43 py3.10 serializers.test_m2m_select_related_manager
bash $E/run_probe.sh W43 py3.10 probe_16938_w43.py
