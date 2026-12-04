"""Real-project probe: write models v1, makemigrations+migrate, write models v2, makemigrations+migrate.
Run with PYTHONPATH=<django tree>. Each scenario runs in a fresh temp project with SQLite."""
import os
import subprocess
import sys
import tempfile
import textwrap

SETTINGS = textwrap.dedent('''
    SECRET_KEY = 'x'
    INSTALLED_APPS = [%s]
    DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': 'db.sqlite3'}}
    USE_TZ = False
''')

SCENARIOS = {
    'S1 cross-app: library.Readable.title moved to new shop.Book(Readable)': (
        ['library', 'shop'],
        {'library': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n", 'shop': "class Shelf(models.Model):\n    pass\n"},
        {'library': "class Readable(models.Model):\n    pass\n",
         'shop': "from library.models import Readable\nclass Shelf(models.Model):\n    pass\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n"},
    ),
    'S2 cross-app, two fields (SWE-ABS test shape) end to end': (
        ['a', 'b'],
        {'a': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n    subtitle = models.CharField(max_length=100)\n", 'b': "class Shelf(models.Model):\n    pass\n"},
        {'a': "class Readable(models.Model):\n    pass\n",
         'b': "from a.models import Readable\nclass Shelf(models.Model):\n    pass\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n    subtitle = models.CharField(max_length=100)\n"},
    ),
    'S8 cross-app, subclass in a brand-new app (store added to INSTALLED_APPS at v2)': (
        ['library', 'store'],
        {'library': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n"},
        {'library': "class Readable(models.Model):\n    pass\n",
         'store': "from library.models import Readable\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n"},
    ),
    'S3 same app, issue case': (
        ['app'],
        {'app': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n"},
        {'app': "class Readable(models.Model):\n    pass\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n"},
    ),
    'S4 same app, Meta.indexes on the moved field': (
        ['app'],
        {'app': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n    class Meta:\n        indexes = [models.Index(fields=['title'], name='readable_title_idx')]\n"},
        {'app': "class Readable(models.Model):\n    pass\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n"},
    ),
    'S5 same app, unique_together including the moved field': (
        ['app'],
        {'app': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n    author = models.CharField(max_length=200)\n    class Meta:\n        unique_together = [('title', 'author')]\n"},
        {'app': "class Readable(models.Model):\n    author = models.CharField(max_length=200)\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n"},
    ),
    'S6 same app, index_together including the moved field': (
        ['app'],
        {'app': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n    author = models.CharField(max_length=200)\n    class Meta:\n        index_together = [('title', 'author')]\n"},
        {'app': "class Readable(models.Model):\n    author = models.CharField(max_length=200)\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n"},
    ),
    'S7 two-level: new Novel(Book(Readable)) in same app, title moved from Readable to Novel': (
        ['app'],
        {'app': "class Readable(models.Model):\n    title = models.CharField(max_length=200)\nclass Book(Readable):\n    pages = models.IntegerField()\n"},
        {'app': "class Readable(models.Model):\n    pass\nclass Book(Readable):\n    pages = models.IntegerField()\nclass Novel(Book):\n    title = models.CharField(max_length=200)\n"},
    ),
}


def write_models(root, apps, models):
    for app in apps:
        d = os.path.join(root, app)
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, '__init__.py'), 'a').close()
        with open(os.path.join(d, 'models.py'), 'w') as f:
            f.write('from django.db import models\n' + models.get(app, ''))


def manage(root, *args):
    env = dict(os.environ, DJANGO_SETTINGS_MODULE='settings', PYTHONPATH=root + os.pathsep + os.environ['PYTHONPATH'])
    code = 'import sys; from django.core.management import execute_from_command_line; execute_from_command_line(sys.argv)'
    p = subprocess.run([sys.executable, '-W', 'ignore', '-c', code] + list(args), cwd=root, env=env,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    out = p.stdout.strip().splitlines()
    errs = [l for l in out if 'Error' in l]
    tail = (errs or [l for l in out if l.strip()])[-1:] if p.returncode else out
    return p.returncode, tail


def migration_files(root, apps):
    found = set()
    for app in apps:
        d = os.path.join(root, app, 'migrations')
        if os.path.isdir(d):
            found |= {(app, fn) for fn in os.listdir(d) if fn.startswith('0') and fn.endswith('.py')}
    return found


def show_migrations(root, files):
    for app, fn in sorted(files):
        src = open(os.path.join(root, app, 'migrations', fn)).read()
        deps = src.split('dependencies = ', 1)[1].split(']', 1)[0] + ']'
        ops = [l.strip() for l in src.splitlines() if l.strip().startswith('migrations.') and '(' in l]
        print('    %s/%s deps=%s ops=%s' % (app, fn, ' '.join(deps.split()), ops))


def write_settings(root, apps):
    with open(os.path.join(root, 'settings.py'), 'w') as f:
        f.write(SETTINGS % ', '.join(repr(a) for a in apps))


for name, (apps, v1, v2) in SCENARIOS.items():
    print('##', name)
    root = tempfile.mkdtemp()
    v1_apps = [a for a in apps if a in v1]
    write_settings(root, v1_apps)
    write_models(root, v1_apps, v1)
    rc, out = manage(root, 'makemigrations', *v1_apps)
    rc2, out2 = manage(root, 'migrate')
    print('  v1 apps=%s makemigrations rc=%s, migrate rc=%s %s' % (v1_apps, rc, rc2, out2[-1:] if rc2 else ''))
    before = migration_files(root, apps)
    write_settings(root, apps)
    write_models(root, apps, v2)
    rc, out = manage(root, 'makemigrations', *apps)
    print('  v2 makemigrations rc=%s' % rc, out if rc else '')
    show_migrations(root, migration_files(root, apps) - before)
    rc, out = manage(root, 'migrate')
    print('  v2 migrate rc=%s' % rc, out[-1:] if rc else 'OK')
