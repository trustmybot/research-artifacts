"""Measure the P13 (django-14053) remark: `name in adjustable_paths` is a list lookup, quadratic in file count.
Run with PYTHONPATH=<tree>. Counts string comparisons made by list membership tests (via a str subclass whose
__eq__ counts calls) and times post_process() with plain str names at two sizes."""
import hashlib
import json
import os
import shutil
import statistics
import sys
import tempfile
import time

import django
from django.conf import settings

WORK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')
os.makedirs(WORK, exist_ok=True)
settings.configure(SECRET_KEY='x', STATIC_URL='/static/', STATIC_ROOT=WORK, INSTALLED_APPS=['django.contrib.staticfiles'])
django.setup()

from django.contrib.staticfiles.storage import ManifestStaticFilesStorage
from django.core.files.storage import FileSystemStorage

EQ = {'n': 0}


class CountingName(str):
    __hash__ = str.__hash__

    def __eq__(self, other):
        EQ['n'] += 1
        return str.__eq__(self, other)


def make_source(n):
    src = tempfile.mkdtemp(prefix='src%d_' % n, dir=WORK)
    os.makedirs(os.path.join(src, 'css'))
    for i in range(n):
        with open(os.path.join(src, 'css', 'f%05d.css' % i), 'w') as f:
            f.write('body { color: #%06x; }\n' % i)
    return src


def run(src, n, counting):
    dst = tempfile.mkdtemp(prefix='dst%d_' % n, dir=WORK)
    try:
        source = FileSystemStorage(location=src)
        storage = ManifestStaticFilesStorage(location=dst)
        mk = CountingName if counting else str
        paths = {mk('css/f%05d.css' % i): (source, 'css/f%05d.css' % i) for i in range(n)}
        EQ['n'] = 0
        t = time.perf_counter()
        results = list(storage.post_process(paths))
        elapsed = time.perf_counter() - t
        digest = hashlib.md5(json.dumps(sorted((str(a), str(b), repr(c)) for a, b, c in results)).encode()).hexdigest()[:12]
        return EQ['n'], elapsed, len(results), digest
    finally:
        shutil.rmtree(dst)


out = {}
for n in (500, 2000, 8000):
    src = make_source(n)
    try:
        if n <= 2000:
            eq, _, nres, dig = run(src, n, True)
        else:
            eq, _, nres, dig = run(src, n, False)
            eq = None
        times = [run(src, n, False)[1] for _ in range(5 if n <= 2000 else 3)]
        names = ['css/f%05d.css' % i for i in range(n)]
        t = time.perf_counter()
        for name in names:
            name in names
        one_scan = time.perf_counter() - t
        out[n] = dict(files=n, eq_comparisons=eq, post_process_median_s=round(statistics.median(times), 4),
                      yielded=nres, value_digest=dig,
                      one_membership_pass_over_all_names_s=round(one_scan, 4))
    finally:
        shutil.rmtree(src)
print('RESULT ' + json.dumps(out))
