import sys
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
from django.test.utils import CaptureQueriesContext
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


def mkdata(db):
    m = Master.objects.using(db).create(name="m")
    p = Parent.objects.using(db).create(name="p")
    t1 = TagNN.objects.using(db).create(name="a", master=m)
    t2 = TagNull.objects.using(db).create(name="b", master=m)
    t3 = TagNull.objects.using(db).create(name="c", master=None)
    a1 = TagActive.objects.using(db).create(name="on", master=m, active=True)
    a2 = TagActive.objects.using(db).create(name="off", master=m, active=False)
    pl = PlainTag.objects.using(db).create(name="pl", master=m)
    nk = NKTag.objects.using(db).create(name="nk", master=m)
    p.nn.add(t1); p.nl.add(t2, t3); p.act.add(a1, a2); p.plain.add(pl); p.nk.add(nk)
    return p

p = mkdata("default")
for fmt in ("python", "xml", "json"):
    run("serialize %s" % fmt, lambda: serializers.serialize(fmt, [p]) if fmt != "python" else serializers.serialize(fmt, [p])[0]["fields"])
run("natural keys python", lambda: serializers.serialize("python", [p], use_natural_foreign_keys=True)[0]["fields"])
run("natural keys xml", lambda: serializers.serialize("xml", [p], use_natural_foreign_keys=True))

with CaptureQueriesContext(connections["default"]) as ctx:
    serializers.serialize("python", [p])
for q in ctx.captured_queries:
    print("SQL:", q["sql"])
print("query count:", len(ctx.captured_queries))

# instance on another database: create decoy on default
Master.objects.using("other").create(name="pad")
po = mkdata("other")
po = Parent.objects.using("other").get(pk=po.pk)
run("other-db python", lambda: serializers.serialize("python", [po])[0]["fields"])

# round trip via json
data = serializers.serialize("json", [p])
run("roundtrip deserialize", lambda: [ (o.object.pk, o.m2m_data) for o in serializers.deserialize("json", data)])
