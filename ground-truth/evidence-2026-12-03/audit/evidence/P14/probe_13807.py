import json
import os
import sys
import tempfile

app_root = tempfile.mkdtemp(prefix="probe13807-")
pkg = os.path.join(app_root, "kwapp")
os.makedirs(os.path.join(pkg, "fixtures"))
open(os.path.join(pkg, "__init__.py"), "w").close()
with open(os.path.join(pkg, "models.py"), "w") as f:
    f.write(
        "from django.db import models\n"
        "class Group(models.Model):\n"
        "    name = models.CharField(max_length=10)\n"
        "    class Meta:\n"
        "        db_table = 'group'\n"
        "class Order(models.Model):\n"
        "    id = models.AutoField(primary_key=True, db_column='select')\n"
        "    group = models.ForeignKey(Group, models.CASCADE, db_column='where')\n"
        "    class Meta:\n"
        "        db_table = 'order'\n"
    )
good = [
    {"model": "kwapp.group", "pk": 1, "fields": {"name": "g"}},
    {"model": "kwapp.order", "pk": 1, "fields": {"group": 1}},
]
bad = [{"model": "kwapp.order", "pk": 2, "fields": {"group": 99}}]
json.dump(good, open(os.path.join(pkg, "fixtures", "good.json"), "w"))
json.dump(bad, open(os.path.join(pkg, "fixtures", "bad.json"), "w"))
sys.path.insert(0, app_root)

import django
from django.conf import settings

settings.configure(
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": os.path.join(app_root, "db.sqlite3")}},
    INSTALLED_APPS=["kwapp"],
)
django.setup()

from django.core.management import call_command
from django.db import connection

call_command("migrate", run_syncdb=True, verbosity=0)


def run(label, fn):
    try:
        r = fn()
    except Exception as e:
        r = "EXC %s: %s" % (type(e).__name__, e)
    print("%-45s %r" % (label, r))


from kwapp.models import Order

run("loaddata good.json (keyword tables)", lambda: (call_command("loaddata", "good", verbosity=0), Order.objects.count())[1])
run("loaddata bad.json (dangling FK)", lambda: call_command("loaddata", "bad", verbosity=0))
run("rows after bad load", lambda: Order.objects.count())


def check_all_violation():
    with connection.constraint_checks_disabled():
        with connection.cursor() as c:
            c.execute('INSERT INTO "order" ("select", "where") VALUES (5, 77)')
    try:
        connection.check_constraints()
    finally:
        with connection.cursor() as c:
            c.execute('DELETE FROM "order" WHERE "select" = 5')


run("check_constraints() with violation", check_all_violation)
run("check_constraints(['order']) clean", lambda: connection.check_constraints(table_names=["order"]))
run("check_constraints(['group','order']) clean", lambda: connection.check_constraints(table_names=["group", "order"]))
