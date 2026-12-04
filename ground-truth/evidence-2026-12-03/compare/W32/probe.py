import django
from django.conf import settings
settings.configure(TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates", "DIRS": ["", "  ", "valid_dir"]}])
django.setup()
from pathlib import Path
from django.template import autoreload
dirs = autoreload.get_template_directories()
cwd = Path.cwd()
print(sorted(repr(str(d.relative_to(cwd)) if d != cwd else "<cwd>") for d in dirs))
print("cwd in dirs:", cwd in dirs)
print("template_changed(cwd/'app.py'):", autoreload.template_changed(None, cwd / "app.py"))
