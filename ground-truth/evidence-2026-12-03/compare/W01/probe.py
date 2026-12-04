import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["w01app"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.db import connection
from django.test.utils import CaptureQueriesContext
from w01app.models import *
with connection.schema_editor() as se:
    for m in (Other, CustomModel, AnotherModel):
        se.create_model(m)
o = Other.objects.create(name="o")
c = ProxyCustomModel.objects.create(name="c", other=o)
AnotherModel.objects.create(custom=c)
cases = [
    ("only custom__name", lambda: AnotherModel.objects.select_related("custom").only("custom__name")),
    ("only custom__other__name", lambda: AnotherModel.objects.select_related("custom__other").only("custom__other__name")),
    ("defer custom__name", lambda: AnotherModel.objects.select_related("custom").defer("custom__name")),
    ("only custom__name,custom__other__name", lambda: AnotherModel.objects.select_related("custom__other").only("custom__name", "custom__other__name")),
]
for label, qf in cases:
    try:
        with CaptureQueriesContext(connection) as ctx:
            objs = list(qf())
            a = objs[0]
            vals = (a.custom.name, a.custom.other_id)
            deferred = sorted(a.custom.get_deferred_fields())
        print(label, "OK", vals, "deferred on custom:", deferred, "queries:", len(ctx), "| sql:", ctx[0]["sql"].split(" FROM")[0])
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
