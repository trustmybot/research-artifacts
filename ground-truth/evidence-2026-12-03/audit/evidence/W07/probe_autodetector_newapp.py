"""Autodetector-level probe of the reviewers' cross-app claim: subclass in an app with no migrations yet."""
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.graph import MigrationGraph
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ModelState, ProjectState
from django.db.migrations.loader import MigrationLoader
from django.db.migrations.migration import Migration

def state(models_):
    s = ProjectState()
    for m in models_:
        s.add_model(m)
    return s

before = state([ModelState('library', 'readable', [('id', models.AutoField(primary_key=True)), ('title', models.CharField(max_length=200))])])
after = state([
    ModelState('library', 'readable', [('id', models.AutoField(primary_key=True))]),
    ModelState('store', 'book', [('title', models.CharField(max_length=200))], bases=('library.readable',)),
])
graph = MigrationGraph()
graph.add_node(('library', '0001_initial'), Migration('0001_initial', 'library'))
changes = MigrationAutodetector(before, after, MigrationQuestioner({'ask_initial': True})).changes(graph)
for app, migs in sorted(changes.items()):
    for m in migs:
        print(app, m.name, 'deps=', m.dependencies, 'ops=', [type(o).__name__ for o in m.operations])
# Assemble the graph as makemigrations would write it, then ask for a plan.
for app, migs in changes.items():
    for m in migs:
        graph.add_node((app, m.name), m)
for app, migs in changes.items():
    for m in migs:
        for dep in m.dependencies:
            if dep[1] == '__first__':
                dep = (dep[0], changes[dep[0]][0].name)
            graph.add_dependency(m, (app, m.name), dep)
try:
    graph.ensure_not_cyclic()
    print('plan:', graph.forwards_plan(('store', changes['store'][0].name)))
except Exception as e:
    print('plan error:', type(e).__name__, e)
