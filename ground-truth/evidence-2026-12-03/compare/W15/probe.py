from django.conf import settings
settings.configure(INSTALLED_APPS=['django.contrib.contenttypes'])
import django
django.setup()

from django.db import models

CH = [('a', 'Label A')]


class Own(models.Model):
    foo = models.CharField(max_length=5, choices=CH)

    def get_foo_display(self):
        return 'custom'

    class Meta:
        app_label = 'probe'


class Mixin:
    def get_foo_display(self):
        return 'mixin custom'


class WithMixin(Mixin, models.Model):
    foo = models.CharField(max_length=5, choices=CH)

    class Meta:
        app_label = 'probe'


class AbstractCustom(models.Model):
    foo = models.CharField(max_length=5, choices=CH)

    def get_foo_display(self):
        return 'abstract custom'

    class Meta:
        abstract = True
        app_label = 'probe'


class ChildOfCustom(AbstractCustom):
    class Meta:
        app_label = 'probe'


class AbstractBase(models.Model):
    foo = models.CharField(max_length=5, choices=CH)

    class Meta:
        abstract = True
        app_label = 'probe'


class ChildMoreChoices(AbstractBase):
    foo = models.CharField(max_length=5, choices=CH + [('b', 'Label B')])

    class Meta:
        app_label = 'probe'


class NoneAttr(models.Model):
    get_foo_display = None
    foo = models.CharField(max_length=5, choices=CH)

    class Meta:
        app_label = 'probe'


def show(label, fn):
    try:
        print(label, '->', repr(fn()))
    except TypeError as e:
        print(label, '-> TypeError', e)


show("Own(foo='a').get_foo_display()", lambda: Own(foo='a').get_foo_display())
show("WithMixin(foo='a').get_foo_display()", lambda: WithMixin(foo='a').get_foo_display())
show("ChildOfCustom(foo='a').get_foo_display()", lambda: ChildOfCustom(foo='a').get_foo_display())
show("ChildMoreChoices(foo='b').get_foo_display()", lambda: ChildMoreChoices(foo='b').get_foo_display())
show("NoneAttr.get_foo_display", lambda: NoneAttr.get_foo_display)
