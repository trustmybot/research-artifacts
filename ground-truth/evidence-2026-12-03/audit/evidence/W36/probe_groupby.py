"""Grouped queries over ExpressionWrapper annotations on SQLite, through the public QuerySet API."""
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models
from django.db.models import (BooleanField, CharField, Count, DecimalField, Exists, ExpressionWrapper, F,
                              FloatField, IntegerField, OuterRef, Q, Subquery, Sum, Value)
from django.db.models.functions import Lower

class Author(models.Model):
    name = models.CharField(max_length=10)
    num = models.IntegerField()
    dec = models.DecimalField(max_digits=5, decimal_places=2)
    flt = models.FloatField()
    class Meta:
        app_label = 'probe'

class Book(models.Model):
    author = models.ForeignKey(Author, models.CASCADE)
    tag = models.CharField(max_length=10)
    class Meta:
        app_label = 'probe'

with connection.schema_editor() as ed:
    ed.create_model(Author)
    ed.create_model(Book)
a1 = Author.objects.create(name='x', num=1, dec=1, flt=0.5)
a2 = Author.objects.create(name='y', num=2, dec=2, flt=1.5)
a3 = Author.objects.create(name='z', num=5, dec=3, flt=2.5)
Book.objects.create(author=a1, tag='t')
Book.objects.create(author=a2, tag='t')

CASES = [
    ('issue: wrapped Value(3), values(e, name)', lambda: Author.objects.annotate(e=ExpressionWrapper(Value(3), output_field=IntegerField())).values('e', 'name').annotate(s=Sum('num')).order_by('name')),
    ('wrapped correlated Subquery (same value every row)', lambda: Author.objects.annotate(e=ExpressionWrapper(Subquery(Book.objects.filter(tag='t').values('tag')[:1]), output_field=CharField())).values('e').annotate(s=Sum('num'))),
    ('wrapped correlated Subquery on OuterRef', lambda: Author.objects.annotate(e=ExpressionWrapper(Subquery(Book.objects.filter(author=OuterRef('pk')).values('tag')[:1]), output_field=CharField())).values('e').annotate(s=Sum('num')).order_by('e')),
    ('unwrapped correlated Subquery on OuterRef (reference)', lambda: Author.objects.annotate(e=Subquery(Book.objects.filter(author=OuterRef('pk')).values('tag')[:1])).values('e').annotate(s=Sum('num')).order_by('e')),
    ('wrapped Exists', lambda: Author.objects.annotate(e=ExpressionWrapper(Exists(Book.objects.filter(author=OuterRef('pk'))), output_field=BooleanField())).values('e').annotate(c=Count('pk')).order_by('e')),
    ('unwrapped Exists (reference)', lambda: Author.objects.annotate(e=Exists(Book.objects.filter(author=OuterRef('pk')))).values('e').annotate(c=Count('pk')).order_by('e')),
    ('wrapped Q(num__gt=1)', lambda: Author.objects.annotate(e=ExpressionWrapper(Q(num__gt=1), output_field=BooleanField())).values('e').annotate(s=Sum('num')).order_by('e')),
    ('wrapped Lower(Value(f)), values(e,name)', lambda: Author.objects.annotate(e=ExpressionWrapper(Lower(Value('f')), output_field=CharField())).values('e', 'name').annotate(s=Sum('num')).order_by('name')),
    ('wrapped Value(3)+Value(4)', lambda: Author.objects.annotate(e=ExpressionWrapper(Value(3) + Value(4), output_field=IntegerField())).values('e', 'name').annotate(s=Sum('num')).order_by('name')),
    ('wrapped F(num)+F(dec) mixed types', lambda: Author.objects.annotate(e=ExpressionWrapper(F('num') + F('dec'), output_field=DecimalField())).values('e').annotate(s=Count('pk')).order_by('e')),
    ('wrapped F(num)+F(flt) mixed types', lambda: Author.objects.annotate(e=ExpressionWrapper(F('num') + F('flt'), output_field=FloatField())).values('e').annotate(s=Count('pk')).order_by('e')),
    ('wrapped F(num)*2', lambda: Author.objects.annotate(e=ExpressionWrapper(F('num') * 2, output_field=IntegerField())).values('e').annotate(s=Count('pk')).order_by('e')),
    ('wrapped Lower(name) values(e)', lambda: Author.objects.annotate(e=ExpressionWrapper(Lower('name'), output_field=CharField())).values('e').annotate(s=Count('pk')).order_by('e')),
]
for name, qs in CASES:
    try:
        q = qs()
        sql = str(q.query)
        gb = sql.split('GROUP BY', 1)[1].split('ORDER BY')[0].strip() if 'GROUP BY' in sql else '-'
        rows = [tuple(r.values()) for r in q]
        print('%-55s GROUP BY %s\n%57s rows=%s' % (name, gb[:110], '', rows))
    except Exception as e:
        print('%-55s %s: %s' % (name, type(e).__name__, str(e).splitlines()[0][:100]))
