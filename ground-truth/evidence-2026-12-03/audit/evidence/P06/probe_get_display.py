"""get_FOO_display() override and inheritance cases through model class creation.

Usage: PYTHONPATH=<django tree> python probe_get_display.py
"""
import os

import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()

from django.db import models

print('django from', os.path.dirname(django.__file__))


def show(label, fn):
    try:
        print('%-62s %r' % (label, fn()))
    except (AttributeError, TypeError, KeyError, ValueError) as e:
        print('%-62s ERROR %s: %s' % (label, type(e).__name__, e))


class Issue(models.Model):
    foo_bar = models.CharField(max_length=5, choices=[(1, 'foo'), (2, 'bar')])

    def get_foo_bar_display(self):
        return 'something'

    class Meta:
        app_label = 'probe'


show('issue: class-body override', lambda: Issue(foo_bar=1).get_foo_bar_display())


class AbsBase(models.Model):
    foo = models.CharField(max_length=5, choices=[('A', 'Alpha')])

    class Meta:
        abstract = True
        app_label = 'probe'


class AbsChild(AbsBase):
    foo = models.CharField(max_length=5, choices=[('A', 'Apple'), ('B', 'Banana')])

    class Meta:
        app_label = 'probe'


show("abstract parent, child redefines choices: Child(foo='B')", lambda: AbsChild(foo='B').get_foo_display())
show("abstract parent, child redefines choices: Child(foo='A')", lambda: AbsChild(foo='A').get_foo_display())


class AbsBase2(models.Model):
    foo = models.CharField(max_length=5, choices=[('A', 'Alpha')])

    class Meta:
        abstract = True
        app_label = 'probe'


class AbsChildPlain(AbsBase2):
    class Meta:
        app_label = 'probe'


show("abstract parent, child inherits field: Child(foo='A')", lambda: AbsChildPlain(foo='A').get_foo_display())


class DisplayMixin:
    def get_phase_display(self):
        return 'mixin-override'


class MixinModel(DisplayMixin, models.Model):
    phase = models.IntegerField(choices=[(0, 'Zero'), (1, 'One')])

    class Meta:
        app_label = 'probe'


show('non-model mixin defines get_phase_display', lambda: MixinModel(phase=1).get_phase_display())


class AbsWithOverride(models.Model):
    kind = models.CharField(max_length=5, choices=[('A', 'Alpha')])

    def get_kind_display(self):
        return 'abstract-override'

    class Meta:
        abstract = True
        app_label = 'probe'


class ConcreteFromAbsOverride(AbsWithOverride):
    class Meta:
        app_label = 'probe'


show('abstract parent defines override, child inherits', lambda: ConcreteFromAbsOverride(kind='A').get_kind_display())


class ConcreteFromAbsOverrideRedef(AbsWithOverride):
    kind = models.CharField(max_length=5, choices=[('A', 'Apple')])

    class Meta:
        app_label = 'probe'


show('abstract parent override, child redefines field', lambda: ConcreteFromAbsOverrideRedef(kind='A').get_kind_display())


class NoneAttr(models.Model):
    code = models.CharField(max_length=5, choices=[('x', 'ex')])
    get_code_display = None

    class Meta:
        app_label = 'probe'


show('class body sets get_code_display = None', lambda: NoneAttr.get_code_display if NoneAttr.get_code_display is None else NoneAttr(code='x').get_code_display())


class Real(models.Model):
    flag = models.IntegerField(choices=[(0, 'No'), (1, 'Yes')])

    class Meta:
        app_label = 'probe'


class RealProxy(Real):
    def get_flag_display(self):
        return 'proxy-override'

    class Meta:
        proxy = True
        app_label = 'probe'


class RealChild(Real):
    def get_flag_display(self):
        return 'child-override'

    class Meta:
        app_label = 'probe'


show('proxy override', lambda: RealProxy(flag=1).get_flag_display())
show('concrete child override', lambda: RealChild(flag=1).get_flag_display())
show('base unaffected', lambda: Real(flag=1).get_flag_display())


class AddLater(models.Model):
    class Meta:
        app_label = 'probe'


AddLater.add_to_class('late', models.CharField(max_length=5, choices=[('x', 'ex')]))
show('field added later via add_to_class', lambda: AddLater(late='x').get_late_display())
