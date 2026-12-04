import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["w21app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.test.utils import CaptureQueriesContext
from w21app.models import *
with connection.schema_editor() as se:
    for m in (GrandBase, Base, OtherBase, Child):
        se.create_model(m)
def reset():
    for m in (Child, Base, GrandBase, OtherBase):
        m.objects.all().delete()
    OtherBase.objects.create(field_otherbase=100)
    OtherBase.objects.create(field_otherbase=101)
    GrandBase.objects.create(gb_field=500)
    c1 = Child.objects.create(field_base=0, field_otherbase=0)
    c2 = Child.objects.create(field_base=1, field_otherbase=1)
    return c1, c2
def state():
    return ("OtherBase", sorted(OtherBase.objects.values_list("field_otherbase", flat=True)),
            "GrandBase", sorted(GrandBase.objects.values_list("gb_field", flat=True)),
            "Child", list(Child.objects.order_by("pk").values_list("field_otherbase", "gb_field")))
def run(label, f):
    c1, c2 = reset()
    try:
        with CaptureQueriesContext(connection) as ctx:
            n = f(c1, c2)
        print(label, "-> rows", n, "queries", len(ctx), state())
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
run("A Child.update(field_otherbase=55)", lambda c1, c2: Child.objects.update(field_otherbase=55))
run("B Child.filter(pk=c1).update(gb_field=9)", lambda c1, c2: Child.objects.filter(pk=c1.pk).update(gb_field=9))
run("C Child.update(field_otherbase=55, gb_field=9, field_base=3)", lambda c1, c2: Child.objects.update(field_otherbase=55, gb_field=9, field_base=3))
run("D Child.filter(pk=-1).update(gb_field=9)", lambda c1, c2: Child.objects.filter(pk=-1).update(gb_field=9))
run("E Base.update(gb_field=7)", lambda c1, c2: Base.objects.update(gb_field=7))
