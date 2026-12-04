import os
from unittest import mock
from django.db.backends.postgresql.client import DatabaseClient

for k in ('PGSSLMODE', 'PGSSLCERT', 'PGSSLKEY', 'PGSSLROOTCERT'):
    os.environ.pop(k, None)

cases = [
    {'database': 'db', 'sslmode': 'verify-ca', 'sslrootcert': 'root.crt', 'sslcert': 'c.crt', 'sslkey': 'c.key'},
    {'database': 'db', 'sslmode': None, 'sslcert': ''},
    {'database': 'db', 'sslmode': '', 'sslrootcert': None, 'sslkey': ''},
]
for params in cases:
    seen = {}
    def fake_run(args, check, env):
        seen.update({k: v for k, v in env.items() if k.startswith('PGSSL')})
    with mock.patch('subprocess.run', fake_run):
        DatabaseClient.runshell_db(params)
    print(params, '->', dict(sorted(seen.items())))
