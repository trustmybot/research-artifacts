"""Measure the W33 (django-12708, ACoder) remark: _delete_composed_index reads the table's constraints a second time.
Run with PYTHONPATH=<tree>:<this dir>. Counts the queries of schema_editor.alter_index_together(model, [('a','b')], [])
on SQLite, split into introspection reads and DDL."""
import json

import django
from django.conf import settings

settings.configure(
    SECRET_KEY='x',
    INSTALLED_APPS=['m33'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.db import connection
from django.test.utils import CaptureQueriesContext

from m33.models import Both, IdxOnly


def indexes(model):
    with connection.cursor() as c:
        cons = connection.introspection.get_constraints(c, model._meta.db_table)
    return sorted((sorted(v['columns']), bool(v['unique']), bool(v['index']))
                  for k, v in cons.items() if v['columns'] and set(v['columns']) == {'a', 'b'})


out = {}
for model in (Both, IdxOnly):
    with connection.schema_editor() as editor:
        editor.create_model(model)
    error = None
    with CaptureQueriesContext(connection) as ctx:
        try:
            with connection.schema_editor() as editor:
                editor.alter_index_together(model, [('a', 'b')], [])
        except ValueError as e:
            error = 'ValueError: %s' % e
    sqls = [q['sql'] for q in ctx.captured_queries]
    reads = [s for s in sqls if 'sqlite_master' in s or s.upper().startswith('PRAGMA') or 'sqlite_schema' in s]
    ddl = [s for s in sqls if s.upper().startswith(('DROP', 'CREATE', 'ALTER'))]
    out[model.__name__] = dict(total_queries=len(sqls), introspection_reads=len(reads), ddl=ddl, error=error,
                               indexes_after=indexes(model), sql=sqls)
print('RESULT ' + json.dumps(out))
