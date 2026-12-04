import enum
from django.db import models


class Outer:
    class Inner(models.CharField):
        pass

    class Deeper:
        class E(enum.Enum):
            A = 'a'


class Thing(models.Model):
    class State(enum.Enum):
        on = 'on'
        off = 'off'

    class Meta:
        app_label = 'probe'


def make_local():
    class Local:
        pass
    return Local


class Local:
    pass


class Weird:
    pass


Weird.__qualname__ = 'Outer.Inner'
