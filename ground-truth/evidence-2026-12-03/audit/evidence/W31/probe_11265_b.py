"""Second probe for django__django-11265: conditions that reference the outer model through F(),
and the SQL each tree builds for the trimmed filtered-relation subquery. Run with PYTHONPATH=<tree>."""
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
from django.db.models import F, FilteredRelation, Q  # noqa: E402

call_command('migrate', run_syncdb=True, verbosity=0)
from filtered_relation.models import Author, Book, Editor  # noqa: E402

ea = Editor.objects.create(name='a')
eb = Editor.objects.create(name='b')
alice = Author.objects.create(name='Alice')
jane = Author.objects.create(name='Jane')
nobook = Author.objects.create(name='Nobook')
echo = Author.objects.create(name='Echo')
Book.objects.create(title='Poem by Alice', editor=ea, author=alice)
Book.objects.create(title='The book by Jane A', editor=eb, author=jane, state=Book.RESERVED)
Book.objects.create(title='The book by Jane B', editor=eb, author=jane, state=Book.RENTED)
Book.objects.create(title='The book by Alice', editor=ea, author=alice)
Book.objects.create(title='Echo', editor=ea, author=echo, state=Book.RENTED)

A = Author.objects
own = dict(br=FilteredRelation('book', condition=Q(book__title__icontains=F('name'))))
CASES = [
    ('exclude(br__isnull=False) [cond title icontains F(name)]', lambda: A.annotate(**own).exclude(br__isnull=False), ['Nobook']),
    ('exclude(br__isnull=True) [cond title icontains F(name)]', lambda: A.annotate(**own).exclude(br__isnull=True), ['Alice', 'Echo', 'Jane']),
    ('exclude(br__state="rented") [cond title icontains F(name)]', lambda: A.annotate(**own).exclude(br__state='rented'), ['Alice', 'Nobook']),
    ('filter(br__isnull=False).distinct() [cond title icontains F(name)]', lambda: A.annotate(**own).filter(br__isnull=False).distinct(), ['Alice', 'Echo', 'Jane']),
    ('exclude(br__isnull=False) [cond iexact poem by alice]',
     lambda: A.annotate(br=FilteredRelation('book', condition=Q(book__title__iexact='poem by alice'))).exclude(br__isnull=False),
     ['Echo', 'Jane', 'Nobook']),
]
for label, qfn, expected in CASES:
    qs = qfn()
    try:
        rows = sorted(str(o) for o in qs)
        print('%-70s | %s | expected %s | %s' % (label, rows, expected, 'OK' if rows == expected else 'WRONG'))
    except Exception as e:  # observed outcome is the exception itself
        print('%-70s | EXC %s: %s | expected %s' % (label, type(e).__name__, str(e)[:120], expected))
    try:
        print('    SQL: %s' % qs.query)
    except Exception as e:  # observed outcome is the exception itself
        print('    SQL EXC %s' % e)
