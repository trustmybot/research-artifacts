import sys
sys.path.insert(0, sys.argv[1])
import django
from django.conf import settings

base = {'ENGINE': 'django.db.backends.mysql', 'HOST': 'h', 'PORT': '', 'USER': 'u'}
cases = {
    'name+password': dict(NAME='n', PASSWORD='p', OPTIONS={}),
    'defaults (NAME and PASSWORD empty)': dict(NAME='', PASSWORD='', OPTIONS={}),
    'OPTIONS db only (NAME empty)': dict(NAME='', PASSWORD='', OPTIONS={'db': 'optdb'}),
    'OPTIONS db + NAME': dict(NAME='n', PASSWORD='p', OPTIONS={'db': 'optdb', 'passwd': 'optpw'}),
    'OPTIONS database + NAME': dict(NAME='n', PASSWORD='p', OPTIONS={'database': 'optdb', 'password': 'optpw'}),
    'OPTIONS db and database': dict(NAME='n', PASSWORD='', OPTIONS={'db': 'old', 'database': 'new'}),
}
dbs = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}}
for i, (k, v) in enumerate(cases.items()):
    dbs[f'm{i}'] = {**base, **v}
settings.configure(DATABASES=dbs, INSTALLED_APPS=[])
django.setup()
from django.db import connections
from django.db.backends.mysql.client import DatabaseClient

for i, name in enumerate(cases):
    conn = connections[f'm{i}']
    params = conn.get_connection_params()
    shown = {k: v for k, v in sorted(params.items()) if k not in ('conv', 'charset', 'client_flag')}
    args, env = DatabaseClient.settings_to_cmd_args_env(conn.settings_dict, [])
    effective = dict(shown)
    if 'db' in effective:
        effective['database'] = effective.pop('db')
    if 'passwd' in effective:
        effective['password'] = effective.pop('passwd')
    print(f'{name}: driver kwargs={shown} | after mysqlclient 2.2.7 alias remap={effective} | dbshell args={args} env={env} | settings OPTIONS after={conn.settings_dict["OPTIONS"]}')
