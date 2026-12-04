import django
from django.conf import settings

settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()

from django.db import models  # noqa: E402


def show(label, fn):
    try:
        print('%-60s %r' % (label, fn()))
    except (AttributeError, TypeError, KeyError, ValueError) as e:
        print('%-60s ERROR %s: %s' % (label, type(e).__name__, e))


class PropOverride(models.Model):
    s = models.CharField(max_length=5, choices=[('a', 'Ay')])

    @property
    def get_s_display(self):
        return 'prop'

    class Meta:
        app_label = 'probe'


show('property override get_s_display', lambda: PropOverride(s='a').get_s_display)


class DisplayMixin:
    def get_k_display(self):
        return 'mixin-after'


class MixinAfterModel(models.Model, DisplayMixin):
    k = models.CharField(max_length=5, choices=[('a', 'Ay')])

    class Meta:
        app_label = 'probe'


show('mixin listed after models.Model', lambda: MixinAfterModel(k='a').get_k_display())


class FalsyCallable:
    def __bool__(self):
        return False

    def __call__(self, *a):
        return 'falsy-callable'


class FalsyOverride(models.Model):
    f = models.CharField(max_length=5, choices=[('a', 'Ay')])
    get_f_display = FalsyCallable()

    class Meta:
        app_label = 'probe'


show('falsy callable override', lambda: FalsyOverride(f='a').get_f_display())


class TwoFields(models.Model):
    a = models.IntegerField(choices=[(1, 'one')])
    b = models.IntegerField(choices=[(2, 'two')])

    def get_a_display(self):
        return 'A!'

    class Meta:
        app_label = 'probe'


show('two fields, override one: a / b', lambda: (TwoFields(a=1, b=2).get_a_display(), TwoFields(a=1, b=2).get_b_display()))
