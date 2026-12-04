import sys
import types

calls = []

MySQLdb = types.ModuleType('MySQLdb')
MySQLdb.version_info = (2, 1, 0)
MySQLdb.__version__ = '2.1.0'


class OperationalError(Exception):
    pass


MySQLdb.OperationalError = OperationalError
constants = types.ModuleType('MySQLdb.constants')


class CLIENT:
    FOUND_ROWS = 2


class FIELD_TYPE:
    pass


for n in ('BLOB CHAR DECIMAL NEWDECIMAL DATE DATETIME DOUBLE FLOAT INT24 JSON LONG LONGLONG SHORT '
          'STRING TIME TIMESTAMP TINY TINY_BLOB MEDIUM_BLOB LONG_BLOB VAR_STRING').split():
    setattr(FIELD_TYPE, n, n)
constants.CLIENT = CLIENT
constants.FIELD_TYPE = FIELD_TYPE
converters = types.ModuleType('MySQLdb.converters')
converters.conversions = {}


class DummyConnection:
    def __init__(self):
        self.encoders = {}


def connect(**kwargs):
    calls.append(kwargs)
    return DummyConnection()


MySQLdb.connect = connect
sys.modules['MySQLdb'] = MySQLdb
sys.modules['MySQLdb.constants'] = constants
sys.modules['MySQLdb.converters'] = converters

import django
from django.conf import settings

settings.configure()
django.setup()

from django.db.backends.mysql.base import DatabaseWrapper
from django.db.backends.mysql.client import DatabaseClient


def settings_dict(**over):
    d = {
        'ENGINE': 'django.db.backends.mysql', 'NAME': '', 'USER': '', 'PASSWORD': '', 'HOST': '', 'PORT': '',
        'OPTIONS': {}, 'TIME_ZONE': None, 'AUTOCOMMIT': True, 'CONN_MAX_AGE': 0, 'ATOMIC_REQUESTS': False,
        'TEST': {'CHARSET': None, 'COLLATION': None, 'MIGRATE': True, 'NAME': None, 'MIRROR': None},
    }
    d.update(over)
    return d


def driver_kwargs(sd):
    w = DatabaseWrapper(sd)
    del calls[:]
    w.get_new_connection(w.get_connection_params())
    kw = dict(calls[0])
    kw.pop('conv', None)
    return dict(sorted(kw.items()))


cases = [
    ('empty PASSWORD, socket HOST (SWE-ABS test input)',
     settings_dict(NAME='somedbname', USER='someuser', PASSWORD='', HOST='/path/to/mysql.socket.file', PORT=None)),
    ('documented my.cnf setup: NAME/USER/PASSWORD unset, read_default_file',
     settings_dict(OPTIONS={'read_default_file': '/path/to/my.cnf'})),
    ('NAME and PASSWORD set', settings_dict(NAME='n', USER='u', PASSWORD='p', HOST='h', PORT='3306')),
    ('OPTIONS db overrides NAME', settings_dict(NAME='namedb', OPTIONS={'db': 'optdb'})),
    ('OPTIONS passwd overrides PASSWORD', settings_dict(PASSWORD='setpw', OPTIONS={'passwd': 'optpw'})),
    ('OPTIONS database and db', settings_dict(NAME='namedb', OPTIONS={'database': 'newdb', 'db': 'olddb'})),
    ('OPTIONS password and passwd', settings_dict(PASSWORD='setpw', OPTIONS={'password': 'newpw', 'passwd': 'oldpw'})),
]
for label, sd in cases:
    try:
        out = driver_kwargs(sd)
    except Exception as e:
        out = 'ERROR %r' % e
    print('connect kwargs | %s | %s' % (label, out))
    print('  settings OPTIONS after call: %s' % sd['OPTIONS'])

shell_cases = [
    ('dbshell OPTIONS database', settings_dict(NAME='namedb', OPTIONS={'database': 'optdb'})),
    ('dbshell OPTIONS db', settings_dict(NAME='namedb', OPTIONS={'db': 'optdb'})),
    ('dbshell OPTIONS database and db', settings_dict(NAME='namedb', OPTIONS={'database': 'newdb', 'db': 'olddb'})),
    ('dbshell OPTIONS password', settings_dict(PASSWORD='p', OPTIONS={'password': 'optpw'})),
    ('dbshell empty NAME', settings_dict(NAME='', OPTIONS={})),
]
for label, sd in shell_cases:
    try:
        out = DatabaseClient.settings_to_cmd_args_env(sd, [])
    except Exception as e:
        out = 'ERROR %r' % e
    print('dbshell | %s | %s' % (label, out))
