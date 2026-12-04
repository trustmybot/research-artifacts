import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=[],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

from django.db import connection, models
from django.db.migrations import Migration
from django.db.migrations.operations import CreateModel, RenameModel
from django.db.migrations.state import ModelState, ProjectState
from django.test.utils import CaptureQueriesContext


def apply(state, ops):
    m = Migration("m", "app")
    m.operations = ops
    with connection.schema_editor() as se:
        return m.apply(state, se)


def tables():
    return sorted(connection.introspection.table_names())


def fk_target(table, col):
    with connection.cursor() as c:
        c.execute("SELECT sql FROM sqlite_master WHERE name = %s", [table])
        return c.fetchone()[0]


# Case 1: Migration.apply, explicit db_table kept across rename (the issue).
state = apply(ProjectState(), [
    CreateModel("Foo", [("id", models.AutoField(primary_key=True))], options={"db_table": "foo_table"}),
    CreateModel("Ref", [("id", models.AutoField(primary_key=True)), ("foo", models.ForeignKey("Foo", models.CASCADE))]),
])
with CaptureQueriesContext(connection) as ctx:
    state = apply(state, [RenameModel("Foo", "Bar")])
print("case1 RenameModel db_table=foo_table: queries", len(ctx.captured_queries), "tables", tables())

# Case 2: hand-built states whose db_table differs only in letter case.
with connection.schema_editor() as se:
    for t in ("app_ref",):
        se.execute('DROP TABLE IF EXISTS "%s"' % t)
    se.execute('DROP TABLE IF EXISTS "foo_table"')
from_state = ProjectState()
from_state.add_model(ModelState("app", "Foo", [("id", models.AutoField(primary_key=True))], {"db_table": "CaseTbl"}))
from_state.add_model(ModelState("app", "Ref", [("id", models.AutoField(primary_key=True)), ("foo", models.ForeignKey("app.Foo", models.CASCADE))]))
to_state = ProjectState()
to_state.add_model(ModelState("app", "Bar", [("id", models.AutoField(primary_key=True))], {"db_table": "casetbl"}))
to_state.add_model(ModelState("app", "Ref", [("id", models.AutoField(primary_key=True)), ("foo", models.ForeignKey("app.Bar", models.CASCADE))]))
with connection.schema_editor() as se:
    se.create_model(from_state.apps.get_model("app", "Foo"))
    se.create_model(from_state.apps.get_model("app", "Ref"))
op = RenameModel("Foo", "Bar")
with CaptureQueriesContext(connection) as ctx:
    with connection.schema_editor() as se:
        op.database_forwards("app", se, from_state, to_state)
for q in ctx.captured_queries:
    print("   ", q["sql"][:160])
print("case2db_table 'CaseTbl'->'casetbl': queries", len(ctx.captured_queries), "tables", tables(),
      "app_ref.foo_id ->", fk_target("app_ref", "foo_id"))
