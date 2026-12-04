import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django.db import migrations, models
from django.db.migrations.optimizer import MigrationOptimizer
from django.db.migrations.state import ModelState, ProjectState


def base_state(existing):
    st = ProjectState()
    st.add_model(ModelState("app", "Pony", [("id", models.AutoField(primary_key=True)), ("weight", models.IntegerField()), ("height", models.IntegerField())], {"indexes": [models.Index(fields=["height"], name=n) for n in existing]}))
    st.add_model(ModelState("app", "Rider", [("id", models.AutoField(primary_key=True)), ("weight", models.IntegerField())], {"indexes": []}))
    return st


def final_indexes(ops, existing):
    st = base_state(existing)
    for op in ops:
        op.state_forwards("app", st)
    return {m: sorted(i.name for i in st.models["app", m].options["indexes"]) for m in ("pony", "rider")}


def show(label, ops, existing=()):
    opt = MigrationOptimizer().optimize(ops, "app")
    print(label)
    print("   optimized ops:", [o.describe() for o in opt])
    print("   final state, original ops :", final_indexes(ops, existing))
    print("   final state, optimized ops:", final_indexes(opt, existing))


show("P1 SWE-ABS shape: AddIndex Idx_Pony_Weight + RemoveIndex idx_pony_weight, Pony already has idx_pony_weight",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="Idx_Pony_Weight")), migrations.RemoveIndex("Pony", "idx_pony_weight")],
     existing=["idx_pony_weight"])
show("P2 reviewer tests-haiku: AddIndex Foo + RemoveIndex foo, state has foo",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="Foo")), migrations.RemoveIndex("Pony", "foo")],
     existing=["foo"])
show("P3 exact names: AddIndex idx + RemoveIndex idx (the issue)",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="idx")), migrations.RemoveIndex("Pony", "idx")])
show("P4 model name differs only by case: AddIndex('Pony', idx) + RemoveIndex('pony', idx)",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="idx")), migrations.RemoveIndex("pony", "idx")])
show("P5 different model, same index name: AddIndex('Pony', idx) + RemoveIndex('Rider', idx), Rider has no idx",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="idx")), migrations.RemoveIndex("Rider", "idx")])
show("P6 AddIndex, unrelated AddField on Rider, RemoveIndex",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="idx")), migrations.AddField("Rider", "age", models.IntegerField(default=0)), migrations.RemoveIndex("Pony", "idx")])
show("P7 AddIndex, RenameIndex in between, RemoveIndex old name",
     [migrations.AddIndex("Pony", models.Index(fields=["weight"], name="idx")), migrations.RenameIndex("Pony", new_name="idx2", old_name="idx"), migrations.RemoveIndex("Pony", "idx")])
