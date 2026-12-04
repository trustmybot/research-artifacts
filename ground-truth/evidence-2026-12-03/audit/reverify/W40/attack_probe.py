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
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.db import connection, models
from django.test import Client
from django.test.utils import setup_test_environment
from django.urls import path


class Order(models.Model):
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        app_label = "auth"


class Item(models.Model):
    order = models.ForeignKey(Order, models.CASCADE, related_name="items")
    name = models.CharField(max_length=20)

    class Meta:
        app_label = "auth"


class ItemInline(admin.TabularInline):
    model = Item
    extra = 0


class OrderAdmin(admin.ModelAdmin):
    save_as = True
    inlines = [ItemInline]


admin.site.register(Order, OrderAdmin)
urlpatterns = [path("admin/", admin.site.urls)]

setup_test_environment()
call_command("migrate", verbosity=0, run_syncdb=True)
with connection.schema_editor() as ed:
    ed.create_model(Order)
    ed.create_model(Item)


def perm(model, code):
    ct = ContentType.objects.get_for_model(model)
    name = "%s_%s" % (code, model._meta.model_name)
    return Permission.objects.get_or_create(codename=name, content_type=ct, defaults={"name": name})[0]


o = Order.objects.create()
Item.objects.create(order=o, name="apple")
Item.objects.create(order=o, name="pear")


def inputs(html):
    data = {}
    for m in re.finditer(r"<input[^>]*>", html):
        tag = m.group(0)
        n = re.search(r'name="([^"]+)"', tag)
        if not n or 'type="submit"' in tag or 'type="checkbox"' in tag:
            continue
        v = re.search(r'value="([^"]*)"', tag)
        data[n.group(1)] = v.group(1) if v else ""
    return data


cases = [
    ("order add+view, item add+change+view", [(Order, "add"), (Order, "view"), (Item, "add"), (Item, "change"), (Item, "view")]),
    ("order add+change, item add+change+view", [(Order, "add"), (Order, "change"), (Item, "add"), (Item, "change"), (Item, "view")]),
    ("order add+view, item add+view", [(Order, "add"), (Order, "view"), (Item, "add"), (Item, "view")]),
]
for i, (label, perms) in enumerate(cases):
    u = User.objects.create_user("u%d" % i, password="pw", is_staff=True)
    for model, code in perms:
        u.user_permissions.add(perm(model, code))
    c = Client()
    c.force_login(u)
    html = c.get("/admin/auth/order/%d/change/" % o.pk).content.decode()
    shown = 'name="_saveasnew"' in html
    editable_item_inputs = sorted(k for k in inputs(html) if k.endswith("-name"))
    data = inputs(html)
    data["_saveasnew"] = "Save as new"
    before = set(Order.objects.values_list("pk", flat=True))
    r = c.post("/admin/auth/order/%d/change/" % o.pk, data)
    new = Order.objects.exclude(pk__in=before)
    copied = [sorted(n.items.values_list("name", flat=True)) for n in new]
    errs = re.findall(r'class="errorlist[^"]*"><li>([^<]+)', r.content.decode())
    print("== %s: Save-as-new shown=%s; editable item inputs=%s; POST page inputs + _saveasnew -> status=%s, new orders=%d, items on new order=%s, errors=%s" % (
        label, shown, editable_item_inputs, r.status_code, new.count(), copied, errs))
    for n in new:
        n.delete()
print("original order items:", sorted(o.items.values_list("name", flat=True)))
print("python", sys.version.split()[0])
