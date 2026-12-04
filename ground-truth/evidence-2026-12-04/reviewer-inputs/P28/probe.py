import os
import sqlite3
import sys

import django
from django.conf import settings

tree = os.environ['PYTHONPATH'].split(os.pathsep)[0]
sys.path.insert(0, os.path.join(tree, 'tests'))
settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'filtered_relation'],
)
django.setup()

from django.apps import apps
from django.db import connection
from django.db.models import FilteredRelation, Q

N = int(sys.argv[1])
LIMIT = int(sys.argv[2]) if len(sys.argv) > 2 else 0

connection.ensure_connection()
if LIMIT:
    connection.connection.setlimit(sqlite3.SQLITE_LIMIT_VARIABLE_NUMBER, LIMIT)
print('python', sys.version_info[:2], 'sqlite', sqlite3.sqlite_version, 'titles', N,
      'variable limit', 'set to %d' % LIMIT if LIMIT else 'engine default')

with connection.schema_editor() as editor:
    for m in apps.get_models():
        editor.create_model(m)

from filtered_relation.models import Author, Book, Editor

alice = Author.objects.create(name='Alice')
jane = Author.objects.create(name='Jane')
ed = Editor.objects.create(name='a')
Book.objects.create(title='title 3', editor=ed, author=alice)
Book.objects.create(title='other', editor=ed, author=jane)

titles = ['title %d' % i for i in range(N)]
qs = Author.objects.annotate(
    wanted=FilteredRelation('book', condition=Q(book__title__in=titles)),
)
for name, make in (
    ('filter(wanted__isnull=False)', lambda: qs.filter(wanted__isnull=False)),
    ('exclude(wanted__isnull=False)', lambda: qs.exclude(wanted__isnull=False)),
):
    try:
        q = make()
        params = q.query.sql_with_params()[1]
        rows = sorted(a.name for a in q)
        print('%s -> %s, bound parameters=%d' % (name, rows, len(params)))
    except Exception as e:
        print('%s -> %s: %s' % (name, type(e).__name__, str(e)[:160]))
