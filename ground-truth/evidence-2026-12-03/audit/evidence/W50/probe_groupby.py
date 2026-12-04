"""GROUP BY probe for django__django-14122 (Meta.ordering must not reach GROUP BY).

Run with PYTHONPATH=<django tree>. Prints the SQL and rows of each query so trees can be diffed.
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
from django.db.models import Count, F, Max, OuterRef, Subquery, Sum
from django.db.models.functions import Lower


class Author(models.Model):
    name = models.CharField(max_length=20)

    class Meta:
        app_label = 'probe'
        ordering = ['name']


class Article(models.Model):
    headline = models.CharField(max_length=20)
    pages = models.IntegerField()
    author = models.ForeignKey(Author, models.CASCADE, null=True)

    class Meta:
        app_label = 'probe'
        ordering = ['-pages', 'headline']


class RelOrdered(models.Model):
    kind = models.CharField(max_length=20)
    author = models.ForeignKey(Author, models.CASCADE)

    class Meta:
        app_label = 'probe'
        ordering = ['author__name']


class ExprOrdered(models.Model):
    kind = models.CharField(max_length=20)
    label = models.CharField(max_length=20)

    class Meta:
        app_label = 'probe'
        ordering = [Lower('label').desc()]


with connection.schema_editor() as editor:
    for m in (Author, Article, RelOrdered, ExprOrdered):
        editor.create_model(m)

a1 = Author.objects.create(name='a1')
a2 = Author.objects.create(name='a2')
for i, (h, p, au) in enumerate([('h1', 10, a1), ('h2', 20, a1), ('h3', 30, a1), ('h4', 10, a2), ('h5', 50, None), ('h6', 60, None)]):
    Article.objects.create(headline=h, pages=p, author=au)
for k, au in [('x', a1), ('x', a2), ('y', a1)]:
    RelOrdered.objects.create(kind=k, author=au)
for k, l in [('x', 'B'), ('x', 'a'), ('y', 'c')]:
    ExprOrdered.objects.create(kind=k, label=l)

CASES = [
    ('meta ordering, values+annotate', lambda: Article.objects.values('author').annotate(c=Count('id'))),
    ('explicit order_by non-selected field', lambda: Article.objects.values('author').annotate(c=Count('id')).order_by('headline')),
    ('explicit order_by selected field', lambda: Article.objects.values('author').annotate(c=Count('id')).order_by('author')),
    ('explicit order_by aggregate', lambda: Article.objects.values('author').annotate(c=Count('id')).order_by('-c')),
    ('order_by() cleared', lambda: Article.objects.order_by().values('author').annotate(c=Count('id'))),
    ('meta ordering via related field', lambda: RelOrdered.objects.values('kind').annotate(c=Count('id'))),
    ('meta ordering expression', lambda: ExprOrdered.objects.values('kind').annotate(c=Count('id'))),
    ('annotate without values (group_by=True)', lambda: Author.objects.annotate(n=Count('article')).values_list('name', 'n')),
    ('values+annotate on related name', lambda: Article.objects.values('author__name').annotate(c=Count('id'))),
    ('aggregate over annotated values', lambda: Article.objects.values('author').annotate(c=Count('id')).aggregate(m=Max('c'))),
    ('distinct values annotate', lambda: Article.objects.values('author').distinct().annotate(c=Count('id'))),
    ('subquery grouped with meta ordering', lambda: Author.objects.annotate(
        s=Subquery(Article.objects.filter(author=OuterRef('pk')).values('author').annotate(t=Sum('pages')).values('t')[:1])
    ).values_list('name', 's')),
    ('explicit order_by F desc non-selected', lambda: Article.objects.values('author').annotate(c=Count('id')).order_by(F('pages').desc())),
    ('values_list annotate with having', lambda: Article.objects.values('author').annotate(c=Count('id')).filter(c__gt=1)),
    ('union of grouped', lambda: Article.objects.values('author').annotate(c=Count('id')).order_by().union(Article.objects.values('author').annotate(c=Count('id')).order_by())),
]

for name, make in CASES:
    print('##', name)
    try:
        qs = make()
        if isinstance(qs, dict):
            print('result:', qs)
            continue
        print('sql:', str(qs.query))
        rows = list(qs)
        print('rows:', sorted(rows, key=repr))
    except Exception as e:
        print('error:', type(e).__name__, e)
