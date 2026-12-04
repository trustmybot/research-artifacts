import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=['django.contrib.contenttypes'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.db import models


class Base(models.Model):
    shared = models.IntegerField()

    class Meta:
        abstract = True


def make(name, app):
    return type(name, (Base,), {'__module__': 'probe', 'Meta': type('Meta', (), {'app_label': app})})


def relations(label, a, b):
    print(label)
    print('   counters equal:', a.creation_counter == b.creation_counter)
    print('   a==b %s  a<b %s  b<a %s  a>b %s  b>a %s' % (a == b, a < b, b < a, a > b, b > a))
    print('   sorted([a,b]) apps:', [f.model._meta.app_label for f in sorted([a, b])],
          ' sorted([b,a]) apps:', [f.model._meta.app_label for f in sorted([b, a])])
    print('   len({a,b}):', len({a, b}), ' max(a,b) app:', max(a, b).model._meta.app_label,
          ' max(b,a) app:', max(b, a).model._meta.app_label)


ProfileShop = make('Profile', 'shop')
ProfileBlog = make('Profile', 'blog')
relations('same class name Profile in apps shop and blog (natural abstract inheritance, no forced counters):',
          ProfileShop._meta.get_field('shared'), ProfileBlog._meta.get_field('shared'))

ZzzInAaa = make('ZzzThing', 'aaa')
AaaInZzz = make('AaaThing', 'zzz')
relations('class-name order opposite to app_label order (ZzzThing in aaa, AaaThing in zzz):',
          ZzzInAaa._meta.get_field('shared'), AaaInZzz._meta.get_field('shared'))

print('hash stability across contribute_to_class (reviewer tests-haiku):')
f = models.IntegerField()
bucket = {f}
d = {f: 'v'}
type('Holder', (models.Model,), {'__module__': 'probe', 'x': f, 'Meta': type('Meta', (), {'app_label': 'shop'})})
print('   field found in set after binding:', f in bucket, ' dict lookup ok:', f in d)

print('abstract field (abstract model outside any installed app, app_label None) vs concrete child field:')
af = Base._meta.get_field('shared')
cf = ProfileShop._meta.get_field('shared')
try:
    print('   af==cf %s  af<cf %s  cf<af %s  len set %d' % (af == cf, af < cf, cf < af, len({af, cf})))
except TypeError as e:
    print('   TypeError:', e)

print('unbound fields with equal counters:')
u1 = models.IntegerField()
u2 = models.IntegerField()
u2.creation_counter = u1.creation_counter
print('   u1==u2 %s  u1<u2 %s  u2<u1 %s  len set %d' % (u1 == u2, u1 < u2, u2 < u1, len({u1, u2})))
