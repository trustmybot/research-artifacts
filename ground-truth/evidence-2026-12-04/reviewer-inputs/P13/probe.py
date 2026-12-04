import io
import os
import shutil
import sys

import django
from django.conf import settings

WORK = os.path.join(os.environ['PROBE_WORK'], sys.argv[1])
SRC = os.path.join(WORK, 'src')
ROOT = os.path.join(WORK, 'root')
settings.configure(
    STATIC_URL='/static/',
    STATIC_ROOT=ROOT,
    STATICFILES_DIRS=[SRC],
    STATICFILES_STORAGE='django.contrib.staticfiles.storage.ManifestStaticFilesStorage',
    INSTALLED_APPS=['django.contrib.staticfiles'],
)
django.setup()
from django.core.management import call_command

FILES = {
    'x.css': '@import url("y.css");',
    'y.css': '@import url("x.css");',
    'plain.txt': 'text',
}
for verbosity in (1, 2):
    shutil.rmtree(WORK, ignore_errors=True)
    os.makedirs(SRC)
    for name, content in FILES.items():
        with open(os.path.join(SRC, name), 'w') as fh:
            fh.write(content)
    out = io.StringIO()
    try:
        call_command('collectstatic', interactive=False, verbosity=verbosity, stdout=out)
        result = 'finished'
    except RuntimeError as e:
        result = 'RuntimeError: %s' % e
    print('collectstatic verbosity=%d -> %s' % (verbosity, result))
    for line in out.getvalue().splitlines():
        print('    stdout:', line.replace(WORK, '<work>'))
    print('    files in STATIC_ROOT:', sorted(os.listdir(ROOT)))
shutil.rmtree(WORK, ignore_errors=True)
