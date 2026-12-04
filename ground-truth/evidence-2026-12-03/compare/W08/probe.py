import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["cmpapp"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

from django.apps import apps
from django.db import connection
from django.db.models import Q
from django.test.utils import CaptureQueriesContext

from cmpapp.models import Bar, Baz, Foo, Qux

with connection.schema_editor() as se:
    for m in apps.get_app_config("cmpapp").get_models():
        se.create_model(m)

qux = Qux.objects.create()
other_qux = Qux.objects.create()
baz = Baz.objects.create()
qux.bazes.add(baz)
f1 = Foo.objects.create(qux=qux)
f2 = Foo.objects.create(qux=other_qux)
f3 = Foo.objects.create(qux=other_qux)
Bar.objects.create(foo=f2, another_foo=f1, baz=baz)
Bar.objects.create(foo=f1, another_foo=f3, baz=baz)


def run(label, fn):
    try:
        print(label, "->", fn())
    except Exception as e:
        print(label, "-> EXC", type(e).__name__, e)


def make():
    qs1 = qux.foos.all()
    qs2 = Foo.objects.filter(
        Q(bars__baz__in=qux.bazes.all()) | Q(other_bars__baz__in=qux.bazes.all())
    )
    return qs1, qs2


qs1, qs2 = make()
run("qs2|qs1 ids", lambda: sorted(f.pk for f in (qs2 | qs1)))
qs1, qs2 = make()
before = str(qs2.query)
run("qs1|qs2 ids", lambda: sorted(f.pk for f in (qs1 | qs2)))
after = str(qs2.query)
print("qs2 SQL changed by qs1|qs2:", before != after)
print("qs2 aliases after:", list(qs2.query.alias_map))
print("qs2 alias_prefix after:", qs2.query.alias_prefix)
run("qs2 ids after combine", lambda: sorted(f.pk for f in qs2))
qs1, qs2 = make()
run("qs1|qs2 SQL", lambda: str((qs1 | qs2).query))
qs1, qs2 = make()
run("qs1&qs2 ids", lambda: sorted(f.pk for f in (qs1 & qs2)))
qs1, qs2 = make()
with CaptureQueriesContext(connection) as ctx:
    run("qs1|qs2 count", lambda: (qs1 | qs2).count())
print("queries", len(ctx.captured_queries))

from django.db.models.sql.query import Query
calls = {"n": 0}
orig = Query.change_aliases


def counted(self, change_map):
    calls["n"] += 1
    return orig(self, change_map)


Query.change_aliases = counted
for label, pair in (("qs2|qs1", lambda a, b: b | a), ("qs1|qs2", lambda a, b: a | b)):
    qs1, qs2 = make()
    calls["n"] = 0
    run(label + " change_aliases calls", lambda: (pair(qs1, qs2).query is not None, calls["n"]))
