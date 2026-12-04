import django
from django.conf import settings
settings.configure(TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates"}])
django.setup()
from decimal import Decimal
from django.template import Template, Context
t = Template("{{ value|floatformat:20 }}")
for v in [Decimal("42.12345678901234567890"), "42.12345678901234567890", 42.1, "abc"]:
    print(repr(v), "->", repr(t.render(Context({"value": v}))))
