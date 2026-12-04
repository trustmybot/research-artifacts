import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()

from django import forms
from django.db import models


class Person(models.Model):
    name = models.CharField(max_length=50)

    class Meta:
        app_label = "probe"


def textarea(field, **kwargs):
    return field.formfield(widget=forms.Textarea, **kwargs)


def password(field, **kwargs):
    return field.formfield(widget=forms.PasswordInput, **kwargs)


def widget(form):
    return type(form.base_fields["name"].widget).__name__


def inherited_meta():
    class Base(forms.ModelForm):
        class Meta:
            model = Person
            fields = ["name"]
            formfield_callback = textarea

    class Child(Base):
        class Meta(Base.Meta):
            formfield_callback = password

    return "base=%s child=%s" % (widget(Base), widget(Child))


def factory_base():
    Base = forms.modelform_factory(Person, fields=["name"], formfield_callback=password)

    class Child(Base):
        class Meta(Base.Meta):
            formfield_callback = textarea

    return "base=%s child=%s" % (widget(Base), widget(Child))


for label, build in (
    ("base Meta callback gives Textarea, subclass Meta callback gives PasswordInput", inherited_meta),
    ("factory callback gives PasswordInput, subclass Meta callback gives Textarea", factory_base),
):
    try:
        print("RESULT %s: %s" % (label, build()))
    except Exception as error:
        print("RESULT %s: %s" % (label, type(error).__name__))
