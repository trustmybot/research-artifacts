import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[])
django.setup()
from django.db import models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.graph import MigrationGraph
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ModelState, ProjectState


def readable(with_title):
    fields = [('id', models.AutoField(primary_key=True))]
    if with_title:
        fields.append(('title', models.CharField(max_length=200)))
    return ModelState('app', 'Readable', fields)


def book(app):
    return ModelState(app, 'Book', [('title', models.CharField(max_length=200))], bases=('app.readable',))


def run(label, before, after, graph_leaves=None):
    frm, to = ProjectState(), ProjectState()
    for m in before:
        frm.add_model(m)
    for m in after:
        to.add_model(m)
    graph = MigrationGraph()
    for app in ('app', 'other'):
        graph.add_node((app, '0001_initial'), None)
    ad = MigrationAutodetector(frm, to, MigrationQuestioner({'ask_initial': True}))
    changes = ad.changes(graph=graph)
    print(label)
    for app, migs in sorted(changes.items()):
        for m in migs:
            print('  ', app, m.name, 'deps', sorted(m.dependencies), 'ops', [type(o).__name__ + ':' + getattr(o, 'name', '') for o in m.operations])


run('1 issue: same app', [readable(True)], [readable(False), book('app')])
run('2 subclass in another app', [readable(True)], [readable(False), book('other')])
author = ModelState('app', 'Author', [('id', models.AutoField(primary_key=True))])
run('3 same app plus an unrelated new model', [readable(True)], [readable(False), author, book('app')])
