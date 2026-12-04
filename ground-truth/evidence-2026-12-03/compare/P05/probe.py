import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["m2mapp"], DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()
from django.core import serializers
from django.db import connection
from django.test.utils import CaptureQueriesContext
from m2mapp.models import *
with connection.schema_editor() as se:
    for m in (TestTagMaster, TestTag, Test):
        se.create_model(m)
tm = TestTagMaster.objects.create(name="master")
t1 = TestTag.objects.create(name="tag", master=tm)
t2 = TestTag.objects.create(name="hidden-tag", master=tm)
test = Test.objects.create(name="test")
test.tags.add(t1, t2)
for fmt in ("json", "xml"):
    for nat in (False, True):
        try:
            with CaptureQueriesContext(connection) as ctx:
                out = serializers.serialize(fmt, [test], use_natural_foreign_keys=nat)
            if fmt == "json":
                import json; tags = json.loads(out)[0]["fields"]["tags"]
            else:
                import re; tags = re.findall(r'<object pk="(\d+)"|<natural>([^<]*)</natural>', out)
                tags = [a or b for a, b in tags]
            print(fmt, "natural=%s" % nat, "tags=%s" % tags, "queries=%d" % len(ctx))
            for q in ctx.captured_queries:
                print("   ", q["sql"])
        except Exception as e:
            print(fmt, "natural=%s" % nat, "ERROR", type(e).__name__, e)
