import django
from django.conf import settings

settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=[],
)
django.setup()

from django.db import connection, migrations, models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.graph import MigrationGraph
from django.db.migrations.migration import Migration
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ProjectState


def apply(state, app, ops):
    m = Migration('m', app)
    m.operations = ops
    with connection.schema_editor(atomic=True) as ed:
        return m.apply(state, ed)


def unapply(state, app, ops):
    m = Migration('m', app)
    m.operations = ops
    with connection.schema_editor(atomic=True) as ed:
        return m.unapply(state, ed)


def cols(table):
    with connection.cursor() as c:
        return [ci.name for ci in connection.introspection.get_table_description(c, table)]


def tables():
    with connection.cursor() as c:
        return sorted(connection.introspection.table_names(c))


def attempt(label, fn):
    try:
        print('  %s -> OK %r' % (label, fn()))
    except Exception as e:
        print('  %s -> %s: %s' % (label, type(e).__name__, str(e).splitlines()[0]))

app = 'xa'
state = apply(ProjectState(), app, [
    migrations.CreateModel('Node', [
        ('id', models.AutoField(primary_key=True)),
        ('parent', models.ForeignKey('xa.Node', models.CASCADE, null=True)),
        ('peers', models.ManyToManyField('xa.Node')),
    ], options={'db_table': 'MixedCase_Node'}),
    migrations.CreateModel('NodeProxy', [], options={'proxy': True}, bases=('xa.node',)),
])
print('tables before:', tables())
new = apply(state, app, [migrations.RenameModel('Node', 'Vertex')])
print('tables after:', tables())
print('through cols:', cols('MixedCase_Node_peers'))
V = new.apps.get_model(app, 'Vertex')
def use():
    a = V.objects.create(); b = V.objects.create(parent=a); a.peers.add(b)
    return sorted(V.objects.filter(peers=b).values_list('pk', flat=True)), b.parent_id
attempt('Vertex self-FK + self-M2M use', use)
old = unapply(state, app, [migrations.RenameModel('Node', 'Vertex')])
print('after unapply through cols:', cols('MixedCase_Node_peers'))
N = state.apps.get_model(app, 'Node')
attempt('Node peers after unapply', lambda: sorted(N.objects.filter(peers__isnull=False).values_list('pk', flat=True)))
