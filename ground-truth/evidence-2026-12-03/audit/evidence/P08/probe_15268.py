import random

import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={})
django.setup()

from django.db import migrations, models
from django.db.migrations.optimizer import MigrationOptimizer


def pool():
    return [
        lambda: migrations.AlterUniqueTogether('mymodel', set()),
        lambda: migrations.AlterUniqueTogether('mymodel', {('col',)}),
        lambda: migrations.AlterUniqueTogether('mymodel', {('col', 'other')}),
        lambda: migrations.AlterIndexTogether('mymodel', set()),
        lambda: migrations.AlterIndexTogether('mymodel', {('col',)}),
        lambda: migrations.AlterIndexTogether('mymodel', {('other', 'col')}),
        lambda: migrations.AlterUniqueTogether('second', {('a',)}),
        lambda: migrations.AlterIndexTogether('second', set()),
        lambda: migrations.AlterField('mymodel', 'col', models.IntegerField()),
        lambda: migrations.AddField('mymodel', 'other', models.IntegerField(default=0)),
        lambda: migrations.RemoveField('mymodel', 'other'),
        lambda: migrations.RenameField('mymodel', 'col', 'col2'),
        lambda: migrations.AlterModelOptions('mymodel', {'ordering': ['col']}),
        lambda: migrations.AlterModelTable('mymodel', 'tbl'),
        lambda: migrations.AlterOrderWithRespectTo('mymodel', 'col'),
        lambda: migrations.DeleteModel('mymodel'),
        lambda: migrations.RenameModel('mymodel', 'renamed'),
        lambda: migrations.AddIndex('mymodel', models.Index(fields=['col'], name='idx')),
        lambda: migrations.RunPython(migrations.RunPython.noop, elidable=True),
        lambda: migrations.RunSQL('SELECT 1'),
        lambda: migrations.AddField('second', 'fk', models.ForeignKey('app.mymodel', models.CASCADE)),
    ]


def create():
    return migrations.CreateModel('mymodel', [('id', models.AutoField(primary_key=True)), ('col', models.IntegerField()), ('other', models.IntegerField())])


def show(ops):
    out = []
    for op in ops:
        name, args, kwargs = op.deconstruct()
        kwargs = {k: (sorted(v) if isinstance(v, set) else v) for k, v in kwargs.items() if k not in ('field', 'fields', 'index', 'code', 'reverse_code')}
        out.append('%s(%s)' % (name, ','.join('%s=%r' % kv for kv in sorted(kwargs.items()))))
    return out


opt = MigrationOptimizer()
print('-- issue example')
issue = [
    migrations.AlterUniqueTogether('mymodel', set()),
    migrations.AlterIndexTogether('mymodel', set()),
    migrations.AlterUniqueTogether('mymodel', {('col',)}),
    migrations.AlterIndexTogether('mymodel', {('col',)}),
]
print(show(opt.optimize(issue, 'app')))
print('-- issue example after CreateModel')
print(show(opt.optimize([create()] + issue, 'app')))
print('-- issue example with AlterField in the middle')
print(show(opt.optimize(issue[:2] + [migrations.AlterField('mymodel', 'col', models.IntegerField())] + issue[2:], 'app')))

print('-- random sweep (seeded), one line per sequence')
P = pool()
rnd = random.Random(15268)
for i in range(3000):
    n = rnd.randint(2, 7)
    idx = [rnd.randrange(len(P)) for _ in range(n)]
    with_create = rnd.random() < 0.3
    ops = ([create()] if with_create else []) + [P[j]() for j in idx]
    try:
        res = show(opt.optimize(ops, 'app'))
    except Exception as e:
        res = '%s: %s' % (type(e).__name__, e)
    print(i, int(with_create), idx, res)
