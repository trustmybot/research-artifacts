import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth", "w11app"],
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()
from django.core.management import call_command
from django.forms.models import inlineformset_factory

from w11app.models import AutoChild, AutoParent

call_command("migrate", run_syncdb=True, verbosity=0)
FormSet = inlineformset_factory(AutoParent, AutoChild, fields="__all__")
parent = AutoParent(id=42, name="explicit pk")
data = {
    "autochild_set-TOTAL_FORMS": "1", "autochild_set-INITIAL_FORMS": "0",
    "autochild_set-MIN_NUM_FORMS": "0", "autochild_set-MAX_NUM_FORMS": "1000",
    "autochild_set-0-name": "kid",
}
fs = FormSet(data, instance=parent)
print("parent.pk after building bound formset:", parent.pk)
print("is_valid:", fs.is_valid(), fs.errors)
parent.save()
fs.save()
print("saved parent pks:", list(AutoParent.objects.values_list("pk", flat=True)),
      "child parent_ids:", list(AutoChild.objects.values_list("parent_id", flat=True)))
fs_u = FormSet(instance=AutoParent(id=7, name="unbound"))
print("unbound explicit-pk parent: initial =", fs_u.forms[0].fields["parent"].initial, "instance.pk =", fs_u.instance.pk)
