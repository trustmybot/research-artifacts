import timeit

import django
from django.conf import settings
settings.configure()
django.setup()
from django.db.models import IntegerField

f = IntegerField()
for n in (100000, 400000):
    t = min(timeit.repeat(lambda: f.get_prep_value(5), number=n, repeat=3))
    print('IntegerField().get_prep_value(5) x%d: %.3fs' % (n, t))
