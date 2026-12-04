import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={})
django.setup()

from django.db import models

f = models.CharField(max_length=200)
h0 = hash(f)
d = {f: 1}


class Book(models.Model):
    title = f

    class Meta:
        app_label = "cmpbook"


print("hash stable ->", h0 == hash(f), "| f in d ->", f in d, "| has model ->", hasattr(f, "model"))
other = Book._meta.get_field("title")
print("same object ->", other is f)
