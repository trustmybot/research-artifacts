import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth", "probeapp"],
)
django.setup()

from django import forms
from django.db import connection
from django.db.models import Count, Q
from django.test.utils import CaptureQueriesContext

from probeapp.models import Char, Joke, Pick

with connection.schema_editor() as editor:
    for m in (Char, Joke, Pick):
        editor.create_model(m)

a1 = Char.objects.create(name="a-active", active=True)
a2 = Char.objects.create(name="a-inactive", active=False)
b = Char.objects.create(name="b-active", active=True)
for fooled in (a1, a1, a2):
    j = Joke.objects.create(funny=True, fooled=fooled)
    j.fooled_today.add(fooled)
Joke.objects.create(funny=False, fooled=b)


def names(qs):
    return sorted(c.name for c in qs)


def show(label, fn):
    try:
        print("%-66s %r" % (label, fn()))
    except Exception as e:
        print("%-66s EXC %s: %s" % (label, type(e).__name__, e))


class PickForm(forms.ModelForm):
    class Meta:
        model = Pick
        fields = "__all__"


def base_qs_callback(f, **kw):
    if f.is_relation:
        return f.formfield(queryset=Char._base_manager.all(), **kw)
    return f.formfield(**kw)


class PickAllForm(forms.ModelForm):
    formfield_callback = base_qs_callback

    class Meta:
        model = Pick
        fields = "__all__"


plain = PickForm()
for f in ("by_q", "by_dict", "by_empty", "many"):
    show("default form: %s choices" % f, lambda f=f: names(plain.fields[f].queryset))
show("default form: by_q choice rows (duplicates?)", lambda: len(list(plain.fields["by_q"].queryset)))

alls = PickAllForm()
for f in ("by_q", "by_dict", "by_empty", "many"):
    show("queryset=_base_manager via formfield_callback: %s choices" % f, lambda f=f: names(alls.fields[f].queryset))
show("by_q choice rows with base-manager queryset (duplicates?)", lambda: len(list(alls.fields["by_q"].queryset)))

data = {"by_q": a2.pk, "by_dict": a2.pk, "by_empty": a2.pk, "many": [a2.pk]}
show("submit inactive a2 to base-manager form: is_valid / errors", lambda: (lambda fm: (fm.is_valid(), sorted(fm.errors)))(PickAllForm(data)))
data_ok = {"by_q": a1.pk, "by_dict": a1.pk, "by_empty": a1.pk, "many": [a1.pk]}
show("submit a1 to default form: is_valid", lambda: PickForm(data_ok).is_valid())


def form_with(field_name, **formfield_kwargs):
    def cb(f, **kw):
        if f.name == field_name:
            return f.formfield(**formfield_kwargs, **kw)
        return f.formfield(**kw)

    class F(forms.ModelForm):
        formfield_callback = cb

        class Meta:
            model = Pick
            fields = [field_name]

    return F()


show("annotated base-manager queryset + limit_choices_to=Q(n__gte=1)", lambda: names(form_with(
    "by_q", queryset=Char._base_manager.annotate(n=Count("jokes")), limit_choices_to=Q(n__gte=1)).fields["by_q"].queryset))
show("annotated default queryset + limit_choices_to=Q(n__gte=1)", lambda: names(form_with(
    "by_q", queryset=Char.active_objects.annotate(n=Count("jokes")), limit_choices_to=Q(n__gte=1)).fields["by_q"].queryset))
show("callable limit_choices_to returning dict", lambda: names(form_with(
    "by_dict", limit_choices_to=lambda: {"name__startswith": "b"}).fields["by_dict"].queryset))
show("callable limit_choices_to returning Q", lambda: names(form_with(
    "by_dict", limit_choices_to=lambda: Q(name__startswith="a") | Q(name__startswith="b")).fields["by_dict"].queryset))
show("base-manager queryset + empty limit_choices_to {}", lambda: names(form_with(
    "by_empty", queryset=Char._base_manager.all()).fields["by_empty"].queryset))
show("base-manager queryset + limit_choices_to=Q() (empty Q)", lambda: names(form_with(
    "by_empty", queryset=Char._base_manager.all(), limit_choices_to=Q()).fields["by_empty"].queryset))
show("filtered queryset (name a-*) + limit by_q", lambda: names(form_with(
    "by_q", queryset=Char._base_manager.filter(name__startswith="a")).fields["by_q"].queryset))

with CaptureQueriesContext(connection) as ctx:
    list(PickForm().fields["by_q"].queryset)
show("queries to list by_q choices (default form)", lambda: len(ctx.captured_queries))


