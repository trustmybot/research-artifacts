import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['django.contrib.admindocs'])
django.setup()
from django.contrib.admindocs import utils

cases = {
    'single line': 'Single line docstring.',
    'issue (text on first line)': 'test tests something.\n    body line\n    ',
    'trailing spaces': 'Title   \n\n    body   \n',
    'whitespace only': '   \n   ',
}
for label, doc in cases.items():
    try:
        print(label, '-> parse_docstring', repr(utils.parse_docstring(doc)))
    except ValueError as e:
        print(label, '-> parse_docstring ERROR ValueError', e)
print('has trim_docstring:', hasattr(utils, 'trim_docstring'))
