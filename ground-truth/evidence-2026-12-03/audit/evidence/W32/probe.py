import os
import sys
import tempfile
import traceback
from pathlib import Path

work = Path(tempfile.mkdtemp()).resolve()
os.chdir(work)
(work / "tpl").mkdir()
(work / "tpl" / "page.html").write_text("hello {{ name }}")
(work / "  ").mkdir()
(work / "  " / "ws.html").write_text("ws v1")

case = sys.argv[1]
if case == "none_dir":
    dirs = [str(work / "tpl"), None]
elif case == "whitespace_dir":
    dirs = ["  "]

import django
from django.conf import settings

settings.configure(
    DEBUG=False,
    INSTALLED_APPS=[],
    TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates", "DIRS": dirs}],
)
django.setup()

from django.template.loader import render_to_string
from django.utils.autoreload import StatReloader, autoreload_started, file_changed


def show(label, fn):
    try:
        print("%s -> %r" % (label, fn()))
    except Exception as e:
        print("%s -> %s: %s" % (label, type(e).__name__, e))


print("DIRS =", dirs)
if case == "none_dir":
    show("render_to_string('page.html')", lambda: render_to_string("page.html", {"name": "x"}))
    reloader = StatReloader()
    show("autoreload_started.send (what runserver does at start)", lambda: [r[1] for r in autoreload_started.send(sender=reloader)])
    show("watched template dirs", lambda: sorted(str(p) for p, g in reloader.directory_globs.items()))
    show("file_changed.send for tpl/page.html", lambda: [r[1] for r in file_changed.send(sender=reloader, file_path=work / "tpl" / "page.html")])
elif case == "whitespace_dir":
    show("render_to_string('ws.html') first", lambda: render_to_string("ws.html"))
    (work / "  " / "ws.html").write_text("ws v2")
    results = file_changed.send(sender=StatReloader(), file_path=work / "  " / "ws.html")
    print("file_changed receivers returned", [r[1] for r in results], "(True = template change handled, loaders reset, no restart)")
    show("render_to_string('ws.html') after edit", lambda: render_to_string("ws.html"))
