import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={})
django.setup()

from django.db import models
from django.db.migrations import operations as op
from django.db.migrations.optimizer import MigrationOptimizer

U, I = op.AlterUniqueTogether, op.AlterIndexTogether


def show(label, ops):
    out = MigrationOptimizer().optimize(ops, "app")
    print("%-28s -> %s" % (label, [(o.__class__.__name__, o.name, sorted(getattr(o, "option_value", None) or [])) for o in out]))


show("issue", [U("m", set()), I("m", set()), U("m", {("c",)}), I("m", {("c",)})])
show("U I U", [U("m", set()), I("m", {("a",)}), U("m", {("b",)})])
show("I U I", [I("m", set()), U("m", {("a",)}), I("m", {("b",)})])
show("diff model", [U("m", set()), I("n", {("a",)}), U("m", {("b",)})])
show("mixed case name", [U("M", set()), I("m", {("a",)}), U("m", {("b",)})])
show("with AlterOrderWR", [U("m", set()), op.AlterOrderWithRespectTo("m", "c"), U("m", {("b",)})])
show("RenameField between", [U("m", {("a",)}), op.RenameField("m", "a", "b"), U("m", {("b",)})])
show("create+U+I", [op.CreateModel("m", [("id", models.AutoField(primary_key=True)), ("c", models.IntegerField())]),
                    U("m", {("c",)}), I("m", {("c",)})])
show("U I DeleteModel", [U("m", {("c",)}), I("m", {("c",)}), op.DeleteModel("m")])
show("U(m) I(m) RemoveField", [U("m", set()), I("m", {("c",)}), op.RemoveField("m", "c")])
for a, b in ((U, I), (I, U), (U, U)):
    print(a.__name__, b.__name__, "reduce ->", a("m", set()).reduce(b("m", set()), "app"), "| other way", b("m", set()).reduce(a("m", set()), "app"))
