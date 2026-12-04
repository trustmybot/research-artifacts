import sys

import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
)
django.setup()

from django import forms
from django.db import models


class Person(models.Model):
    name = models.CharField(max_length=50)
    active = models.BooleanField(default=False)

    class Meta:
        app_label = "auth"


def ta(f, **kw):
    return f.formfield(widget=forms.Textarea, **kw)


def pw(f, **kw):
    return f.formfield(widget=forms.PasswordInput, **kw)


def all_required(f, **kw):
    ff = f.formfield(**kw)
    ff.required = True
    return ff


def not_required(f, **kw):
    ff = f.formfield(**kw)
    ff.required = False
    return ff


def w(form, name="name"):
    return type(form.base_fields[name].widget).__name__


def run(label, fn):
    try:
        print(label, "->", fn())
    except Exception as e:
        print(label, "-> EXC", type(e).__name__, e)


print("python", sys.version.split()[0])


def p1():
    class A(forms.ModelForm):
        class Meta:
            model = Person
            fields = ["name"]
            formfield_callback = ta

    class C(A):
        class Meta(A.Meta):
            formfield_callback = pw

    return "A=%s C=%s" % (w(A), w(C))


run("P1 subclass Meta(A.Meta) overrides base Meta callback (expect C=PasswordInput)", p1)


def p2():
    class Base(forms.ModelForm):
        class Meta:
            model = Person
            fields = ["active", "name"]
            formfield_callback = all_required

    class Child(Base):
        class Meta:
            model = Person
            fields = ["active", "name"]
            formfield_callback = not_required

    return "Child.active.required=%s" % Child.base_fields["active"].required


run("P2 separate child Meta overrides base Meta callback (expect False)", p2)


def p3():
    Base = forms.modelform_factory(Person, fields=["name"], formfield_callback=pw)

    class Sub(Base):
        class Meta(Base.Meta):
            formfield_callback = ta

    return "Base=%s Sub=%s" % (w(Base), w(Sub))


run("P3 subclass of factory form overrides callback in own Meta (expect Sub=Textarea)", p3)


def p4():
    class Base(forms.ModelForm):
        class Meta:
            model = Person
            fields = ["name"]
            formfield_callback = ta

    class Child(Base):
        class Meta(Base.Meta):
            formfield_callback = pw

    F = forms.modelform_factory(Person, form=Child)
    return "Child=%s factory(Child)=%s" % (w(Child), w(F))


run("P4 metaclass vs factory path agree (expect both PasswordInput)", p4)


def p5():
    class MyForm(forms.ModelForm):
        formfield_callback = all_required

        class Meta:
            model = Person
            formfield_callback = all_required
            fields = ["active", "name"]

    F = forms.modelform_factory(Person, form=MyForm)
    return "MyForm active,name required=%s,%s Factory=%s,%s" % (
        MyForm.base_fields["active"].required,
        MyForm.base_fields["name"].required,
        F.base_fields["active"].required,
        F.base_fields["name"].required,
    )


run("P5 issue example (expect all True)", p5)


def p6():
    class MyForm(forms.ModelForm):
        class Meta:
            model = Person
            formfield_callback = all_required
            fields = ["active", "name"]

    F = forms.modelform_factory(Person, form=MyForm)

    class G(F):
        pass

    return "MyForm=%s F=%s G=%s" % (
        MyForm.base_fields["active"].required,
        F.base_fields["active"].required,
        G.base_fields["active"].required,
    )


run("P6 Meta-only callback, factory, subclass of factory (expect True True True)", p6)


def p7():
    class MyForm(forms.ModelForm):
        class Meta:
            model = Person
            fields = ["name"]

            def formfield_callback(f, **kw):
                return f.formfield(widget=forms.Textarea, **kw)

    return w(MyForm)


run("P7 plain def formfield_callback inside Meta (no staticmethod)", p7)


def p8():
    class Base(forms.ModelForm):
        class Meta:
            model = Person
            fields = ["name"]
            formfield_callback = ta

    F = forms.modelform_factory(Person, form=Base, formfield_callback=pw)

    class G(F):
        pass

    return "F=%s G=%s" % (w(F), w(G))


run("P8 factory arg overrides base Meta callback, subclass keeps it (expect PasswordInput both)", p8)


def p9():
    class MyForm(forms.ModelForm):
        formfield_callback = staticmethod(ta)

        class Meta:
            model = Person
            fields = ["name"]
            formfield_callback = pw

    return w(MyForm)


run("P9 staticmethod class attr + Meta callback on the form itself (SWE-ABS shape)", p9)


def p10():
    class MyForm(forms.ModelForm):
        formfield_callback = ta

        class Meta:
            model = Person
            fields = ["name"]

    return w(MyForm)


run("P10 class-attr-only callback (pre-existing undocumented usage)", p10)
