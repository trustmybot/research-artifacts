"""Probe exclude() on FilteredRelation annotations (django__django-11265) on one tree.
Run with PYTHONPATH=<tree>; the tree's tests/ dir is added to sys.path for the
filtered_relation test models. Each line: query | rows | python-expected | OK/WRONG."""
import os
import sys

TREE = os.environ['PYTHONPATH'].split(os.pathsep)[0]
sys.path.insert(0, os.path.join(TREE, 'tests'))

from django.conf import settings  # noqa: E402

settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'filtered_relation'],
)
import django  # noqa: E402

django.setup()
from django.core.management import call_command  # noqa: E402
from django.db import connection  # noqa: E402
from django.db.models import F, FilteredRelation, Q  # noqa: E402
from django.test.utils import CaptureQueriesContext  # noqa: E402

call_command('migrate', run_syncdb=True, verbosity=0)
from filtered_relation.models import Author, Book, Editor  # noqa: E402

ea = Editor.objects.create(name='a')
eb = Editor.objects.create(name='b')
alice = Author.objects.create(name='Alice')
jane = Author.objects.create(name='Jane')
nobook = Author.objects.create(name='Nobook')
echo = Author.objects.create(name='Echo')
b1 = Book.objects.create(title='Poem by Alice', editor=ea, author=alice)
b2 = Book.objects.create(title='The book by Jane A', editor=eb, author=jane, state=Book.RESERVED)
b3 = Book.objects.create(title='The book by Jane B', editor=eb, author=jane, state=Book.RENTED)
b4 = Book.objects.create(title='The book by Alice', editor=ea, author=alice)
b5 = Book.objects.create(title='Echo', editor=ea, author=echo)
alice.favorite_books.add(b2, b3)
nobook.favorite_books.add(b1)
jane.favorite_books.add(b4)

AUTHORS = [alice, jane, nobook, echo]
A = Author.objects
edname = dict(br=FilteredRelation('book', condition=Q(book__editor__name='b')))
two = dict(ba=FilteredRelation('book', condition=Q(book__title__iexact='poem by alice')),
           bj=FilteredRelation('book', condition=Q(book__title__icontains='jane')))
andc = dict(br=FilteredRelation('book', condition=Q(book__title__icontains='book') & Q(book__state=Book.AVAILABLE)))

CASES = [
    ('cond editor__name=b; exclude(br__isnull=False)', lambda: A.annotate(**edname).exclude(br__isnull=False), ['Alice', 'Echo', 'Nobook']),
    ('cond editor__name=b; exclude(br__state=rented)', lambda: A.annotate(**edname).exclude(br__state='rented'), ['Alice', 'Echo', 'Nobook']),
    ('two FRs; exclude(ba__isnull=False).exclude(bj__isnull=False)', lambda: A.annotate(**two).exclude(ba__isnull=False).exclude(bj__isnull=False), ['Echo', 'Nobook']),
    ('two FRs; exclude(ba__isnull=False, bj__isnull=False)', lambda: A.annotate(**two).exclude(ba__isnull=False, bj__isnull=False), ['Alice', 'Echo', 'Jane', 'Nobook']),
    ('cond book&available; exclude(br__editor=ea)', lambda: A.annotate(**andc).exclude(br__editor=ea), ['Echo', 'Jane', 'Nobook']),
    ('cond editor__name=b; exclude(br__isnull=False).count()', lambda: [str(A.annotate(**edname).exclude(br__isnull=False).count())], ['3']),
    ('cond editor__name=b; exclude(br__isnull=False).values_list(name)', lambda: A.annotate(**edname).exclude(br__isnull=False).values_list('name', flat=True), ['Alice', 'Echo', 'Nobook']),
]
for label, qfn, expected in CASES:
    try:
        rows = sorted(str(o) for o in qfn())
        print('%-70s | %s | expected %s | %s' % (label, rows, expected, 'OK' if rows == expected else 'WRONG'))
    except Exception as e:  # observed outcome is the exception itself
        print('%-70s | EXC %s: %s' % (label, type(e).__name__, str(e)[:120]))
