import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=[],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

from django.db import DatabaseError, connection, models
from django.db.migrations import Migration
from django.db.migrations.operations import AddField, CreateModel
from django.db.migrations.state import ProjectState
from django.test.utils import CaptureQueriesContext


def apply(state, ops):
    m = Migration("m", "app")
    m.operations = ops
    with connection.schema_editor() as se:
        return m.apply(state, se)


base_state = apply(ProjectState(), [
    CreateModel("Target", [("id", models.AutoField(primary_key=True))]),
    CreateModel("Host", [("id", models.AutoField(primary_key=True))]),
])
with connection.cursor() as c:
    c.execute('INSERT INTO "app_target" ("id") VALUES (1)')
    c.execute('INSERT INTO "app_host" ("id") VALUES (1)')

cases = [
    ("OneToOneField(null=True)", lambda: models.OneToOneField("Target", models.SET_NULL, null=True, blank=True)),
    ("ForeignKey(null=True, unique=True)", lambda: models.ForeignKey("Target", models.SET_NULL, null=True, unique=True)),
    ("CharField(null=True, unique=True)", lambda: models.CharField(max_length=10, null=True, unique=True)),
    ("IntegerField(null=True, unique=True)", lambda: models.IntegerField(null=True, unique=True)),
    ("IntegerField(null=True)", lambda: models.IntegerField(null=True)),
]
for i, (label, mk) in enumerate(cases):
    name = "f%d" % i
    with CaptureQueriesContext(connection) as ctx:
        try:
            base_state = apply(base_state, [AddField("Host", name, mk())])
            outcome = "ok"
        except DatabaseError as e:
            outcome = "EXC %s: %s" % (type(e).__name__, e)
    remade = any("new__app_host" in q["sql"] for q in ctx.captured_queries)
    print("%-38s -> %s | queries=%d remake=%s" % (label, outcome, len(ctx.captured_queries), remade))
    if outcome == "ok":
        with connection.cursor() as c:
            constraints = connection.introspection.get_constraints(c, "app_host")
        uniq = [k for k, v in constraints.items() if v["unique"] and v["columns"] == [mk().get_attname_column()[1] if False else (name + "_id" if isinstance(mk(), models.ForeignKey) else name)]]
        print("    unique constraint on column:", bool(uniq))
