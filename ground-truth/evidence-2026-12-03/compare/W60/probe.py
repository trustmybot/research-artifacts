import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["w60app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.db.models import Case, When, Value, Q, BooleanField, Exists, IntegerField
from w60app.models import Item
with connection.schema_editor() as se:
    se.create_model(Item)
Item.objects.create(n=1); Item.objects.create(n=2)
def show(label, qsf):
    try:
        qs = qsf()
        print(label, "-> rows", list(qs), "| sql:", str(qs.query).split(" FROM")[0])
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
show("1 issue", lambda: Item.objects.annotate(a=Case(When(~Q(pk__in=[]), then=Value(True)), default=Value(False), output_field=BooleanField())).order_by("-a").values_list("pk", "a"))
show("2 match-all second", lambda: Item.objects.annotate(a=Case(When(n=1, then=Value(10)), When(~Q(pk__in=[]), then=Value(20)), default=Value(30))).order_by("pk").values_list("pk", "a"))
show("3 default Exists(none())", lambda: Item.objects.annotate(a=Case(When(~Q(pk__in=[]), then=Value(True)), default=Exists(Item.objects.none()), output_field=BooleanField())).order_by("pk").values_list("pk", "a"))
show("4 filter with Case default Exists(none())", lambda: Item.objects.filter(Case(When(~Q(pk__in=[]), then=Value(True)), default=Exists(Item.objects.none()), output_field=BooleanField())).values_list("pk", flat=True))
class MyWhen(When):
    template = "WHEN /*mywhen*/ %(condition)s THEN %(result)s"
show("5 When subclass template", lambda: Item.objects.annotate(a=Case(MyWhen(n=1, then=Value(10)), default=Value(30))).order_by("pk").values_list("pk", "a"))
