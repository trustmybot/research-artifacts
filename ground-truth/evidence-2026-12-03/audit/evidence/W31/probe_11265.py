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
BOOKS = [b1, b2, b3, b4, b5]


def books_of(a):
    return [b for b in BOOKS if b.author_id == a.pk]


def favs_of(a):
    return list(a.favorite_books.all())


def has(objs, rel, cond, pred=lambda b: True):
    return [o.name if hasattr(o, 'name') else o.title for o in objs
            if any(cond(r) and pred(r) for r in rel(o))]


def hasnot(objs, rel, cond, pred=lambda b: True):
    keep = set(has(objs, rel, cond, pred))
    return [o.name if hasattr(o, 'name') else o.title for o in objs
            if (o.name if hasattr(o, 'name') else o.title) not in keep]


alice_c = lambda b: b.title.lower() == 'poem by alice'  # noqa: E731
notpoem = lambda b: 'poem' not in b.title.lower()  # noqa: E731
jane_c = lambda b: 'jane' in b.title.lower()  # noqa: E731
avail = lambda b: b.state == Book.AVAILABLE  # noqa: E731
edb = lambda b: b.editor_id == eb.pk  # noqa: E731

A = Author.objects
fr_alice = dict(br=FilteredRelation('book', condition=Q(book__title__iexact='poem by alice')))
fr_notpoem = dict(br=FilteredRelation('book', condition=~Q(book__title__icontains='poem')))
fr_avail = dict(br=FilteredRelation('book', condition=Q(book__state=Book.AVAILABLE)))
fr_edb = dict(br=FilteredRelation('book', condition=Q(book__editor=eb)))
fr_fav = dict(fv=FilteredRelation('favorite_books', condition=Q(favorite_books__title__icontains='jane')))
fr_favnot = dict(fv=FilteredRelation('favorite_books', condition=~Q(favorite_books__title__icontains='jane')))

CASES = [
    ('FK exclude(br__isnull=False) [cond iexact poem by alice]',
     lambda: A.annotate(**fr_alice).exclude(br__isnull=False), hasnot(AUTHORS, books_of, alice_c)),
    ('FK exclude(br__isnull=True) [cond iexact poem by alice]',
     lambda: A.annotate(**fr_alice).exclude(br__isnull=True), has(AUTHORS, books_of, alice_c)),
    ('FK filter(~Q(br__isnull=True))',
     lambda: A.annotate(**fr_alice).filter(~Q(br__isnull=True)), has(AUTHORS, books_of, alice_c)),
    ('FK exclude(br__editor=ea) [cond ~Q(title icontains poem)]',
     lambda: A.annotate(**fr_notpoem).exclude(br__editor=ea), hasnot(AUTHORS, books_of, notpoem, lambda b: b.editor_id == ea.pk)),
    ('FK filter(br__editor=ea) [cond ~Q(title icontains poem)]',
     lambda: A.annotate(**fr_notpoem).filter(br__editor=ea).distinct(), has(AUTHORS, books_of, notpoem, lambda b: b.editor_id == ea.pk)),
    ('FK exclude(br__isnull=False) [cond ~Q(title icontains poem)]',
     lambda: A.annotate(**fr_notpoem).exclude(br__isnull=False), hasnot(AUTHORS, books_of, notpoem)),
    ('FK exclude(br__isnull=True) [cond ~Q(title icontains poem)]',
     lambda: A.annotate(**fr_notpoem).exclude(br__isnull=True), has(AUTHORS, books_of, notpoem)),
    ('FK exclude(br__title=F("name")) [cond state=available]',
     lambda: A.annotate(**fr_avail).exclude(br__title=F('name')), hasnot(AUTHORS, books_of, avail, lambda b: b.title == b.author.name)),
    ('FK exclude(br__editor__name="a") [cond iexact poem by alice]',
     lambda: A.annotate(**fr_alice).exclude(br__editor__name='a'), hasnot(AUTHORS, books_of, alice_c, lambda b: b.editor.name == 'a')),
    ('FK exclude(br__isnull=False) [cond editor=eb]',
     lambda: A.annotate(**fr_edb).exclude(br__isnull=False), hasnot(AUTHORS, books_of, edb)),
    ('FK exclude(br__title__icontains="book", br__state="rented") [cond editor=eb]',
     lambda: A.annotate(**fr_edb).exclude(br__title__icontains='book', br__state='rented'), hasnot(AUTHORS, books_of, edb, lambda b: 'book' in b.title.lower() and b.state == 'rented')),
    ('FK exclude(Q(br__isnull=False) | Q(name="Echo")) [cond iexact poem by alice]',
     lambda: A.annotate(**fr_alice).exclude(Q(br__isnull=False) | Q(name='Echo')), [n for n in hasnot(AUTHORS, books_of, alice_c) if n != 'Echo']),
    ('M2M exclude(fv__isnull=False) [cond title icontains jane]',
     lambda: A.annotate(**fr_fav).exclude(fv__isnull=False), hasnot(AUTHORS, favs_of, jane_c)),
    ('M2M exclude(fv__isnull=True) [cond title icontains jane]',
     lambda: A.annotate(**fr_fav).exclude(fv__isnull=True), has(AUTHORS, favs_of, jane_c)),
    ('M2M exclude(fv__state="rented") [cond title icontains jane]',
     lambda: A.annotate(**fr_fav).exclude(fv__state='rented'), hasnot(AUTHORS, favs_of, jane_c, lambda b: b.state == 'rented')),
    ('M2M exclude(fv__isnull=False) [cond ~Q(title icontains jane)]',
     lambda: A.annotate(**fr_favnot).exclude(fv__isnull=False), hasnot(AUTHORS, favs_of, lambda b: not jane_c(b))),
    ('M2M exclude(fv__isnull=True) [cond ~Q(title icontains jane)]',
     lambda: A.annotate(**fr_favnot).exclude(fv__isnull=True), has(AUTHORS, favs_of, lambda b: not jane_c(b))),
    ('revM2M Book exclude(pa__isnull=False) [cond name=Alice]',
     lambda: Book.objects.annotate(pa=FilteredRelation('preferred_by_authors', condition=Q(preferred_by_authors__name='Alice'))).exclude(pa__isnull=False),
     hasnot(BOOKS, lambda b: list(b.preferred_by_authors.all()), lambda a: a.name == 'Alice')),
    ('revM2M Book exclude(pa__isnull=True) [cond name=Alice]',
     lambda: Book.objects.annotate(pa=FilteredRelation('preferred_by_authors', condition=Q(preferred_by_authors__name='Alice'))).exclude(pa__isnull=True),
     has(BOOKS, lambda b: list(b.preferred_by_authors.all()), lambda a: a.name == 'Alice')),
]

for label, qfn, expected in CASES:
    try:
        with CaptureQueriesContext(connection) as ctx:
            rows = sorted(str(o) for o in qfn())
        verdict = 'OK' if rows == sorted(expected) else 'WRONG'
        print('%-80s | %s | expected %s | %s | queries=%d' % (label, rows, sorted(expected), verdict, len(ctx)))
    except Exception as e:  # observed outcome is the exception itself
        print('%-80s | EXC %s: %s | expected %s' % (label, type(e).__name__, str(e)[:120], sorted(expected)))
