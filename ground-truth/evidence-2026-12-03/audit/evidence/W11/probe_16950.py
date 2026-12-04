import re

import django
from django.conf import settings

settings.configure(
    DEBUG=True,
    SECRET_KEY="x",
    ALLOWED_HOSTS=["*"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=[
        "django.contrib.admin", "django.contrib.auth", "django.contrib.contenttypes",
        "django.contrib.sessions", "django.contrib.messages", "w11app",
    ],
    MIDDLEWARE=[
        "django.contrib.sessions.middleware.SessionMiddleware",
        "django.middleware.common.CommonMiddleware",
        "django.contrib.auth.middleware.AuthenticationMiddleware",
        "django.contrib.messages.middleware.MessageMiddleware",
    ],
    TEMPLATES=[{
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": [
            "django.template.context_processors.request",
            "django.contrib.auth.context_processors.auth",
            "django.contrib.messages.context_processors.messages",
        ]},
    }],
    ROOT_URLCONF="w11app.urls",
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
    USE_TZ=True,
)
django.setup()
from django.contrib.auth.models import User
from django.core.management import call_command
from django.forms.models import inlineformset_factory
from django.test import Client
from django.test.utils import setup_test_environment

from w11app.models import SubThing, Thing

setup_test_environment()
call_command("migrate", run_syncdb=True, verbosity=0)
User.objects.create_superuser("admin", "a@example.com", "pw-test-only")

print("## A. Admin add view: GET the add page, POST its form back with a parent name and one inline")
c = Client()
c.force_login(User.objects.get(username="admin"))
r = c.get("/admin/w11app/thing/add/")
html = r.content.decode()
fields = {}
for m in re.finditer(r"<input[^>]*>", html):
    tag = m.group(0)
    n = re.search(r'name="([^"]+)"', tag)
    if not n:
        continue
    v = re.search(r'value="([^"]*)"', tag)
    t = re.search(r'type="([^"]+)"', tag)
    if t and t.group(1) in ("submit", "checkbox"):
        continue
    fields[n.group(1)] = v.group(1) if v else ""
print("GET status", r.status_code, "hidden inline fk value:", repr(fields.get("subthings-0-thing")))
fields.update({"name": "Thing 1", "subthings-0-name": "Sub 1", "_save": "Save"})
c.raise_request_exception = False
r = c.post("/admin/w11app/thing/add/", fields)
print("POST status", r.status_code)
page = r.content.decode()
print("'did not match the parent instance' in page:", "did not match the parent instance" in page,
      "| IntegrityError in page:", "IntegrityError" in page)
print("errornote:", [re.sub(r"\s+", " ", re.sub("<[^>]+>", "", e)).strip() for e in re.findall(r'<p class="errornote">(.*?)</p>', page, re.S)])
if r.status_code == 200 and r.context is not None:
    for fs in r.context["inline_admin_formsets"]:
        print("inline formset errors:", fs.formset.errors, fs.formset.non_form_errors())
print("Things saved:", list(Thing.objects.values_list("name", flat=True)),
      "SubThings saved:", list(SubThing.objects.values_list("name", "thing_id")))
print("subthing fk equals thing uuid:", [s.thing_id == s.thing.id for s in SubThing.objects.all()])

print("## B. Same flow without admin: render unbound formset, bind its rendered values")
FormSet = inlineformset_factory(Thing, SubThing, fields="__all__")
fs = FormSet(instance=Thing())
rendered = str(fs)
m = re.search(r'name="subthings-0-thing"[^>]*', rendered)
val = re.search(r'value="([^"]*)"', m.group(0))
val = val.group(1) if val else ""
print("unbound initial:", repr(fs.forms[0].fields["thing"].initial), "rendered value:", repr(val))
data = {
    "subthings-TOTAL_FORMS": "1", "subthings-INITIAL_FORMS": "0",
    "subthings-MIN_NUM_FORMS": "0", "subthings-MAX_NUM_FORMS": "1000",
    "subthings-0-name": "Sub B", "subthings-0-thing": val,
}
parent = Thing(name="Thing B")
fs2 = FormSet(data, instance=parent)
print("bound is_valid:", fs2.is_valid(), "errors:", fs2.errors)
if fs2.is_valid():
    parent.save()
    fs2.save()
    print("saved SubThing B fk:", [str(s.thing_id) == str(parent.id) for s in SubThing.objects.filter(name="Sub B")])

print("## C. FormSet({}) (bound, empty data) through the public API")
fs3 = FormSet({}, instance=Thing())
print("is_bound:", fs3.is_bound, "len(forms):", len(fs3.forms), "is_valid:", fs3.is_valid(), "non_form_errors:", list(fs3.non_form_errors()))
