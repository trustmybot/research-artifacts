import sys

S = '<scratch>'
sys.path.insert(0, sys.argv[1])
sys.path.insert(0, S + '/compare/g4tools')
sys.path.insert(0, S + '/compare/P04')
import harness

harness.setup(['p04app'])
from django.core.exceptions import FieldError
from django.db import Error
from django.db.models import Count, Q
from p04app.models import Author, Book, Publisher

harness.create(Author, Publisher, Book)
a1, a2, a3 = (Author.objects.create(name=n) for n in 'ABC')
px = Publisher.objects.create(code='x')
py_ = Publisher.objects.create(code='y')
b1 = Book.objects.create(name='b1', publisher=px)
b2 = Book.objects.create(name='b2', publisher=py_)
b3 = Book.objects.create(name='b3', publisher=None)
b1.authors.add(a1)
b2.authors.add(a2)
b3.authors.add(a2, a3)


def show(name, fn):
    try:
        print('%s -> %s' % (name, sorted(b.name for b in fn())))
    except (Error, FieldError, ValueError, TypeError) as e:
        print('%s -> %s: %s' % (name, type(e).__name__, str(e)[:110]))


counted = Book.objects.annotate(Count('authors'))
one_author = Author.objects.filter(pk=a1.pk)
many = Q(authors__count__gt=1)
show('issue case: authors__in=<queryset> OR count>1', lambda: counted.filter(Q(authors__in=one_author) | many))
show('exact: authors=<queryset> OR count>1', lambda: counted.filter(Q(authors=one_author) | many))
show('exact: authors=<queryset[:1]> OR count>1', lambda: counted.filter(Q(authors=one_author[:1]) | many))
show('exact: authors=<queryset>, no aggregate', lambda: Book.objects.filter(authors=one_author))
show('exact: authors=<queryset.values("pk")> OR count>1', lambda: counted.filter(Q(authors=one_author.values('pk')) | many))
show('exact: authors=<instance> OR count>1', lambda: counted.filter(Q(authors=a1) | many))
show('exact: publisher=<queryset> OR count>1', lambda: counted.filter(Q(publisher=Publisher.objects.filter(code='x')) | many))
