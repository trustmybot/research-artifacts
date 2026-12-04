import sys
sys.path.insert(0, sys.argv[1])
sys.path.insert(0, '<scratch>/compare/g4tools')
import harness
harness.setup()
from django.db import models, connection
from django.db.models import Count, F, Sum
from django.test.utils import CaptureQueriesContext


class Author(models.Model):
    name = models.CharField(max_length=10)

    class Meta:
        app_label = 'probe'
        ordering = ['name']


class Article(models.Model):
    author = models.ForeignKey(Author, models.CASCADE)
    headline = models.CharField(max_length=10)
    pages = models.IntegerField()

    class Meta:
        app_label = 'probe'
        ordering = ['-pages', 'headline']


harness.create(Author, Article)
a1 = Author.objects.create(name='a')
a2 = Author.objects.create(name='b')
for i, (a, h, p) in enumerate([(a1, 'x', 1), (a1, 'y', 2), (a1, 'z', 3), (a2, 'x', 4), (a2, 'y', 5), (a2, 'w', 6)]):
    Article.objects.create(author=a, headline=h, pages=p)

cases = {
    'issue: values(author).annotate(Count) (Meta.ordering)': lambda: Article.objects.values('author').annotate(c=Count('id')),
    'explicit order_by(headline)': lambda: Article.objects.values('author').annotate(c=Count('id')).order_by('headline'),
    'explicit order_by(F(pages).desc())': lambda: Article.objects.values('author').annotate(c=Count('id')).order_by(F('pages').desc()),
    'explicit order_by(author) related Meta.ordering': lambda: Article.objects.values('author').annotate(c=Count('id')).order_by('author'),
    'order_by() cleared': lambda: Article.objects.values('author').annotate(c=Count('id')).order_by(),
    'having': lambda: Article.objects.values('author').annotate(c=Count('id')).filter(c__gt=1),
    'Article.annotate(Count(author)) group by pk': lambda: Article.objects.annotate(n=Count('author')).values_list('id', 'n'),
}
for name, qf in cases.items():
    qs = qf()
    with CaptureQueriesContext(connection) as ctx:
        rows = list(qs)
    sql = ctx.captured_queries[0]['sql']
    gb = sql.split('GROUP BY')[1].split('ORDER BY')[0].split('HAVING')[0].strip() if 'GROUP BY' in sql else ''
    print(f'{name}: rows={len(rows)} {rows} | GROUP BY {gb}')
