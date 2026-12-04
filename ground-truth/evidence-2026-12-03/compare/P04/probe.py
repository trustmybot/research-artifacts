import sys
sys.path.insert(0, sys.argv[1])
sys.path.insert(0, '<scratch>/compare/g4tools')
sys.path.insert(0, '<scratch>/compare/P04')
import harness
harness.setup(['p04app'])
from django.db import connection
from django.db.models import Count, Q, Exists, OuterRef
from django.test.utils import CaptureQueriesContext
from p04app.models import Author, Book, Publisher, Place, Restaurant

harness.create(Author, Publisher, Book, Place, Restaurant)
a1, a2, a3 = (Author.objects.create(name=n) for n in 'ABC')
px = Publisher.objects.create(code='x')
py_ = Publisher.objects.create(code='y')
pz = Publisher.objects.create(code='z')
b1 = Book.objects.create(name='b1', publisher=px)
b2 = Book.objects.create(name='b2', publisher=py_)
b3 = Book.objects.create(name='b3', publisher=pz)
b4 = Book.objects.create(name='b4', publisher=None)
b1.authors.add(a1)
b2.authors.add(a2)
b3.authors.add(a1, a2)
for n in ('p1', 'p2'):
    Restaurant.objects.create(place=Place.objects.create(name=n))


def show(name, fn):
    try:
        with CaptureQueriesContext(connection) as ctx:
            res = fn()
        print(f'{name}: {res} queries={len(ctx)}')
    except Exception as e:
        print(f'{name}: {type(e).__name__}: {str(e)[:100]}')


names = lambda qs: sorted(b.name for b in qs)
show('issue: Q(authors__in=qs)|Q(count>1)', lambda: names(Book.objects.annotate(Count('authors')).filter(Q(authors__in=Author.objects.filter(pk=a1.pk)) | Q(authors__count__gt=1)).distinct()))
show('issue .count()', lambda: Book.objects.annotate(Count('authors')).filter(Q(authors__in=Author.objects.filter(pk=a1.pk)) | Q(authors__count__gt=1)).distinct().count())
show('to_field FK __in | aggregate', lambda: names(Book.objects.annotate(Count('authors')).filter(Q(publisher__in=Publisher.objects.filter(code__in=['x', 'y'])) | Q(authors__count__gt=1))))
show('to_field FK __in no aggregate', lambda: names(Book.objects.filter(publisher__in=Publisher.objects.filter(code__in=['x', 'y']))))
show('o2o pk __in', lambda: sorted(r.place.name for r in Restaurant.objects.filter(place__in=Restaurant.objects.filter(place__name='p1'))))
show('exclude __in', lambda: names(Book.objects.exclude(authors__in=Author.objects.filter(pk=a1.pk))))
show('values_list rhs', lambda: names(Book.objects.filter(authors__in=Author.objects.filter(pk=a2.pk).values_list('pk'))))
show('Exists', lambda: names(Book.objects.filter(Exists(Author.objects.filter(book=OuterRef('pk'), pk__in=Author.objects.filter(name='A'))))))
rhs = Author.objects.filter(name='A')
q1 = Book.objects.filter(authors__in=rhs)
show('rhs reuse: rhs after use', lambda: (names(q1), [a.name for a in rhs], rhs.query.has_select_fields))
show('plain id__in qs', lambda: sorted(a.name for a in Author.objects.filter(id__in=Author.objects.filter(name__in=['A', 'B']))))
show('str(query) before eval', lambda: 'SELECT U0."id" FROM' in str(Book.objects.filter(authors__in=Author.objects.all()).query))
