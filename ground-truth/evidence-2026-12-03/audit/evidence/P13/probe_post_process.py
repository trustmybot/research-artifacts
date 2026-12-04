"""Public-API probe for django-14053: collectstatic and ManifestStaticFilesStorage.post_process().

Runs in the tree on PYTHONPATH, using the tree's own staticfiles test project dirs and contrib.admin's static files.
"""
import collections
import os
import shutil
import sys
import tempfile
from io import StringIO

import django
from django.conf import settings

TESTS = os.path.join(os.path.dirname(os.path.dirname(django.__file__)), 'tests', 'staticfiles_tests', 'project')
ROOT = tempfile.mkdtemp(prefix='p14053_')

settings.configure(
    INSTALLED_APPS=['django.contrib.admin', 'django.contrib.auth', 'django.contrib.contenttypes',
                    'django.contrib.messages', 'django.contrib.sessions', 'django.contrib.staticfiles'],
    STATIC_URL='/static/',
    STATIC_ROOT=os.path.join(ROOT, 'static'),
    STATICFILES_STORAGE='django.contrib.staticfiles.storage.ManifestStaticFilesStorage',
    DATABASES={},
    SECRET_KEY='x',
)
django.setup()
from django.contrib.staticfiles import storage as sf_storage  # noqa: E402
from django.contrib.staticfiles.storage import ManifestStaticFilesStorage  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.test.utils import override_settings  # noqa: E402


class ConsumerStorage(ManifestStaticFilesStorage):
    """A subclass that looks up each yielded original name with the public url() as it arrives."""
    log = []

    def post_process(self, paths, dry_run=False, **options):
        for name, hashed_name, processed in super().post_process(paths, dry_run, **options):
            if processed and not isinstance(processed, Exception):
                try:
                    ok = self.url(name) == self.base_url + hashed_name
                except ValueError:
                    ok = 'ValueError'
                ConsumerStorage.log.append((name, ok))
            yield name, hashed_name, processed


class CssOnlyUrlStorage(ManifestStaticFilesStorage):
    """A subclass that calls the public url() (unguarded) for each yielded .css file only."""
    log = []

    def post_process(self, paths, dry_run=False, **options):
        for name, hashed_name, processed in super().post_process(paths, dry_run, **options):
            if processed is True and name.endswith('.css'):
                CssOnlyUrlStorage.log.append((name, self.url(name)))
            yield name, hashed_name, processed


sys.modules['probe_consumer'] = sys.modules[__name__]


def collect(label, dirs, storage=None, apps_static=True, verbosity=1, clean=True):
    if clean:
        shutil.rmtree(settings.STATIC_ROOT, ignore_errors=True)
    kw = {'STATICFILES_DIRS': dirs}
    if storage:
        kw['STATICFILES_STORAGE'] = storage
    if not apps_static:
        kw['STATICFILES_FINDERS'] = ['django.contrib.staticfiles.finders.FileSystemFinder']
    out, err = StringIO(), StringIO()
    with override_settings(**kw):
        try:
            call_command('collectstatic', interactive=False, verbosity=verbosity, stdout=out, stderr=err)
            exc = None
        except Exception as e:  # collectstatic re-raises post-processing errors
            exc = '%s: %s' % (type(e).__name__, e)
        manifest = dict(sf_storage.staticfiles_storage.hashed_files)
    return out.getvalue(), err.getvalue(), exc, manifest


print('--- A: collectstatic with contrib.admin static files (the issue example)')
out, err, exc, manifest = collect('A', [], verbosity=2)
pp = [l for l in out.splitlines() if l.startswith('Post-processed')]
names = collections.Counter(l.split("'")[1] for l in pp)
print('  post-processed lines:', len(pp), ' distinct files:', len(names), ' max per file:', max(names.values()))
bad = [l for l in pp if manifest.get(l.split("'")[1]) != l.split("'")[3]]
print('  lines whose hashed name differs from the final manifest entry:', len(bad))
print('  summary:', out.strip().splitlines()[-1])
for f in ('admin/css/base.css', 'admin/css/dashboard.css'):
    print('  ', [l for l in pp if "'%s'" % f in l])

print('--- B: post_process() yield sequence on the documents dir (direct call, as a subclass/consumer sees it)')
with override_settings(STATICFILES_DIRS=[os.path.join(TESTS, 'documents')],
                       STATICFILES_FINDERS=['django.contrib.staticfiles.finders.FileSystemFinder']):
    from django.contrib.staticfiles import finders
    found = {}
    for finder in finders.get_finders():
        for path, st in finder.list(['*.ignoreme']):
            found.setdefault(path, (st, path))
    st = sf_storage.staticfiles_storage
    shutil.rmtree(settings.STATIC_ROOT, ignore_errors=True)
    os.makedirs(settings.STATIC_ROOT)
    for path, (src, p) in found.items():
        with src.open(p) as fh:
            st.save(path, fh)
    seq = [(n, h, (type(p).__name__ if isinstance(p, Exception) else p))
           for n, h, p in st.post_process(found, dry_run=False)]
    for row in seq:
        print('   ', row)

print('--- C: import loop (max post-process passes exceeded)')
out, err, exc, _ = collect('C', [os.path.join(TESTS, 'loop')], apps_static=False, verbosity=2)
print('  stdout:', [l for l in out.splitlines() if l.strip()])
print('  stderr:', [l for l in err.splitlines() if l.strip()])
print('  raised:', exc)

print('--- D: faulty css (missing @import target)')
out, err, exc, _ = collect('D', [os.path.join(TESTS, 'faulty')], apps_static=False, verbosity=2)
print('  stdout:', [l for l in out.splitlines() if l.strip()])
print('  stderr:', [l for l in err.splitlines() if l.strip()])
print('  raised:', exc)

print('--- E: subclass that calls url() (guarded) on each yielded file while iterating')
ConsumerStorage.log.clear()
out, err, exc, _ = collect('E', [os.path.join(TESTS, 'documents')], storage='probe_consumer.ConsumerStorage',
                           apps_static=False)
adj = {n for n in dict(ConsumerStorage.log) if n.endswith('.css')}
res = collections.Counter(('css (adjustable)' if n in adj else 'other', str(ok)) for n, ok in ConsumerStorage.log)
print('  raised:', exc)
for k in sorted(res):
    print('  ', k, res[k])

print('--- F: second collectstatic run over an existing STATIC_ROOT (admin)')
collect('F1', [])
out, err, exc, manifest = collect('F2', [], verbosity=2, clean=False)
pp = [l for l in out.splitlines() if l.startswith('Post-processed')]
print('  post-processed lines:', len(pp), ' distinct:', len({l.split("'")[1] for l in pp}), ' raised:', exc)

print('--- G: subclass calling url() unguarded on each yielded .css file only, via collectstatic')
CssOnlyUrlStorage.log.clear()
out, err, exc, _ = collect('G', [os.path.join(TESTS, 'documents')], storage='probe_consumer.CssOnlyUrlStorage',
                           apps_static=False)
print('  raised:', exc)
print('  url() calls that returned:', len(CssOnlyUrlStorage.log), CssOnlyUrlStorage.log[:2])
