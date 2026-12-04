import django
from django.conf import settings
settings.configure()
django.setup()
import timeit
from decimal import Decimal
from django.template.defaultfilters import floatformat
for v in [Decimal("42.12345678901234567890"), "42.12345678901234567890"]:
    n = 200000
    t = min(timeit.repeat(lambda: floatformat(v, 20), number=n, repeat=5))
    print(repr(v), "us/call=%.3f" % (t / n * 1e6))
