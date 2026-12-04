"""Probe django.utils.html.escape / urlize and the urlize template filter on one
django__django-11276 tree. Run with PYTHONPATH=<tree>."""
from django.conf import settings

settings.configure(TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates'}])
import django  # noqa: E402

django.setup()
from django.template import Context, Engine  # noqa: E402
from django.utils.html import escape, urlize  # noqa: E402

INPUTS = [
    ('urlize', 'Check http://example.com&#x29;'),
    ('urlize', 'Search http://example.com/?a=1&#38;b=2 now'),
    ('urlize', 'Go to http://example.com/a&#x2F;b.'),
    ('urlize', 'http://example.com/?q=it&#x27;s'),
    ('urlize', 'http://example.com/?q=it&#39;s'),
    ('urlize', 'http://example.com/?x=1&amp;y=&lt;2&gt;'),
    ('urlize', 'http://example.com/?q=caf&eacute;'),
    ('urlize', 'www.example.com/?q=a&#x26;b'),
    ('urlize', "'http://example.com'"),
    ('escape', "It's <b>&\""),
]
for kind, text in INPUTS:
    out = urlize(text) if kind == 'urlize' else escape(text)
    print('%-6s %-50r -> %r' % (kind, text, out))

engine = Engine()
tpl = engine.from_string('{{ v|urlize }}')
for v in ['Search http://example.com/?a=1&b=2 now', "Read http://example.com/it's"]:
    print('filter %-50r -> %r' % (v, tpl.render(Context({'v': v}))))
