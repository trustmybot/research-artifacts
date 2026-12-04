from decimal import Decimal

from django.conf import settings

settings.configure(USE_L10N=False, USE_THOUSAND_SEPARATOR=False)
from django.utils import numberformat

cases = [
    ("-0.5", 0), ("0.5", 0), ("0.9", 0), ("-0.9", 0), ("-1.5", 0), ("1.5", 0),
    ("-0.001", 2), ("0.001", 2), ("-0.009", 2), ("0.019", 2), ("-0.019", 2),
    ("0.004", 2), ("1e-7", 5), ("-1e-7", 5), ("1e-200", 2), ("-1e-200", 2),
    ("0." + "1" * 250, 0), ("0." + "1" * 250, 3), ("1234.5678", 2), ("-1234.5678", 2),
    ("0", 2), ("-0", 2), ("0.00", None), ("1e-300", None), ("0.5", None),
]
for text, dp in cases:
    try:
        out = repr(numberformat.format(Decimal(text), ".", dp))
    except Exception as exc:
        out = "%s: %s" % (type(exc).__name__, exc)
    print("%s dp=%s -> %s" % (text[:14], dp, out[:60]))
