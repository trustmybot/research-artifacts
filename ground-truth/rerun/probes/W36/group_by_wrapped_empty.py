import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()

from django.db import connection, models
from django.db.models import BooleanField, CharField, Count, Exists, ExpressionWrapper, Subquery, Sum


class Author(models.Model):
    name = models.CharField(max_length=10)
    num = models.IntegerField()

    class Meta:
        app_label = "probe"


class Book(models.Model):
    author = models.ForeignKey(Author, models.CASCADE)
    tag = models.CharField(max_length=10)

    class Meta:
        app_label = "probe"


with connection.schema_editor() as editor:
    editor.create_model(Author)
    editor.create_model(Book)
first = Author.objects.create(name="x", num=1)
Author.objects.create(name="y", num=2)
Book.objects.create(author=first, tag="t")

no_authors = Author.objects.filter(num__gt=100)
tag = Subquery(Book.objects.filter(tag="t").values("tag")[:1])
has_book = Exists(Book.objects.filter(tag="t"))
CASES = [
    ("wrapped subquery, no rows match", lambda: no_authors.annotate(e=ExpressionWrapper(tag, output_field=CharField())).values("e").annotate(s=Sum("num"), c=Count("pk"))),
    ("wrapped exists, no rows match", lambda: no_authors.annotate(e=ExpressionWrapper(has_book, output_field=BooleanField())).values("e").annotate(c=Count("pk"))),
    ("wrapped subquery, rows match", lambda: Author.objects.annotate(e=ExpressionWrapper(tag, output_field=CharField())).values("e").annotate(s=Sum("num"), c=Count("pk"))),
]
for name, build in CASES:
    try:
        print("RESULT %s: rows=%s" % (name, list(build())))
    except Exception as error:
        print("RESULT %s: %s" % (name, type(error).__name__))
