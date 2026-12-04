# Shows that Django 1.11a at f8fab6f9 cannot start under the shared py3.8 venv.
A=<scratch>/audit
for t in gold candidate base; do
  echo "===== W24 $t"
  cd $TMPDIR/audit/b16/W24/$t/tests && PYTHONPATH=$TMPDIR/audit/b16/W24/$t $A/cache/venv/py3.8/bin/python runtests.py --parallel 1 migrations.test_commands_router_consistency migrations.test_commands 2>&1 | tail -4
done
