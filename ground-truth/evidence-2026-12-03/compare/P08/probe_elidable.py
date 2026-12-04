import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={})
django.setup()

from django.db.migrations import operations as op

u = op.AlterUniqueTogether("m", set())
u.elidable = True
i = op.AlterIndexTogether("m", {("a",)})
print("elidable U.reduce(I) ->", u.reduce(i, "app"))
