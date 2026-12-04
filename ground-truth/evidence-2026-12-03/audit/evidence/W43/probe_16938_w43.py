import django
from django.conf import settings

settings.configure(
    DATABASES={
        "default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"},
        "other": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"},
    },
    INSTALLED_APPS=["p05app"],
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
    USE_TZ=False,
)
django.setup()
from django.core import serializers
from django.db import connections
from p05app.models import *

for alias in ("default", "other"):
    with connections[alias].schema_editor() as ed:
        for m in (Master, TagNN, TagNull, TagActive, PlainTag, NKTag, Parent):
            ed.create_model(m)


def run(label, fn):
    try:
        out = fn()
    except Exception as e:
        out = "EXC %s: %s" % (type(e).__name__, e)
    print("%s -> %s" % (label, out))


# 1. default manager filters active=True; one related tag is inactive
m = Master.objects.create(name="m")
p = Parent.objects.create(name="p")
on = TagActive.objects.create(name="on", master=m, active=True)
off = TagActive.objects.create(name="off", master=m, active=False)
p.act.add(on, off)
print("related manager p.act.all() pks:", [t.pk for t in p.act.all()])
run("1 python act (filtering default manager)", lambda: serializers.serialize("python", [p])[0]["fields"]["act"])
run("1 xml act", lambda: serializers.serialize("xml", [p], fields=["act"]))
run("1 natural-key branch python act", lambda: serializers.serialize("python", [p], use_natural_foreign_keys=True)[0]["fields"]["act"])

# 2. instance on the 'other' database, nothing related on default
for i in range(5):
    PlainTag.objects.using("other").create(name="pad%d" % i, master=Master.objects.using("other").create(name="x"))
po = Parent.objects.using("other").create(name="po-other")
Parent.objects.using("other").create(name="pad")
po = Parent.objects.using("other").create(name="po2-other")
t_other = PlainTag.objects.using("other").create(name="t-other", master=Master.objects.using("other").create(name="y"))
po.plain.add(t_other)
po = Parent.objects.using("other").get(pk=po.pk)
print("other-db parent pk", po.pk, "related manager pks:", [t.pk for t in po.plain.all()], "db:", po._state.db)
run("2 python plain (instance on other db)", lambda: serializers.serialize("python", [po])[0]["fields"]["plain"])
run("2 xml plain (instance on other db)", lambda: serializers.serialize("xml", [po], fields=["plain"]))
