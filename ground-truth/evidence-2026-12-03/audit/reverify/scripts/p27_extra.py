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
from django.db.models import Q, Exists, Value
CASES = [
    ('reverse() on meta ordering grouped', lambda: Article.objects.values('author').annotate(c=Count('id')).reverse()),
    ('extra order_by on grouped', lambda: Article.objects.values('author').annotate(c=Count('id')).extra(order_by=['headline'])),
    ('order_by(?) random grouped', lambda: [sorted(Article.objects.values('author').annotate(c=Count('id')).order_by('?'), key=repr)]),
    ('dates() style: values annotate Max with filter', lambda: Article.objects.filter(pages__gt=10).values('author').annotate(m=Max('pages'))),
    ('annotate then values then annotate', lambda: Article.objects.annotate(p2=F('pages') * 2).values('author').annotate(s=Sum('p2'))),
    ('Exists subquery in grouped', lambda: Author.objects.annotate(has=Exists(Article.objects.filter(author=OuterRef('pk'), pages__gt=15))).values('has').annotate(c=Count('id'))),
    ('alias group by expr values', lambda: Article.objects.values(l=Lower('headline')).annotate(c=Count('id'))),
    ('related model meta ordering via values(fk) and select_related', lambda: RelOrdered.objects.select_related('author').values('author').annotate(c=Count('id'))),
    ('count() on grouped', lambda: [Article.objects.values('author').annotate(c=Count('id')).count()]),
    ('slice of grouped', lambda: Article.objects.values('author').annotate(c=Count('id'))[:2]),
]
for name, make in CASES:
    print('##', name)
    try:
        qs = make()
        if isinstance(qs, list):
            print('result:', qs); continue
        print('sql:', str(qs.query))
        print('rows:', sorted(list(qs), key=repr))
    except Exception as e:
        print('error:', type(e).__name__, e)
