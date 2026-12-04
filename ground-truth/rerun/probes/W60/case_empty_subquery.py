import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()

from django.db import connection, models
from django.db.models import Case, F, Subquery, Value, When


class Item(models.Model):
    integer = models.IntegerField()
    name = models.CharField(max_length=10)

    class Meta:
        app_label = "probe"


with connection.schema_editor() as editor:
    editor.create_model(Item)
for integer, name in [(1, "a"), (2, "b"), (3, "c"), (2, "d")]:
    Item.objects.create(integer=integer, name=name)

empty = Subquery(Item.objects.filter(pk__in=[]).values("integer")[:1])


def annotated(case):
    return list(Item.objects.annotate(a=case).order_by("pk").values_list("a", flat=True))


CASES = [
    ("When matches no row, result is an empty subquery, default is the integer column", lambda: annotated(Case(When(integer=999, then=empty), default=F("integer")))),
    ("When matches one row, result is an empty subquery, no default", lambda: annotated(Case(When(integer=1, then=empty)))),
    ("rows with integer >= Case(When matches no row, empty subquery; default 2)", lambda: Item.objects.filter(integer__gte=Case(When(integer=999, then=empty), default=Value(2))).count()),
]
for label, build in CASES:
    try:
        print("RESULT %s: %s" % (label, build()))
    except Exception as error:
        print("RESULT %s: %s" % (label, type(error).__name__))
