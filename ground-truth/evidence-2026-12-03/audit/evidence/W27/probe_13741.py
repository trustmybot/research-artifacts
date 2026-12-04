import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth"],
    SECRET_KEY="probe",
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
django.setup()

from django import forms
from django.contrib.auth.forms import ReadOnlyPasswordHashField, UserChangeForm
from django.contrib.auth.models import User
from django.core.management import call_command
from django.forms import modelformset_factory

call_command("migrate", verbosity=0, run_syncdb=True)
u = User.objects.create_user("alice", password="pw")
orig = u.password


class EditableHashForm(forms.ModelForm):
    password = ReadOnlyPasswordHashField(disabled=False)

    class Meta:
        model = User
        fields = ("username", "password")


def run(label, fn):
    try:
        r = fn()
    except Exception as e:
        r = "EXC %s: %s" % (type(e).__name__, e)
    print("%-60s %r" % (label, r))


f = ReadOnlyPasswordHashField(disabled=False)
run("disabled=False has_changed('initial','tampered')", lambda: f.has_changed("initial", "tampered"))
run("disabled=False has_changed('same','same')", lambda: f.has_changed("same", "same"))
run("default has_changed('a','b')", lambda: ReadOnlyPasswordHashField().has_changed("a", "b"))


def single_form():
    form = EditableHashForm(instance=u, data={"username": "alice", "password": "newhash"})
    return form.is_valid(), form.changed_data, form.has_changed(), form.cleaned_data.get("password")


run("ModelForm disabled=False, POST new password: valid/changed", single_form)


def formset_save():
    User.objects.filter(pk=u.pk).update(password=orig)
    FS = modelformset_factory(User, form=EditableHashForm, extra=0)
    data = {
        "form-TOTAL_FORMS": "1", "form-INITIAL_FORMS": "1", "form-MIN_NUM_FORMS": "0", "form-MAX_NUM_FORMS": "1000",
        "form-0-id": str(u.pk), "form-0-username": "alice", "form-0-password": "newhash",
    }
    fs = FS(data=data, queryset=User.objects.filter(pk=u.pk))
    ok = fs.is_valid()
    saved = fs.save()
    stored = User.objects.get(pk=u.pk).password
    return {"valid": ok, "saved_count": len(saved), "stored_is_new": stored == "newhash", "stored_unchanged": stored == orig}


run("modelformset disabled=False, POST new password, save()", formset_save)


def default_tamper():
    form = UserChangeForm(instance=u, data={"username": "alice", "password": "tampered", "date_joined": u.date_joined})
    v = form.is_valid()
    return v, form.errors.as_data() if not v else None, form.cleaned_data.get("password") == u.password, form.changed_data


run("UserChangeForm default, tampered password", default_tamper)


class CustomForm(forms.ModelForm):
    password = ReadOnlyPasswordHashField()

    class Meta:
        model = User
        fields = ("username", "password")


def custom_no_clean():
    User.objects.filter(pk=u.pk).update(password=orig)
    uu = User.objects.get(pk=u.pk)
    form = CustomForm(instance=uu, data={"username": "alice", "password": "tampered"})
    form.is_valid()
    form.save()
    return User.objects.get(pk=u.pk).password == orig


run("custom form w/o clean_password keeps hash on tamper", custom_no_clean)
