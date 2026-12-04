import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.core.exceptions import EmptyResultSet
from django.db import DatabaseError, connection, models
from django.db.models import (
    BooleanField,
    Case,
    Count,
    ExpressionWrapper,
    F,
    IntegerField,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
    When,
)


class Item(models.Model):
    integer = models.IntegerField()
    name = models.CharField(max_length=10)

    class Meta:
        app_label = "auth"


with connection.schema_editor() as ed:
    ed.create_model(Item)
for i, n in [(1, "a"), (2, "b"), (3, "c"), (2, "d")]:
    Item.objects.create(integer=i, name=n)

empty_sub = Subquery(Item.objects.filter(pk__in=[]).values("integer")[:1])


def run(label, fn):
    try:
        print(label, "->", fn())
    except (EmptyResultSet, DatabaseError, TypeError, ValueError) as e:
        print(label, "-> EXC", type(e).__name__, e)


def vals(qs, f):
    return list(qs.order_by("pk").values_list(f, flat=True))


print("== issue and match-all shapes")
run("M1 issue: ~Q(pk__in=[]) True/False order_by('-a')", lambda: vals(Item.objects.annotate(a=Case(When(~Q(pk__in=[]), then=Value(True)), default=Value(False), output_field=BooleanField())).order_by("-a"), "a"))
run("M2 match-all after subset When", lambda: vals(Item.objects.annotate(a=Case(When(integer=1, then=Value("one")), When(~Q(pk__in=[]), then=Value("rest")), default=Value("d"))), "a"))
run("M3 match-all group by: values(a).annotate(Count)", lambda: sorted(Item.objects.annotate(a=Case(When(~Q(pk__in=[]), then=Value(1)), default=Value(0))).values("a").annotate(c=Count("id")).values_list("a", "c")))
run("M4 match-all then=F('integer') group by", lambda: sorted(Item.objects.annotate(a=Case(When(~Q(pk__in=[]), then=F("integer")), default=Value(0))).values("a").annotate(c=Count("id")).values_list("a", "c")))
run("M5 filter on match-all Case", lambda: Item.objects.filter(integer=Case(When(~Q(pk__in=[]), then=Value(2)), default=Value(0))).count())
run("M6 update with match-all Case", lambda: (Item.objects.update(integer=Case(When(~Q(pk__in=[]), then=F("integer") + 0), default=Value(0))), vals(Item.objects, "integer")))
run("M7 match-all then aggregate Sum", lambda: Item.objects.aggregate(s=Sum(Case(When(~Q(pk__in=[]), then=F("integer")), default=Value(0))))["s"])
run("M8 match-all inside correlated subquery", lambda: vals(Item.objects.annotate(x=Subquery(Item.objects.filter(pk=OuterRef("pk")).annotate(y=Case(When(~Q(pk__in=[]), then=F("integer") * 10), default=Value(0))).values("y")[:1])), "x"))
run("M9 ~Q(pk__in=[]) | Q(integer=1) and nested Case", lambda: vals(Item.objects.annotate(a=Case(When(~Q(pk__in=[]) | Q(integer=1), then=Case(When(~Q(pk__in=[]), then=Value(7)), default=Value(8))), default=Value(0))), "a"))
run("M10 order_by Case expression directly", lambda: list(Item.objects.order_by(Case(When(~Q(pk__in=[]), then=F("integer")), default=Value(0)).desc(), "pk").values_list("pk", flat=True)))
print("== THEN value raising EmptyResultSet (reviewer haiku-high / tests-haiku)")
run("E1 reviewer: When(Q(name='a'), then=ExpressionWrapper(Q(pk__in=[]))), When(Q(name='a'), then=1), default=3", lambda: vals(Item.objects.annotate(a=Case(When(Q(name="a"), then=ExpressionWrapper(Q(pk__in=[]), output_field=BooleanField())), When(Q(name="a"), then=Value(1)), default=Value(3), output_field=IntegerField())), "a"))
run("E2 When(integer=1, then=empty Subquery), no default -> expect all None", lambda: vals(Item.objects.annotate(a=Case(When(integer=1, then=empty_sub))), "a"))
run("E3 When(integer=999 matches nothing, then=empty Subquery), default=F('integer') -> expect integers", lambda: vals(Item.objects.annotate(a=Case(When(integer=999, then=empty_sub), default=F("integer"))), "a"))
run("E4 match-all When then=empty Subquery, default=None -> expect all None", lambda: vals(Item.objects.annotate(a=Case(When(~Q(pk__in=[]), then=empty_sub), default=Value(None), output_field=IntegerField())), "a"))
run("E5 filter(integer__gte=Case(When(integer=999, then=empty Subquery), default=Value(2))) -> expect 3 rows", lambda: Item.objects.filter(integer__gte=Case(When(integer=999, then=empty_sub), default=Value(2))).count())
run("E6 order_by Case(When(integer=999, then=empty Subquery), default=F('integer')) -> expect [1,2,4,3] by integer", lambda: list(Item.objects.order_by(Case(When(integer=999, then=empty_sub), default=F("integer")), "pk").values_list("pk", flat=True)))
run("E7 When(integer=1, then=empty Subquery), default=F('integer') -> correct [None,2,3,2]", lambda: vals(Item.objects.annotate(a=Case(When(integer=1, then=empty_sub), default=F("integer"))), "a"))
