import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['w58app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db.models import CharField
from django.db.models.functions import Lower
from w58app.models import CASES

CharField.register_lookup(Lower)
for label, model in CASES.items():
    errs = [e.id for e in model.check()]
    print(label, '-> check ids', errs)
