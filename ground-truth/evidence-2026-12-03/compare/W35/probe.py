import timeit

import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import models


class Base(models.Model):
    myfield = models.IntegerField()

    class Meta:
        abstract = True


def make(name, app):
    return type(name, (Base,), {'__module__': __name__, 'Meta': type('Meta', (), {'app_label': app})})


Zeta = make('Zeta', 'aaa')
Alpha = make('Alpha', 'zzz')
apple = make('apple', 'm')
Banana = make('Banana', 'm')

fz, fa = Zeta._meta.get_field('myfield'), Alpha._meta.get_field('myfield')
print('eq across models:', fz == fa, '| set size:', len({fz, fa}))
print('sorted([Alpha(zzz), Zeta(aaa)]) ->', [f.model.__name__ for f in sorted([fa, fz])])
fp, fb = apple._meta.get_field('myfield'), Banana._meta.get_field('myfield')
print('sorted([apple, Banana]) same app ->', [f.model.__name__ for f in sorted([fp, fb])])
print('Zeta<Alpha:', fz < fa, 'Alpha<Zeta:', fa < fz)
n = 200000
print('hash() x%d seconds: %.3f' % (n, timeit.timeit(lambda: hash(fz), number=n)))
