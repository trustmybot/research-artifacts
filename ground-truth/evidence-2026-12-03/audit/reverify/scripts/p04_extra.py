"""__in subquery probe for django__django-14351 (Q(rel__in=qs) | Q(rel__count=...) in an aggregated query).

Run with PYTHONPATH=<django tree>. Prints rows (and errors) per case so trees can be diffed.
"""
import django
from django.conf import settings

settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes'],
    USE_TZ=False,
)
django.setup()

from django.db import connection, models
from django.db.models import Count, Exists, OuterRef, Q, Subquery
from django.test.utils import CaptureQueriesContext


class Author(models.Model):
    name = models.CharField(max_length=20)

    class Meta:
        app_label = 'probe'


class Publisher(models.Model):
    code = models.CharField(max_length=20, unique=True)

    class Meta:
        app_label = 'probe'


class Book(models.Model):
    name = models.CharField(max_length=20)
    authors = models.ManyToManyField(Author, related_name='books')
    publisher = models.ForeignKey(Publisher, models.CASCADE, to_field='code', null=True)
    data = models.JSONField(default=dict)

    class Meta:
        app_label = 'probe'


class Place(models.Model):
    name = models.CharField(max_length=20)

    class Meta:
        app_label = 'probe'


class Restaurant(models.Model):
    place = models.OneToOneField(Place, models.CASCADE, primary_key=True)
    tables = models.ManyToManyField(Author)

    class Meta:
        app_label = 'probe'


with connection.schema_editor() as editor:
    for m in (Author, Publisher, Book, Place, Restaurant):
        editor.create_model(m)

a1, a2, a3 = (Author.objects.create(name=n) for n in ('A', 'B', 'C'))
# Publisher pks 1..3 deliberately misaligned with codes so pk vs to_field mix-ups change results.
p_z = Publisher.objects.create(code='z')
p_x = Publisher.objects.create(code='x')
p_y = Publisher.objects.create(code='y')
b1 = Book.objects.create(name='b1', publisher=p_x, data={'k': 1})
b2 = Book.objects.create(name='b2', publisher=p_y, data={'k': 2})
b3 = Book.objects.create(name='b3', publisher=p_z, data={'k': 1})
b4 = Book.objects.create(name='b4', publisher=None, data={'k': 3})
b1.authors.add(a1)
b2.authors.add(a2)
b3.authors.add(a1, a2)
pl1, pl2 = Place.objects.create(name='p1'), Place.objects.create(name='p2')
r1 = Restaurant.objects.create(place=pl1)
r2 = Restaurant.objects.create(place=pl2)
r1.tables.add(a1, a2)
r2.tables.add(a3)


def names(qs):
    return sorted(str(getattr(o, 'name', o)) for o in qs)


only_a1 = lambda: Author.objects.filter(pk=a1.pk)
from django.db.models import Case, When, Value, IntegerField, F
CASES = [
    ('Case/When __in flag, grouped by flag', lambda: Book.objects.annotate(flag=Case(When(authors__in=only_a1(), then=Value(1)), default=Value(0), output_field=IntegerField())).values('flag').annotate(c=Count('id')).order_by('flag')),
    ('Case/When to_field __in flag grouped', lambda: Book.objects.annotate(flag=Case(When(publisher__in=Publisher.objects.filter(code__in=['x','y']), then=Value(1)), default=Value(0), output_field=IntegerField())).values('flag').annotate(c=Count('id')).order_by('flag')),
    ('combined | with __in side', lambda: (Book.objects.filter(authors__in=only_a1()) | Book.objects.filter(name='b4'))),
    ('combined | aggregated', lambda: (Book.objects.annotate(Count('authors')).filter(Q(authors__in=only_a1()) | Q(authors__count__gt=1)) | Book.objects.annotate(Count('authors')).filter(name='b4'))),
    ('nested __in of __in', lambda: Publisher.objects.filter(book__in=Book.objects.filter(authors__in=only_a1())).order_by('code')),
    ('nested to_field in aggregated', lambda: Author.objects.annotate(Count('books')).filter(Q(books__in=Book.objects.filter(publisher__in=Publisher.objects.filter(code='z'))) | Q(books__count__gt=5)).distinct()),
    ('rhs annotated with having', lambda: Book.objects.annotate(Count('authors')).filter(Q(authors__in=Author.objects.annotate(n=Count('books')).filter(n__gt=1)) | Q(authors__count=0))),
    ('rhs with only()', lambda: Book.objects.annotate(Count('authors')).filter(Q(authors__in=Author.objects.only('name')) | Q(authors__count=0)).distinct()),
    ('rhs ordered by annotation', lambda: Book.objects.filter(authors__in=Author.objects.annotate(n=Count('books')).order_by('-n')[:1])),
    ('same rhs qs object in two filters', lambda: (lambda q: names(Book.objects.annotate(Count('authors')).filter(Q(authors__in=q) | Q(authors__count__gt=1))) + ['|'] + names(Book.objects.filter(publisher__in=Publisher.objects.filter(book__authors__in=q))))(only_a1())),
    ('filter then further filter chain', lambda: Book.objects.filter(authors__in=only_a1()).annotate(Count('authors')).filter(Q(publisher__in=Publisher.objects.filter(code='x')) | Q(authors__count__gt=1))),
    ('aggregate() over __in OR', lambda: [Book.objects.annotate(c=Count('authors')).filter(Q(publisher__in=Publisher.objects.filter(code__in=['x','z'])) | Q(c__gt=1)).aggregate(Count('id'))]),
]

for name, make in CASES:
    print('##', name)
    try:
        with CaptureQueriesContext(connection) as ctx:
            res = make()
            out = list(res) if not isinstance(res, (list, tuple)) else res
        print('result:', names(out) if out and hasattr(out[0], 'pk') else sorted(map(repr, out)))
        print('queries:', len(ctx.captured_queries))
    except Exception as e:
        print('error:', type(e).__name__, str(e).splitlines()[0])
