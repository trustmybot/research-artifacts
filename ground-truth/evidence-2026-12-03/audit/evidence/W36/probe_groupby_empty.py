"""values(annotation).annotate(aggregate) over an empty filtered queryset, wrapped vs unwrapped uncorrelated Subquery/Exists."""
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection, models
from django.db.models import BooleanField, CharField, Count, Exists, ExpressionWrapper, Subquery, Sum

class Author(models.Model):
    name = models.CharField(max_length=10)
    num = models.IntegerField()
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
a1 = Author.objects.create(name='x', num=1)
a2 = Author.objects.create(name='y', num=2)
Book.objects.create(author=a1, tag='t')

sub = lambda: Subquery(Book.objects.filter(tag='t').values('tag')[:1])
ex = lambda: Exists(Book.objects.filter(tag='t'))
CASES = [
    ('wrapped Subquery, no rows match', lambda: Author.objects.filter(num__gt=100).annotate(e=ExpressionWrapper(sub(), output_field=CharField())).values('e').annotate(s=Sum('num'), c=Count('pk'))),
    ('unwrapped Subquery, no rows match (reference)', lambda: Author.objects.filter(num__gt=100).annotate(e=sub()).values('e').annotate(s=Sum('num'), c=Count('pk'))),
    ('wrapped Exists, no rows match', lambda: Author.objects.filter(num__gt=100).annotate(e=ExpressionWrapper(ex(), output_field=BooleanField())).values('e').annotate(c=Count('pk'))),
    ('unwrapped Exists, no rows match (reference)', lambda: Author.objects.filter(num__gt=100).annotate(e=ex()).values('e').annotate(c=Count('pk'))),
    ('wrapped Subquery, rows match', lambda: Author.objects.annotate(e=ExpressionWrapper(sub(), output_field=CharField())).values('e').annotate(s=Sum('num'), c=Count('pk'))),
    ('wrapped Exists, rows match', lambda: Author.objects.annotate(e=ExpressionWrapper(ex(), output_field=BooleanField())).values('e').annotate(c=Count('pk'))),
]
for name, qs in CASES:
    try:
        q = qs()
        sql = str(q.query)
        gb = sql.split('GROUP BY', 1)[1].strip() if 'GROUP BY' in sql else '(none)'
        print('%-48s GROUP BY %-12s rows=%s' % (name, gb[:12], list(q)))
    except Exception as e:
        print('%-48s %s: %s' % (name, type(e).__name__, str(e).splitlines()[0][:100]))
