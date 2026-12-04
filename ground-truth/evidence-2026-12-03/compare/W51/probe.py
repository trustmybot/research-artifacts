import django, datetime
from decimal import Decimal
from django.conf import settings
settings.configure(INSTALLED_APPS=["annotations", "w51app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.db.models import Value
from annotations.models import *
from w51app.models import Parent, Child
with connection.schema_editor() as se:
    for m in (Author, Publisher, Book, Parent, Child):
        se.create_model(m)
a = Author.objects.create(name="a", age=30)
p1 = Publisher.objects.create(name="P1", num_awards=1); p2 = Publisher.objects.create(name="P2", num_awards=2)
for i, (p, pages) in enumerate([(p1, 500), (p2, 100)]):
    Book.objects.create(isbn=str(i), name="b%d" % i, pages=pages, rating=4.0, price=Decimal("1"), contact=a, publisher=p, pubdate=datetime.date(2020, 1, 1))
def show(label, f):
    try:
        print(label, "->", f())
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
long = lambda: Book.objects.filter(pages__gt=400)
show("1 issue annotate+alias in book__in", lambda: list(Publisher.objects.filter(book__in=long().annotate(x=Value(1)).alias(y=Value(1))).values_list("name", flat=True)))
show("2 annotate only in book__in", lambda: list(Publisher.objects.filter(book__in=long().annotate(x=Value(1))).values_list("name", flat=True)))
show("3 exact FK = annotated qs[:1]", lambda: list(Book.objects.filter(publisher=Publisher.objects.filter(name="P1").annotate(x=Value(1))[:1]).values_list("name", flat=True)))
show("4 pk__in annotate only", lambda: list(Book.objects.filter(pk__in=long().annotate(x=Value(1))).values_list("name", flat=True)))
show("5 publisher__in=Author qs annotated (wrong model)", lambda: list(Book.objects.filter(publisher__in=Author.objects.annotate(x=Value(1))).values_list("name", flat=True)))
show("6 publisher__in=Author qs plain (wrong model)", lambda: list(Book.objects.filter(publisher__in=Author.objects.all()).values_list("name", flat=True)))
show("7 pk__in annotate+alias", lambda: list(Book.objects.filter(pk__in=long().annotate(x=Value(1)).alias(y=Value(1))).values_list("name", flat=True)))
Parent.objects.create(code="x"); pz = Parent.objects.create(code="z")
Child.objects.create(parent=pz)
show("8 to_field FK parent__in annotate+alias", lambda: list(Child.objects.filter(parent__in=Parent.objects.filter(code="z").annotate(x=Value(1)).alias(y=Value(1))).values_list("parent_id", flat=True)))
show("9 Author pk__in Book.values('contact').alias()", lambda: list(Author.objects.filter(pk__in=Book.objects.filter(pages__lt=400).values("contact").alias(y=Value(1))).values_list("name", flat=True)))
