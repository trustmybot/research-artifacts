import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.core.files.storage import FileSystemStorage, default_storage
from django.db import models


def custom():
    return FileSystemStorage(location='/tmp/x')


def get_default():
    return default_storage


fs = FileSystemStorage(location='/tmp/y')
for label, st in [('callable->custom', custom), ('callable->default_storage', get_default), ('instance', fs), ('none', None)]:
    f = models.FileField(storage=st)
    k = f.deconstruct()[3]
    s = k.get('storage', '<absent>')
    shown = s if isinstance(s, str) else getattr(s, '__name__', type(s).__name__)
    print(label, '| storage kwarg:', shown, '| _storage_callable in __dict__:', '_storage_callable' in f.__dict__)
