"""Probe the PostgreSQL dbshell env on one django__django-11239 tree.
Run with PYTHONPATH=<tree>. Part A captures the PG* env psql gets through the public
path (DATABASES OPTIONS -> connection.client.runshell()). Part B runs the real psql
binary through DatabaseClient.runshell_db and prints its stderr."""
import os
import shutil
import subprocess
from unittest import mock

from django.conf import settings

settings.configure(DATABASES={'default': {
    'ENGINE': 'django.db.backends.postgresql', 'NAME': 'd', 'USER': 'u',
    'HOST': '/nonexistent-socket-dir', 'PORT': '5432', 'OPTIONS': {},
}})
import django  # noqa: E402

django.setup()
from django.db import connection  # noqa: E402
from django.db.backends.postgresql.client import DatabaseClient  # noqa: E402

captured = {}


def fake_run(args, env=None, **kw):
    captured['env'] = {k: v for k, v in (env or {}).items() if k.startswith('PGSSL')}
    return subprocess.CompletedProcess(args, 0)


OPTION_SETS = [
    ('all four set', {'sslmode': 'verify-ca', 'sslrootcert': 'ca.crt', 'sslcert': 'c.crt', 'sslkey': 'c.key'}),
    ('all four empty', {'sslmode': '', 'sslrootcert': '', 'sslcert': '', 'sslkey': ''}),
    ('all four None', {'sslmode': None, 'sslrootcert': None, 'sslcert': None, 'sslkey': None}),
    ('only sslmode', {'sslmode': 'require'}),
    ('none', {}),
]
PRESET = [('clean env', {}), ('user env PGSSLMODE=require PGSSLROOTCERT=/etc/ca.crt',
                              {'PGSSLMODE': 'require', 'PGSSLROOTCERT': '/etc/ca.crt'})]

print('--- A: env passed to psql via connection.client.runshell()')
for pname, preset in PRESET:
    for oname, opts in OPTION_SETS:
        connection.settings_dict['OPTIONS'] = dict(opts)
        with mock.patch.dict(os.environ, preset, clear=True), mock.patch('subprocess.run', new=fake_run):
            try:
                connection.client.runshell()
                res = captured['env']
            except Exception as e:  # report any failure as the observed output
                res = 'EXC %s: %s' % (type(e).__name__, e)
        print('%-55s | %-15s | %s' % (pname, oname, res))

print('--- B: real psql (%s) via DatabaseClient.runshell_db' % shutil.which('psql'))
real_run = subprocess.run


def capture_run(args, **kw):
    kw['capture_output'] = True
    kw['text'] = True
    kw['check'] = False
    kw.setdefault('timeout', 20)
    p = real_run(args, **kw)
    print('    rc=%s stderr=%s' % (p.returncode, p.stderr.strip().replace('\n', ' / ')))
    return p


for oname, opts in [('sslmode empty', {'sslmode': ''}), ('no ssl options', {}),
                    ('sslmode=require', {'sslmode': 'require'})]:
    params = {'database': 'd', 'user': 'u', 'host': '/nonexistent-socket-dir', 'port': '5432'}
    params.update(opts)
    print('  %s' % oname)
    with mock.patch('subprocess.run', new=capture_run):
        DatabaseClient.runshell_db(params)
