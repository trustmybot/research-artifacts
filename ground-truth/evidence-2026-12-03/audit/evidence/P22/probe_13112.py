import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes"],
)
django.setup()

from django.apps.registry import Apps
from django.db import models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ModelState, ProjectState


def show(label, fn):
    try:
        print(label, "->", repr(fn()))
    except Exception as e:
        print(label, "-> EXC", type(e).__name__, e)


for ref in ["auth.Permission", "DJ_RegLogin.Category", "Category", "MiXedCase.Sub.Author", "auth.permission"]:
    show("ForeignKey(%r).deconstruct()['to']" % ref, lambda: models.ForeignKey(ref, models.CASCADE).deconstruct()[3]["to"])
    show("OneToOneField(%r).deconstruct()['to']" % ref, lambda: models.OneToOneField(ref, models.CASCADE).deconstruct()[3]["to"])

new_apps = Apps()


class Category(models.Model):
    class Meta:
        app_label = "DJ_RegLogin"
        apps = new_apps


class Content(models.Model):
    category = models.ForeignKey(Category, models.CASCADE)

    class Meta:
        app_label = "DJ_RegLogin"
        apps = new_apps


show("class ref: Content.category to", lambda: Content._meta.get_field("category").deconstruct()[3]["to"])
ps = ProjectState()
ps.add_model(ModelState.from_model(Category))
ps.add_model(ModelState.from_model(Content))
show("issue: ProjectState.apps renders mixed-case app", lambda: sorted(m._meta.label for m in ps.apps.get_models()))


class Always(MigrationQuestioner):
    def ask_rename(self, model_name, old_name, new_name, field_instance):
        return True


def autodetect(before_to):
    """Existing migration state (as older/hand-written migrations write it) has FK to=before_to;
    the user renames the FK field from 'author' to 'writer'."""
    author = ModelState("testapp", "Author", [("id", models.AutoField(primary_key=True))])
    book_old = ModelState("testapp", "Book", [
        ("id", models.AutoField(primary_key=True)),
        ("author", models.ForeignKey(before_to, models.CASCADE)),
    ])
    book_new = ModelState("testapp", "Book", [
        ("id", models.AutoField(primary_key=True)),
        ("writer", models.ForeignKey(before_to, models.CASCADE, db_column="author_id")),
    ])
    before = ProjectState()
    before.add_model(author)
    before.add_model(book_old)
    after = ProjectState()
    after.add_model(author.clone())
    after.add_model(book_new)
    changes = MigrationAutodetector(before, after, Always({"ask_rename": True}))._detect_changes()
    return [type(op).__name__ for m in changes.get("testapp", []) for op in m.operations]


show("autodetector rename FK field, to='testapp.Author'", lambda: autodetect("testapp.Author"))
show("autodetector rename FK field, to='testapp.author'", lambda: autodetect("testapp.author"))
