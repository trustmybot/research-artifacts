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


def scenario_owned_m2m():
    print('[A] reviewer defect: Foo(db_table=foo_table, others=M2M(Other)) RenameModel Foo->Bar via Migration.apply')
    app = 'pa'
    state = apply(ProjectState(), app, [
        migrations.CreateModel('Other', [('id', models.AutoField(primary_key=True))]),
        migrations.CreateModel('Foo', [
            ('id', models.AutoField(primary_key=True)),
            ('others', models.ManyToManyField('pa.Other')),
        ], options={'db_table': 'foo_table'}),
    ])
    state = apply(state, app, [migrations.RenameModel('Foo', 'Bar')])
    print('  through cols:', cols('foo_table_others'))
    Bar = state.apps.get_model(app, 'Bar')
    Other = state.apps.get_model(app, 'Other')

    def m2m():
        o = Other.objects.create()
        b = Bar.objects.create()
        b.others.add(o)
        return [x.pk for x in b.others.all()]
    attempt('Bar.others.add/all', m2m)


def scenario_incoming_m2m_and_fk():
    print('[B] Target(db_table=target_tbl) with Referrer.tgt FK and Holder.targets M2M; RenameModel Target->TargetRenamed')
    app = 'pb'
    state = apply(ProjectState(), app, [
        migrations.CreateModel('Target', [('id', models.AutoField(primary_key=True))], options={'db_table': 'target_tbl'}),
        migrations.CreateModel('Referrer', [
            ('id', models.AutoField(primary_key=True)),
            ('tgt', models.ForeignKey('pb.Target', models.CASCADE)),
        ]),
        migrations.CreateModel('Holder', [
            ('id', models.AutoField(primary_key=True)),
            ('targets', models.ManyToManyField('pb.Target')),
        ]),
    ])
    state = apply(state, app, [migrations.RenameModel('Target', 'TargetRenamed')])
    print('  through cols:', cols('pb_holder_targets'))
    T = state.apps.get_model(app, 'TargetRenamed')
    R = state.apps.get_model(app, 'Referrer')
    H = state.apps.get_model(app, 'Holder')

    def fk():
        t = T.objects.create()
        R.objects.create(tgt=t)
        return R.objects.filter(tgt=t).count()

    def m2m():
        t = T.objects.create()
        h = H.objects.create()
        h.targets.add(t)
        return [x.pk for x in h.targets.all()]
    attempt('Referrer FK create/filter', fk)
    attempt('Holder.targets.add/all', m2m)


def scenario_autodetector_case_change():
    print('[C] public path for a case-only db_table change: autodetector on Thing(db_table=case_tbl) -> ThingRenamed(db_table=CASE_TBL), then migrate forwards and backwards')
    app = 'pc'
    ops0 = [
        migrations.CreateModel('Other', [('id', models.AutoField(primary_key=True))]),
        migrations.CreateModel('Thing', [
            ('id', models.AutoField(primary_key=True)),
            ('others', models.ManyToManyField('pc.Other')),
        ], options={'db_table': 'case_tbl'}),
    ]
    ops1 = [
        migrations.CreateModel('Other', [('id', models.AutoField(primary_key=True))]),
        migrations.CreateModel('ThingRenamed', [
            ('id', models.AutoField(primary_key=True)),
            ('others', models.ManyToManyField('pc.Other')),
        ], options={'db_table': 'CASE_TBL'}),
    ]
    s0 = ProjectState()
    for op in ops0:
        op.state_forwards(app, s0)
    s1 = ProjectState()
    for op in ops1:
        op.state_forwards(app, s1)
    q = MigrationQuestioner(specified_apps={app}, defaults={'ask_rename_model': True})
    changes = MigrationAutodetector(s0, s1, q).changes(graph=MigrationGraph())
    gen_ops = changes[app][0].operations
    print('  autodetected ops:', [op.describe() for op in gen_ops])
    state = apply(ProjectState(), app, ops0)
    before = state.clone()
    state = apply(state, app, gen_ops)
    print('  tables:', [t for t in tables() if t.lower().startswith('case_tbl')])
    print('  through cols:', cols('case_tbl_others'))
    TR = state.apps.get_model(app, 'ThingRenamed')
    O = state.apps.get_model(app, 'Other')

    def m2m():
        o = O.objects.create()
        t = TR.objects.create()
        t.others.add(o)
        return [x.pk for x in t.others.all()]
    attempt('ThingRenamed.others.add/all', m2m)
    unapply(before, app, gen_ops)
    print('  after unapply through cols:', cols('case_tbl_others'))


def scenario_hand_built_state():
    print('[D] SWE-ABS test setup: RenameModel.database_forwards called directly with a hand-edited to_state whose db_table is CASE_TBL')
    from django.db.migrations.state import ProjectState as PS
    app = 'pd'
    state = apply(PS(), app, [
        migrations.CreateModel('Other', [('id', models.AutoField(primary_key=True))]),
        migrations.CreateModel('Thing', [
            ('id', models.AutoField(primary_key=True)),
            ('others', models.ManyToManyField('pd.Other')),
        ], options={'db_table': 'case_tbl2'}),
    ])
    new_state = state.clone()
    op = migrations.RenameModel('Thing', 'ThingRenamed')
    op.state_forwards(app, new_state)
    ms = new_state.models[app, 'thingrenamed']
    opts = dict(ms.options)
    opts['db_table'] = 'CASE_TBL2'
    new_state.models[app, 'thingrenamed'] = ms.clone()
    new_state.models[app, 'thingrenamed'].options = opts
    new_state.reload_model(app, 'thingrenamed', delay=True)
    with connection.schema_editor() as ed:
        op.database_forwards(app, ed, state, new_state)
    print('  through cols:', cols('case_tbl2_others'))
    TR = new_state.apps.get_model(app, 'ThingRenamed')
    O = new_state.apps.get_model(app, 'Other')

    def m2m():
        o = O.objects.create()
        t = TR.objects.create()
        t.others.add(o)
        return [x.pk for x in t.others.all()]
    attempt('ThingRenamed.others.add/all', m2m)


for fn in (scenario_owned_m2m, scenario_incoming_m2m_and_fk, scenario_autodetector_case_change, scenario_hand_built_state):
    try:
        fn()
    except Exception as e:
        print('  scenario error: %s: %s' % (type(e).__name__, e))
