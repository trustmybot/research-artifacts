import django
from django.conf import settings
settings.configure()
django.setup()
from django.db import models
from django.db.migrations import operations as ops
from django.db.migrations.optimizer import MigrationOptimizer
def run(label, operations):
    out = MigrationOptimizer().optimize(operations, "app")
    print(label, "->", [o.describe() for o in out])
idx = lambda n: models.Index(fields=["weight"], name=n)
run("1 same model same name", [ops.AddIndex("Pony", idx("idx_a")), ops.RemoveIndex("Pony", "idx_a")])
run("2 different model same name", [ops.AddIndex("Pony", idx("idx_a")), ops.RemoveIndex("Rider", "idx_a")])
run("3 same model, name case differs", [ops.AddIndex("Pony", idx("idx_a")), ops.RemoveIndex("Pony", "IDX_A")])
run("4 model name case differs", [ops.AddIndex("Pony", idx("idx_a")), ops.RemoveIndex("pony", "idx_a")])
