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
CASES = [
    ('issue: m2m __in qs OR count>1', lambda: Book.objects.annotate(Count('authors')).filter(Q(authors__in=only_a1()) | Q(authors__count__gt=1))),
    ('issue: count=0 OR m2m __in qs, distinct', lambda: Book.objects.annotate(Count('authors')).filter(Q(authors__in=only_a1()) | Q(authors__count=0)).distinct()),
    ('issue: count via .count()', lambda: [Book.objects.annotate(Count('authors')).filter(Q(authors__in=only_a1()) | Q(authors__count=0)).distinct().count()]),
    ('to_field FK __in qs OR count>1', lambda: Book.objects.annotate(Count('authors')).filter(Q(publisher__in=Publisher.objects.filter(code__in=['x', 'y'])) | Q(authors__count__gt=1))),
    ('to_field FK __in qs, no aggregate', lambda: Book.objects.filter(publisher__in=Publisher.objects.filter(code__in=['x', 'y']))),
    ('to_field FK __in qs AND count>=1', lambda: Book.objects.annotate(Count('authors')).filter(Q(publisher__in=Publisher.objects.filter(code='x')), Q(authors__count__gte=1))),
    ('o2o pk __in Restaurant qs', lambda: Place.objects.filter(pk__in=Restaurant.objects.filter(place__name='p1'))),
    ('o2o place__in Restaurant qs', lambda: Restaurant.objects.filter(place__in=Restaurant.objects.filter(place__name='p2'))),
    ('o2o place__in OR count', lambda: Restaurant.objects.annotate(Count('tables')).filter(Q(place__in=Restaurant.objects.filter(place__name='p2')) | Q(tables__count__gt=1))),
    ('pk__in plain qs', lambda: Book.objects.filter(pk__in=Book.objects.filter(name__in=['b1', 'b4']))),
    ('exclude m2m __in qs', lambda: Book.objects.exclude(authors__in=only_a1())),
    ('exclude OR with count', lambda: Book.objects.annotate(Count('authors')).exclude(Q(authors__in=only_a1()) | Q(authors__count=0))),
    ('values_list rhs OR count', lambda: Book.objects.annotate(Count('authors')).filter(Q(authors__in=only_a1().values_list('pk', flat=True)) | Q(authors__count__gt=1))),
    ('values(name) rhs on json key __in', lambda: Book.objects.filter(data__k__in=[1])),
    ('sliced rhs', lambda: Book.objects.filter(authors__in=Author.objects.order_by('pk')[:1])),
    ('union rhs', lambda: Book.objects.filter(authors__in=Author.objects.filter(pk=a1.pk).union(Author.objects.filter(pk=a3.pk)))),
    ('Exists with inner __in', lambda: Author.objects.filter(Exists(Book.objects.filter(authors=OuterRef('pk'), publisher__in=Publisher.objects.filter(code='x'))))),
    ('Subquery with inner aggregated __in OR', lambda: Author.objects.annotate(s=Subquery(
        Book.objects.annotate(Count('authors')).filter(Q(authors__in=Author.objects.filter(pk=OuterRef(OuterRef('pk')))) | Q(authors__count__gt=5)).values('name')[:1]
    )).values_list('name', 's')),
    ('reuse rhs queryset afterwards', lambda: (lambda q: (list(Book.objects.annotate(Count('authors')).filter(Q(authors__in=q) | Q(authors__count__gt=1))), names(q), str(q.query).count(','))[1:])(only_a1())),
    ('values() group by with __in OR count', lambda: Book.objects.values('publisher').annotate(c=Count('authors')).filter(Q(authors__in=only_a1()) | Q(c__gt=1)).order_by('publisher')),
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
