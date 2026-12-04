import os
import subprocess
import sys
import tempfile

SETTINGS = (
    "SECRET_KEY = 'x'\n"
    "INSTALLED_APPS = ['app']\n"
    "DATABASES = {'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': 'db.sqlite3'}}\n"
    "USE_TZ = False\n"
)

SCENARIOS = [
    (
        "field only",
        "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n",
        "class Readable(models.Model):\n    pass\n\n\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n",
    ),
    (
        "field in Meta.indexes",
        "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n\n    class Meta:\n"
        "        indexes = [models.Index(fields=['title'], name='readable_title_idx')]\n",
        "class Readable(models.Model):\n    pass\n\n\nclass Book(Readable):\n    title = models.CharField(max_length=200)\n",
    ),
    (
        "field in unique_together",
        "class Readable(models.Model):\n    title = models.CharField(max_length=200)\n"
        "    author = models.CharField(max_length=200)\n\n    class Meta:\n        unique_together = [('title', 'author')]\n",
        "class Readable(models.Model):\n    author = models.CharField(max_length=200)\n\n\n"
        "class Book(Readable):\n    title = models.CharField(max_length=200)\n",
    ),
]

RUNNER = "import sys; from django.core.management import execute_from_command_line; execute_from_command_line(sys.argv)"


def write_models(root, body):
    folder = os.path.join(root, "app")
    os.makedirs(folder, exist_ok=True)
    open(os.path.join(folder, "__init__.py"), "a").close()
    with open(os.path.join(folder, "models.py"), "w") as handle:
        handle.write("from django.db import models\n\n\n" + body)


def manage(root, *args):
    env = dict(os.environ, DJANGO_SETTINGS_MODULE="settings", PYTHONPATH=root + os.pathsep + os.environ["PYTHONPATH"])
    done = subprocess.run(
        [sys.executable, "-W", "ignore", "-c", RUNNER] + list(args),
        cwd=root, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True,
    )
    if done.returncode == 0:
        return "ok"
    errors = [line for line in done.stdout.splitlines() if "Error" in line]
    return errors[-1].split(":")[0].split(".")[-1] if errors else "failed"


for label, before, after in SCENARIOS:
    root = tempfile.mkdtemp(dir=os.getcwd())
    with open(os.path.join(root, "settings.py"), "w") as handle:
        handle.write(SETTINGS)
    write_models(root, before)
    first = (manage(root, "makemigrations", "app"), manage(root, "migrate"))
    write_models(root, after)
    second = (manage(root, "makemigrations", "app"), manage(root, "migrate"))
    print("RESULT %s: first makemigrations=%s migrate=%s, after the move makemigrations=%s migrate=%s" % ((label,) + first + second))
