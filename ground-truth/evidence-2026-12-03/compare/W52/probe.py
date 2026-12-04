import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["w52app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django import forms
from w52app.models import MyModel
def tag(t):
    def cb(field, **kwargs):
        f = field.formfield(**kwargs)
        f.help_text = t
        return f
    return cb
A, B, C = tag("A"), tag("B"), tag("C")
def show(label, make):
    try:
        F = make()
        print(label, "->", F.base_fields["name"].help_text or "<none>")
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
def meta_only():
    class F(forms.ModelForm):
        class Meta:
            model = MyModel; fields = ["active", "name"]; formfield_callback = A
    return F
def attr_only():
    class F(forms.ModelForm):
        formfield_callback = A
        class Meta:
            model = MyModel; fields = ["active", "name"]
    return F
def attr_and_meta():
    class F(forms.ModelForm):
        formfield_callback = B
        class Meta:
            model = MyModel; fields = ["active", "name"]; formfield_callback = A
    return F
def child_meta_overrides_parent_meta():
    P = meta_only()
    class F(P):
        class Meta(P.Meta):
            formfield_callback = C
    return F
show("1 Meta.formfield_callback=A", meta_only)
show("2 class attr formfield_callback=A", attr_only)
show("3 class attr B + Meta A", attr_and_meta)
show("4 child Meta C over parent Meta A", child_meta_overrides_parent_meta)
show("5 modelform_factory(form=Meta A form)", lambda: forms.modelform_factory(MyModel, form=meta_only()))
show("6 modelform_factory(form=attr A form)", lambda: forms.modelform_factory(MyModel, form=attr_only()))
show("7 modelform_factory(form=Meta A form, formfield_callback=C)", lambda: forms.modelform_factory(MyModel, form=meta_only(), formfield_callback=C))
show("8 modelform_factory(form=child C over A)", lambda: forms.modelform_factory(MyModel, form=child_meta_overrides_parent_meta()))
