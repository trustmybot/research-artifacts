import sys, os, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[])
django.setup()
from django.db import migrations, models
from django.db.migrations.writer import MigrationWriter
import probe_models as pm


def try_load(string, imports):
    ns = {}
    try:
        for imp in sorted(imports):
            exec(imp, ns)
        val = eval(string, ns)
        return 'loads -> %r' % (val,)
    except Exception as e:
        return 'LOAD ERROR %s: %s' % (type(e).__name__, e)


cases = [
    ('nested Field subclass (class)', pm.Outer.Inner),
    ('issue: field instance Outer.Inner(max_length=20)', pm.Outer.Inner(max_length=20)),
    ('issue: enum class inside model as default', models.CharField(default=pm.Thing.State, max_length=10)),
    ('enum member nested 2 levels', pm.Outer.Deeper.E.A),
    ('class nested 2 levels', pm.Outer.Deeper.E),
    ('local class (<locals>)', pm.make_local()),
    ('field with local class default', models.CharField(default=pm.make_local(), max_length=5)),
    ('builtin type', int),
    ('type(None)', type(None)),
    ('models.Model', models.Model),
    ('class whose __qualname__ was reassigned', pm.Weird),
]
for name, value in cases:
    try:
        s, imps = MigrationWriter.serialize(value)
        print('%-50s %s | %s | %s' % (name, s, sorted(imps), try_load(s, imps)))
    except Exception as e:
        print('%-50s SERIALIZE ERROR %s: %s' % (name, type(e).__name__, e))

# Full migration file round-trip for the issue's example
op = migrations.CreateModel(name='A', fields=[('field', pm.Outer.Inner(max_length=20)), ('state', models.CharField(default=pm.Thing.State, max_length=10))])
mig = type('Migration', (migrations.Migration,), {'operations': [op], 'dependencies': []})('0001_initial', 'probe')
text = MigrationWriter(mig).as_string()
print('--- migration file')
print('\n'.join(l for l in text.splitlines() if 'import' in l or 'field' in l or 'state' in l))
try:
    exec(compile(text, 'migration', 'exec'), {})
    print('migration file exec: OK')
except Exception as e:
    print('migration file exec: %s: %s' % (type(e).__name__, e))
