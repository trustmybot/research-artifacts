import django
from django.conf import settings
settings.configure()
django.setup()
from django.db.migrations.writer import MigrationWriter
class Profile:
    class Capability:
        @classmethod
        def default(cls):
            return []
def make_local():
    class Local:
        @classmethod
        def default(cls):
            return []
    return Local
for label, v in [("nested", Profile.Capability.default), ("local", make_local().default)]:
    try:
        print(label, "->", MigrationWriter.serialize(v))
    except Exception as e:
        print(label, "ERROR", type(e).__name__, e)
