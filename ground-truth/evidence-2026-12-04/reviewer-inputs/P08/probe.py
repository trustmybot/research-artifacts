import os
import sys
import tempfile
import textwrap

import django
from django.conf import settings

work = tempfile.mkdtemp(prefix='p08-')
app = os.path.join(work, 'shop')
os.makedirs(os.path.join(app, 'migrations'))


def write(relpath, text):
    with open(os.path.join(app, relpath), 'w') as f:
        f.write(textwrap.dedent(text))


write('__init__.py', '')
write('migrations/__init__.py', '')
write('ops.py', '''
    from django.db import migrations


    class ElidableUniqueTogether(migrations.AlterUniqueTogether):
        elidable = True


    class ElidableNote(migrations.operations.base.Operation):
        elidable = True
        reduces_to_sql = False
        reversible = True

        def state_forwards(self, app_label, state):
            pass

        def database_forwards(self, app_label, schema_editor, from_state, to_state):
            pass

        def database_backwards(self, app_label, schema_editor, from_state, to_state):
            pass

        def describe(self):
            return 'note'
''')
write('models.py', '''
    from django.db import models


    class Item(models.Model):
        a = models.IntegerField()
        b = models.IntegerField()

        class Meta:
            unique_together = {('a', 'b')}
            index_together = {('a', 'b')}
''')
write('migrations/0001_initial.py', '''
    from django.db import migrations, models


    class Migration(migrations.Migration):
        initial = True
        dependencies = []
        operations = [
            migrations.CreateModel('Item', [
                ('id', models.AutoField(primary_key=True)),
                ('a', models.IntegerField()),
                ('b', models.IntegerField()),
            ]),
        ]
''')
VARIANT = sys.argv[1]
FULL = VARIANT.endswith('_full')
SECOND = {
    'elidable_subclass': "shop.ops.ElidableUniqueTogether('item', {('a', 'b')})",
    'stock': "migrations.AlterUniqueTogether('item', {('a', 'b')})",
    'runpython_between': "migrations.AlterUniqueTogether('item', {('a', 'b')}),\n"
                         "            migrations.RunPython(migrations.RunPython.noop, migrations.RunPython.noop, elidable=True)",
    'custom_op_between': "migrations.AlterUniqueTogether('item', {('a', 'b')}),\n"
                         "            shop.ops.ElidableNote()",
}[VARIANT.replace('_full', '')]
write('migrations/0002_unique.py', '''
    import shop.ops
    from django.db import migrations


    class Migration(migrations.Migration):
        dependencies = [('shop', '0001_initial')]
        operations = [
            %s,
        ]
''' % SECOND)
write('migrations/0003_index.py', '''
    from django.db import migrations


    class Migration(migrations.Migration):
        dependencies = [('shop', '0002_unique')]
        operations = [
            migrations.AlterIndexTogether('item', {('a', 'b')}),
        ]
''')
sys.path.insert(0, work)

settings.configure(
    INSTALLED_APPS=['shop'],
    DATABASES={
        'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': os.path.join(work, 'unsquashed.sqlite3')},
    },
    DEFAULT_AUTO_FIELD='django.db.models.AutoField',
)
django.setup()

from django.core.management import call_command
from django.db import connection


def schema(label):
    with connection.cursor() as cursor:
        constraints = connection.introspection.get_constraints(cursor, 'shop_item')
    rows = sorted(
        (tuple(c['columns']), 'unique' if c['unique'] else 'index')
        for c in constraints.values() if not c['primary_key'] and c['columns']
    )
    print('%s: shop_item indexes/constraints = %s' % (label, rows))
    return rows


print('variant:', VARIANT)
call_command('migrate', verbosity=0)
before = schema('schema from the three unsquashed migrations')

squash_args = ['0003'] if FULL else ['0002', '0003']
call_command('squashmigrations', 'shop', *squash_args, interactive=False, verbosity=0)
squashed = [n for n in sorted(os.listdir(os.path.join(app, 'migrations'))) if 'squashed' in n][0]
source = open(os.path.join(app, 'migrations', squashed)).read()
print('squashmigrations shop %s wrote %s with operations:' % (' '.join(squash_args), squashed))
print(source[source.index('    operations = ['):].rstrip())

for name in ('0001_initial.py',) * FULL + ('0002_unique.py', '0003_index.py'):
    os.remove(os.path.join(app, 'migrations', name))
source = source[:source.index('    replaces = ')] + source[source.index('    dependencies = '):]
with open(os.path.join(app, 'migrations', squashed), 'w') as f:
    f.write(source)
connection.close()
connection.settings_dict['NAME'] = os.path.join(work, 'squashed.sqlite3')
call_command('migrate', verbosity=0)
after = schema('schema on a fresh database from the squashed migration (plus 0001 when not squashed)')
print('squashed schema equals unsquashed schema:', before == after)
