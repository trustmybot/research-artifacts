"""Measure the P28 (django-11265, warp) remarks: trim_start re-adds the FilteredRelation condition to the inner
WHERE, repeating it next to the JOIN ON (and, per one review, bringing the trimmed join back).
Run with PYTHONPATH=<tree>; uses the tree's tests/filtered_relation models. Records SQL text, join and
condition counts, rows, and query time at two data sizes."""
import hashlib
import json
import os
import re
import statistics
import sys
import time

TREE = os.environ['PYTHONPATH'].split(os.pathsep)[0]
sys.path.insert(0, os.path.join(TREE, 'tests'))

from django.conf import settings

settings.configure(
    SECRET_KEY='x',
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'filtered_relation'],
)
import django

django.setup()
from django.core.management import call_command
from django.db import connection
from django.db.models import FilteredRelation, Q
from django.test.utils import CaptureQueriesContext

call_command('migrate', run_syncdb=True, verbosity=0)
from filtered_relation.models import Author, Book, Editor


def populate(n_authors, books_per_author):
    Book.objects.all().delete()
    Author.objects.all().delete()
    ed = Editor.objects.create(name='e')
    Author.objects.bulk_create([Author(name='A%06d' % i) for i in range(n_authors)])
    authors = list(Author.objects.order_by('id'))
    books = []
    for i, a in enumerate(authors):
        for j in range(books_per_author):
            title = 'Poem by Alice' if (i % 3 == 0 and j == 0) else 'Book %d-%d' % (i, j)
            books.append(Book(title=title, editor=ed, author=a))
    Book.objects.bulk_create(books)


QUERIES = {
    'issue_exclude_isnull_false': lambda: Author.objects.annotate(
        book_alice=FilteredRelation('book', condition=Q(book__title__iexact='poem by alice')),
    ).exclude(book_alice__isnull=False),
    'exclude_title_icontains': lambda: Author.objects.annotate(
        book_alice=FilteredRelation('book', condition=Q(book__title__iexact='poem by alice')),
    ).exclude(book_alice__title__icontains='alice'),
}


def analyse(sql):
    inner = sql[sql.find('NOT ('):] if 'NOT (' in sql else ''
    return dict(
        joins_total=len(re.findall(r'\bJOIN\b', sql)),
        joins_in_exclude_subquery=len(re.findall(r'\bJOIN\b', inner)),
        condition_occurrences=sql.count("'poem by alice'"),
        condition_in_join_on=len(re.findall(r"ON \([^)]*\([^)]*'poem by alice'", sql)),
    )


out = {}
for size in (300, 3000):
    populate(size, 3)
    for name, mk in QUERIES.items():
        key = '%s@%d_authors' % (name, size)
        try:
            qs = mk()
            sql = str(qs.query)
            with CaptureQueriesContext(connection) as ctx:
                rows = list(qs.order_by('id').values_list('name', flat=True))
            executed = ctx.captured_queries[0]['sql']
            times = []
            for _ in range(7):
                t = time.perf_counter()
                list(mk().order_by('id').values_list('id', flat=True))
                times.append(time.perf_counter() - t)
            with connection.cursor() as c:
                c.execute('EXPLAIN QUERY PLAN ' + executed)
                plan = [r[-1] for r in c.fetchall()]
            out[key] = dict(sql=sql, **analyse(executed), n_rows=len(rows),
                            rows_digest=hashlib.md5(json.dumps(rows).encode()).hexdigest()[:12],
                            median_ms=round(statistics.median(times) * 1000, 3), plan=plan)
        except Exception as e:
            out[key] = dict(error='%s: %s' % (type(e).__name__, e))
print('RESULT ' + json.dumps(out))
