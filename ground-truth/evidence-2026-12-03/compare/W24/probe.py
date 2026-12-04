import os, sys, tempfile
import django
from django.conf import settings
CALLS = []
class RecordingRouter(object):
    def allow_migrate(self, db, app_label, model_name=None, **hints):
        CALLS.append((app_label, model_name))
        return False
settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "w24app", "w24other"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DATABASE_ROUTERS=["probe.RecordingRouter"],
)
sys.modules["probe"] = sys.modules[__name__]
django.setup()
from django.core.management import call_command
from io import StringIO
call_command("makemigrations", "w24app", dry_run=True, stdout=StringIO())
print("calls=%d" % len(CALLS))
for c in CALLS:
    print("  ", c)
