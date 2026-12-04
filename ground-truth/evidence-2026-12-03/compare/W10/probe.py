import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["cmpapp"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

import copy

from django import forms
from django.db import connection, models

from cmpapp.models import Base, Child, Plain

f = models.CharField(max_length=200)
d = {f: 1}


class Book(models.Model):
    title = f

    class Meta:
        app_label = "cmpapp"


print("issue: f in d ->", f in d)
print("Child field order ->", [x.name for x in Child._meta.fields])
print("Plain field order ->", [x.name for x in Plain._meta.fields])


class ChildForm(forms.ModelForm):
    class Meta:
        model = Child
        fields = "__all__"


print("ModelForm(Child) field order ->", list(ChildForm().fields))
with connection.schema_editor(collect_sql=True) as se:
    se.create_model(Child)
print("CREATE TABLE Child ->", se.collected_sql[0])
print("SELECT Child ->", str(Child.objects.all().query))
g = Plain._meta.get_field("a")
c = copy.copy(g)
dc = copy.deepcopy(g)
print("copy(field) == field ->", c == g, "| hash equal ->", hash(c) == hash(g), "| in {field} ->", c in {g})
print("deepcopy(field) == field ->", dc == g, "| lt order a<b ->", dc < Plain._meta.get_field("b"))
