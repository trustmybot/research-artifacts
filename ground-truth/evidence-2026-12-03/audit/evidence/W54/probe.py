import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import django
from django.conf import settings
settings.configure(ROOT_URLCONF='probe_urls', INSTALLED_APPS=['django.contrib.admindocs'])
django.setup()
from django.contrib.admindocs.utils import parse_docstring, parse_rst
from django.test.utils import captured_stderr
issue_example = 'test tests something.\n\t'
for doc in ['A simple one-line docstring.', issue_example, 'Summary.\n\n', 'test tests something.\n    more text\n']:
    try:
        title, body, meta = parse_docstring(doc)
        with captured_stderr() as err:
            html = parse_rst(title, 'view')
        print(repr(doc), '->', (title, body, meta), '| parse_rst(title):', repr(html), '| stderr:', repr(err.getvalue()))
    except Exception as e:
        print(repr(doc), '-> %s: %s' % (type(e).__name__, e))
