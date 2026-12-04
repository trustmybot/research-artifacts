import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["django.contrib.contenttypes", "filtered_relation"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.db.models import Q, F, FilteredRelation, Case, When
from django.contrib.contenttypes.models import ContentType
from filtered_relation.models import *
with connection.schema_editor() as se:
    se.create_model(ContentType)
    for m in (Author, Editor, Book, Borrower, Reservation):
        se.create_model(m)
e1 = Editor.objects.create(name="E1"); e2 = Editor.objects.create(name="E2")
jane = Author.objects.create(name="Jane"); bob = Author.objects.create(name="Bob")
bz = Book.objects.create(title="Zone", author=jane, editor=e1, state="reserved")
ba = Book.objects.create(title="All", author=jane, editor=e2, state="available")
bb = Book.objects.create(title="BobAll", author=bob, editor=e1, state="available")
br = Borrower.objects.create(name="br")
Reservation.objects.create(borrower=br, book=ba, state="new")
Reservation.objects.create(borrower=br, book=bz, state="stopped")
def show(label, qs):
    try:
        rows = sorted(map(str, qs))
        print(label, "| joins:", str(qs.query).count("JOIN"), "| rows:", rows)
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
show("1 two FR on book", Author.objects.annotate(
    bz=FilteredRelation("book", condition=Q(book__title="Zone")),
    ball=FilteredRelation("book", condition=Q(book__state="available")),
).filter(name="Jane").values_list("bz__title", "ball__title"))
show("2 FR on author then plain author__name filter", Book.objects.annotate(
    a=FilteredRelation("author", condition=Q(author__name="Jane")),
).filter(a__isnull=True).filter(author__name="Bob").values_list("title", "a__name"))
show("3 plain filter then FR", Book.objects.filter(author__name="Bob").annotate(
    a=FilteredRelation("author", condition=Q(author__name="Jane")),
).values_list("title", "a__name"))
show("4 FR condition through editor", Author.objects.annotate(
    b=FilteredRelation("book", condition=Q(book__editor__name="E1")),
).values_list("name", "b__title"))
show("5 two nested FR book__reservation", Author.objects.annotate(
    rn=FilteredRelation("book__reservation", condition=Q(book__reservation__state="new")),
    rs=FilteredRelation("book__reservation", condition=Q(book__reservation__state="stopped")),
).filter(name="Jane").filter(Q(rn__isnull=False) | Q(rs__isnull=False)).values_list("rn__state", "rs__state"))
show("6 FR then values on plain book__title same filter call", Author.objects.annotate(
    b=FilteredRelation("book", condition=Q(book__title="Zone")),
).filter(b__isnull=False, book__title="All").values_list("name", "b__title"))
show("7 two FR on book, one referencing editor", Author.objects.annotate(
    b1=FilteredRelation("book", condition=Q(book__editor__name="E1")),
    b2=FilteredRelation("book", condition=Q(book__editor__name="E2")),
).filter(name="Jane").values_list("b1__title", "b2__title"))
