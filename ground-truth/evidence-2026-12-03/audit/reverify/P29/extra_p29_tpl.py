from decimal import Decimal

from django.conf import settings

settings.configure(USE_L10N=False, USE_THOUSAND_SEPARATOR=False, DECIMAL_SEPARATOR='&',
                   TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates'}])
import django  # noqa: E402

django.setup()

from django.template import Context, Template  # noqa: E402

for v in ['1e-250', '0.5', '1.25']:
    for tpl in ['{{ v|floatformat:2 }}', '{% load l10n %}{{ v|localize }}']:
        out = Template(tpl).render(Context({'v': Decimal(v)}))
        print('DECIMAL_SEPARATOR="&" %-40s v=%-7s -> %r' % (tpl, v, out))
