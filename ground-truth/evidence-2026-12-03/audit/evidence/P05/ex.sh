cd <private-packets>/findings/gold/
P=$TMPDIR/audit/b16/pk
python3 $TMPDIR/audit/b16/extract.py django__django-16938.20251014_Lingxi_kimi_k2.json $P/W43
python3 $TMPDIR/audit/b16/extract.py django__django-16950.20250715_qodo_command.json $P/W11
python3 $TMPDIR/audit/b16/extract.py django__django-7530.20250928_trae_doubao_seed_code.json $P/W24
ls -la $P/*
