import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[])
django.setup()
from django.db import models
from django.db.migrations.autodetector import MigrationAutodetector
from django.db.migrations.questioner import MigrationQuestioner
from django.db.migrations.state import ModelState, ProjectState

print('1 FK("DJ_RegLogin.Category").deconstruct to ->', models.ForeignKey('DJ_RegLogin.Category', models.CASCADE).deconstruct()[3]['to'])
print('2 FK("Category").deconstruct to ->', models.ForeignKey('Category', models.CASCADE).deconstruct()[3]['to'])


def state(to):
    s = ProjectState()
    s.add_model(ModelState('DJ_RegLogin', 'Category', [('id', models.AutoField(primary_key=True))]))
    s.add_model(ModelState('DJ_RegLogin', 'Content', [('id', models.AutoField(primary_key=True)), ('category', models.ForeignKey(to, models.CASCADE))]))
    return s


try:
    state('DJ_RegLogin.Category').apps
    print('3 render state with FK to "DJ_RegLogin.Category" -> ok')
except ValueError as e:
    print('3 render state -> ValueError', str(e)[:120])

ad = MigrationAutodetector(state('DJ_RegLogin.Category'), state('DJ_RegLogin.category'), MigrationQuestioner())
ch = ad._detect_changes()
print('4 autodetector "DJ_RegLogin.Category" -> "DJ_RegLogin.category" ops ->', {k: [type(o).__name__ for m in v for o in m.operations] for k, v in ch.items()})
print('5 ProjectState equal for "DJ_RegLogin.Category" vs "DJ_RegLogin.category" ->', state('DJ_RegLogin.Category') == state('DJ_RegLogin.category'))
