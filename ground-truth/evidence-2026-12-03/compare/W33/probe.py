import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['w33app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection
from django.test.utils import CaptureQueriesContext
from w33app.models import Both, Plain


def constraints(model):
    with connection.cursor() as c:
        info = connection.introspection.get_constraints(c, model._meta.db_table)
    return sorted((v['unique'], v['index'], tuple(v['columns'])) for v in info.values() if v['columns'] and len(v['columns']) == 2)


with connection.schema_editor() as ed:
    ed.create_model(Both)
    ed.create_model(Plain)

for label, model, old, sql_before in [
    ('1 delete index_together when unique_together on same fields', Both, [('f1', 'f2')], None),
    ('2 delete index_together that is missing from the database', Plain, [('f1', 'f2')], None),
    ('3 delete index_together when two plain indexes exist on the columns', Plain, [('f1', 'f2')],
     ['CREATE INDEX extra_a ON w33app_plain (f1, f2)', 'CREATE INDEX extra_b ON w33app_plain (f1, f2)']),
]:
    if sql_before:
        with connection.cursor() as c:
            for s in sql_before:
                c.execute(s)
    try:
        with CaptureQueriesContext(connection) as cq:
            with connection.schema_editor(atomic=False, collect_sql=False) as ed:
                ed.alter_index_together(model, old, [])
        print(label, '-> ok, queries', len(cq), 'remaining 2-col constraints', constraints(model))
    except ValueError as e:
        print(label, '-> ValueError', e)
