from decimal import Decimal
from django.conf import settings
settings.configure(USE_L10N=False, USE_THOUSAND_SEPARATOR=False)
from django.utils.numberformat import format as nformat

cases = [
    ('1e-200', 2), ('0.' + '0' * 299 + '1234', 3), ('-1e-300', 3), ('0.001', 3),
    ('0.5', 0), ('0.05', 0), ('-0.5', 0),
    ('0.' + '1' * 250, 0), ('0.' + '9' * 250, 0),
]
for v, dp in cases:
    r = nformat(Decimal(v), '.', dp)
    print(v[:20], len(v), dp, repr(r), type(r).__name__)
