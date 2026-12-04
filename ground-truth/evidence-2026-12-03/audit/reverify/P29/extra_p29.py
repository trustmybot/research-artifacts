from decimal import Decimal

from django.conf import settings

settings.configure(USE_L10N=True, USE_THOUSAND_SEPARATOR=True, USE_I18N=True, LANGUAGE_CODE='de',
                   TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates'}])
import django  # noqa: E402

django.setup()

from django.template import Context, Template  # noqa: E402
from django.utils import formats, translation  # noqa: E402
from django.utils.numberformat import format as nformat  # noqa: E402


def show(label, fn):
    try:
        r = fn()
        print('%-70s -> %r' % (label, r))
    except Exception as e:
        print('%-70s -> EXC %s: %s' % (label, type(e).__name__, e))


with translation.override('de'):
    for v in ['1e-250', '-1e-250', '0.0004', '1234567.0000001']:
        show('de localize number_format(%s, 3)' % v, lambda v=v: formats.number_format(Decimal(v), 3))
    show('de template floatformat 1e-250:3', lambda: Template('{{ v|floatformat:3 }}').render(Context({'v': Decimal('1e-250')})))
show('nformat(1e-250, "<b>", 2)', lambda: nformat(Decimal('1e-250'), '<b>', 2))
show('template {{ v }} with v=nformat(1e-250,"<b>",2)', lambda: Template('{{ v }}').render(Context({'v': nformat(Decimal('1e-250'), '<b>', 2)})))
show('nformat(Decimal("1e-250"), ".", 2) + "x" type', lambda: type(nformat(Decimal('1e-250'), '.', 2) + 'x').__name__)
show('nformat(Decimal("0.00999"), ".", 2)', lambda: nformat(Decimal('0.00999'), '.', 2))
show('nformat(Decimal("0.01"), ".", 2)', lambda: nformat(Decimal('0.01'), '.', 2))
show('nformat(Decimal("-0.0099"), ".", 2)', lambda: nformat(Decimal('-0.0099'), '.', 2))
show('nformat(Decimal("-0.5"), ".", 1)', lambda: nformat(Decimal('-0.05'), '.', 1))
