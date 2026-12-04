import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[])
django.setup()

from django.db import models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ModelState, ProjectState


class AlwaysRename(MigrationQuestioner):
    def ask_rename(self, model_name, old_name, new_name, field_instance):
        return True


def operations(target):
    author = ModelState("testapp", "Author", [("id", models.AutoField(primary_key=True))])
    before = ProjectState()
    before.add_model(author)
    before.add_model(ModelState("testapp", "Book", [
        ("id", models.AutoField(primary_key=True)),
        ("author", models.ForeignKey(target, models.CASCADE)),
    ]))
    after = ProjectState()
    after.add_model(author.clone())
    after.add_model(ModelState("testapp", "Book", [
        ("id", models.AutoField(primary_key=True)),
        ("writer", models.ForeignKey(target, models.CASCADE, db_column="author_id")),
    ]))
    changes = MigrationAutodetector(before, after, AlwaysRename())._detect_changes()
    return [type(operation).__name__ for migration in changes.get("testapp", []) for operation in migration.operations]


for target in ("testapp.Author", "testapp.author"):
    try:
        print("RESULT rename foreign key, state says to=%r: %s" % (target, operations(target)))
    except Exception as error:
        print("RESULT rename foreign key, state says to=%r: %s" % (target, type(error).__name__))
