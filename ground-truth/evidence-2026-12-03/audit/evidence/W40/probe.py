import re
import sys

import django
from django.conf import settings

settings.configure(
    DEBUG=True,
    SECRET_KEY="x",
    ALLOWED_HOSTS=["*"],
    ROOT_URLCONF="__main__",
    INSTALLED_APPS=[
        "django.contrib.admin",
        "django.contrib.auth",
        "django.contrib.contenttypes",
        "django.contrib.sessions",
        "django.contrib.messages",
    ],
    MIDDLEWARE=[
        "django.contrib.sessions.middleware.SessionMiddleware",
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
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

import logging

logging.disable(logging.WARNING)

from django.contrib import admin
from django.contrib.auth.models import Permission, User
from django.core.management import call_command
from django.db import connection, models
from django.test import Client
from django.test.utils import setup_test_environment
from django.urls import path


class Widget(models.Model):
    name = models.CharField(max_length=20)
    note = models.CharField(max_length=20, blank=True)

    class Meta:
        app_label = "auth"


class WidgetAdmin(admin.ModelAdmin):
    save_as = True


admin.site.register(Widget, WidgetAdmin)


class Memo(models.Model):
    title = models.CharField(max_length=20, blank=True)

    class Meta:
        app_label = "auth"


class MemoAdmin(admin.ModelAdmin):
    save_as = True


admin.site.register(Memo, MemoAdmin)
urlpatterns = [path("admin/", admin.site.urls)]

setup_test_environment()
call_command("migrate", verbosity=0, run_syncdb=True)
with connection.schema_editor() as ed:
    ed.create_model(Widget)
from django.contrib.contenttypes.models import ContentType

ct = ContentType.objects.get_for_model(Widget)
for code in ("add", "change", "delete", "view"):
    Permission.objects.get_or_create(codename="%s_widget" % code, content_type=ct, defaults={"name": code})

w = Widget.objects.create(name="orig", note="n1")


def user_with(name, perms):
    u = User.objects.create_user(name, password="pw", is_staff=True)
    for p in perms:
        u.user_permissions.add(Permission.objects.get(codename="%s_widget" % p, content_type=ct))
    return u


def inputs(html):
    data = {}
    for m in re.finditer(r'<input[^>]*>', html):
        tag = m.group(0)
        n = re.search(r'name="([^"]+)"', tag)
        if not n or 'type="submit"' in tag:
            continue
        v = re.search(r'value="([^"]*)"', tag)
        data[n.group(1)] = v.group(1) if v else ""
    return data


for label, perms in [("add+view", ["add", "view"]), ("add+change", ["add", "change"]), ("change only", ["change"]), ("view only", ["view"])]:
    u = user_with(label.replace(" ", "_").replace("+", "_"), perms)
    c = Client()
    c.force_login(u)
    r = c.get("/admin/auth/widget/%d/change/" % w.pk)
    html = r.content.decode()
    shown = 'name="_saveasnew"' in html
    print("== %s: GET change page status=%s, 'Save as new' button shown=%s" % (label, r.status_code, shown))
    data = inputs(html)
    data["_saveasnew"] = "Save as new"
    before = Widget.objects.count()
    r2 = c.post("/admin/auth/widget/%d/change/" % w.pk, data)
    errs = re.findall(r'class="errorlist[^"]*"><li>([^<]+)', r2.content.decode())
    print("   browser-style POST of the page's own inputs + _saveasnew: status=%s, new objects=%d, errors=%s, posted field keys=%s" % (
        r2.status_code, Widget.objects.count() - before, errs, sorted(k for k in data if k not in ("csrfmiddlewaretoken",))))
    r3 = c.post("/admin/auth/widget/%d/change/" % w.pk, {"name": "copy", "note": "n1", "_saveasnew": "Save as new"})
    print("   POST with full field data + _saveasnew: status=%s, created=%s" % (r3.status_code, list(Widget.objects.filter(name="copy").values_list("name", flat=True))))
    Widget.objects.filter(name="copy").delete()
    Widget.objects.exclude(pk=w.pk).delete()


with connection.schema_editor() as ed:
    ed.create_model(Memo)
mct = ContentType.objects.get_for_model(Memo)
for code in ("add", "change", "delete", "view"):
    Permission.objects.get_or_create(codename="%s_memo" % code, content_type=mct, defaults={"name": code})
m = Memo.objects.create(title="original title")
u = User.objects.create_user("memo_add_view", password="pw", is_staff=True)
for code in ("add", "view"):
    u.user_permissions.add(Permission.objects.get(codename="%s_memo" % code, content_type=mct))
c = Client()
c.force_login(u)
html = c.get("/admin/auth/memo/%d/change/" % m.pk).content.decode()
print("== Memo (all fields optional), add+view user: 'Save as new' shown=%s" % ('name="_saveasnew"' in html))
data = inputs(html)
data["_saveasnew"] = "Save as new"
r = c.post("/admin/auth/memo/%d/change/" % m.pk, data)
print("   browser-style POST: status=%s, memos now=%s" % (r.status_code, list(Memo.objects.order_by("pk").values_list("title", flat=True))))
print("python", sys.version.split()[0])
