import os
import shutil
import sys

import django
from django.conf import settings

WORK = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work', sys.argv[1] if len(sys.argv) > 1 else os.path.basename(sys.path[0]))
settings.configure(STATIC_URL='/static/', STATIC_ROOT=WORK, INSTALLED_APPS=['django.contrib.staticfiles'])
django.setup()
from django.contrib.staticfiles.storage import ManifestStaticFilesStorage
from django.core.files.storage import FileSystemStorage


def scenario(label, files, passes=None):
    src = os.path.join(WORK, 'src')
    root = os.path.join(WORK, 'root')
    shutil.rmtree(WORK, ignore_errors=True)
    os.makedirs(src)
    os.makedirs(root)
    for n, c in files.items():
        for d in (src, root):
            with open(os.path.join(d, n), 'w') as fh:
                fh.write(c)
    source = FileSystemStorage(location=src)
    storage = ManifestStaticFilesStorage(location=root, base_url='/static/')
    if passes is not None:
        storage.max_post_process_passes = passes
    paths = {n: (source, n) for n in files}
    out = []
    for name, hashed, processed in storage.post_process(paths):
        kind = type(processed).__name__ if isinstance(processed, Exception) else 'ok'
        known = storage.hash_key(storage.clean_name(name)) in storage.hashed_files
        out.append('%s:%s:in_hashed_files=%s' % (name, kind, known))
    print(label)
    for o in out:
        print('   ', o)
    shutil.rmtree(WORK, ignore_errors=True)


scenario('nested css (a imports b, b uses c.png)', {
    'a.css': '@import url("b.css");',
    'b.css': 'body { background: url("c.png"); }',
    'c.png': 'png',
})
scenario('circular css, max_post_process_passes=2', {
    'x.css': '@import url("y.css");',
    'y.css': '@import url("x.css");',
}, passes=2)
scenario('css referencing missing file', {
    'd.css': 'body { background: url("missing.png"); }',
    'e.css': '@import url("d.css");',
})
