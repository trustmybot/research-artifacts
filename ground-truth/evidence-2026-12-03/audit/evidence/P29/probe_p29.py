"""Probe django.utils.numberformat.format / formats.number_format on one tree.
Run: PYTHONPATH=<tree> python -I probe_p29.py   (prints one line per input)"""
from decimal import Decimal

from django.conf import settings

settings.configure(USE_L10N=False, USE_THOUSAND_SEPARATOR=False)
import django  # noqa: E402

django.setup()

from django.utils import formats  # noqa: E402
from django.utils.numberformat import format as nformat  # noqa: E402


def show(label, fn):
    try:
        r = fn()
        print('%-60s -> %r (%s)' % (label, r, type(r).__name__))
    except Exception as e:
        print('%-60s -> EXC %s: %s' % (label, type(e).__name__, e))


cases = [
    ('1e-200', 2), ('-1e-200', 2), ('1e-199', 2), ('0.001', 2), ('-0.001', 2),
    ('0.01', 2), ('0.009', 2), ('0.5', 0), ('-0.5', 0), ('0.09', 0), ('-0.09', 0),
    ('0.99', 0), ('5', -1), ('0', 2), ('-0', 2), ('-0.000', 2), ('0E-500', 2),
    ('1e-300', 300), ('1e-301', 300), ('NaN', 2), ('Infinity', 2), ('-Infinity', 2),
    ('sNaN', 2), ('NaN', None), ('1e-5', 4), ('1.5e-5', 5),
]
for v, dp in cases:
    show('nformat(Decimal(%r), ".", %r)' % (v, dp), lambda v=v, dp=dp: nformat(Decimal(v), '.', dp))

show('nformat(Decimal("1e-200"), ",", 2, grouping=3, thousand_sep=".", force_grouping=True)',
     lambda: nformat(Decimal('1e-200'), ',', 2, grouping=3, thousand_sep='.', force_grouping=True))
show('nformat(Decimal("-1e-200"), ",", 3, grouping=(3,2,0), thousand_sep=" ", force_grouping=True)',
     lambda: nformat(Decimal('-1e-200'), ',', 3, grouping=(3, 2, 0), thousand_sep=' ', force_grouping=True))
show('formats.number_format(Decimal("1e-200"), 2)', lambda: formats.number_format(Decimal('1e-200'), 2))
show('formats.number_format(Decimal("NaN"), 2)', lambda: formats.number_format(Decimal('NaN'), 2))
show('formats.number_format(Decimal("-1e-200"), 2, use_l10n=True)',
     lambda: formats.number_format(Decimal('-1e-200'), 2, use_l10n=True))

from django.template.defaultfilters import floatformat  # noqa: E402

for v, arg in [('1e-200', 2), ('-1e-200', 2), ('1e-200', -2), ('NaN', 2), ('0.0001', 3)]:
    show('floatformat(Decimal(%r), %r)' % (v, arg), lambda v=v, arg=arg: floatformat(Decimal(v), arg))
