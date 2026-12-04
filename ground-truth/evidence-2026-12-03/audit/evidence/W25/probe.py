from decimal import Decimal

import django
from django.conf import settings

settings.configure(TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates"}])
django.setup()

from django.template import Context, Template


class StrDecimal:
    def __str__(self):
        return "123.00000000000000000005"


cases = [
    ("{{ value|floatformat:20 }}", "42.12345678901234567890"),
    ("{{ value|floatformat:20 }}", Decimal("42.12345678901234567890")),
    ("{{ value|floatformat:20 }}", "123.45000000000000000001"),
    ("{{ value|floatformat:20 }}", StrDecimal()),
    ("{{ value|floatformat:2 }}", "1.005"),
    ("{{ value|floatformat:0 }}", Decimal("0.00")),
    ("{{ value|floatformat:2 }}", Decimal("0.0000")),
    ("{{ value|floatformat:3 }}", Decimal("0E-10")),
    ("{{ value|floatformat:2 }}", Decimal("0E-20")),
    ("{{ value|floatformat }}", Decimal("0.0000")),
    ("{{ value|floatformat:2 }}", Decimal("1E-10")),
    ("{{ value|floatformat:2 }}", Decimal("NaN")),
    ("{{ value|floatformat:2 }}", Decimal("Infinity")),
    ("{{ value|floatformat:2 }}", "nan"),
    ("{{ value|floatformat:2 }}", 1.5),
    ("{{ value|floatformat:-3 }}", Decimal("34.23234")),
    ("{{ value|floatformat:'2g' }}", Decimal("12345.6789")),
    ("{{ value|floatformat:2 }}", None),
    ("{{ value|floatformat:2 }}", ""),
]
for src, value in cases:
    try:
        out = Template(src).render(Context({"value": value}))
    except (ValueError, TypeError, ArithmeticError) as e:
        out = "%s: %s" % (type(e).__name__, e)
    print("%-32s %-40r -> %r" % (src, value if not isinstance(value, StrDecimal) else "StrDecimal()", out))
