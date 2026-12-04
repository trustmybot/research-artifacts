import copy

from django.db import models
from django.test import SimpleTestCase
from django.test.utils import isolate_apps


@isolate_apps('model_fields')
class AuditProbe(SimpleTestCase):
    def test_issue_dict_membership(self):
        f = models.CharField(max_length=200)
        d = {f: 1}

        class Book(models.Model):
            title = f

        print('PROBE issue_dict_membership: f in d =', f in d)

    def test_abstract_field_order(self):
        class A(models.Model):
            a = models.IntegerField()

            class Meta:
                abstract = True

        class B(A):
            b = models.IntegerField()

        print('PROBE abstract_field_order:', [f.name for f in B._meta.fields])

    def test_abstract_inherited_hash_eq(self):
        class Abs(models.Model):
            x = models.IntegerField()

            class Meta:
                abstract = True

        class C1(Abs):
            pass

        class C2(Abs):
            pass

        f1 = C1._meta.get_field('x')
        f2 = C2._meta.get_field('x')
        fa = Abs._meta.get_field('x')
        print('PROBE abstract_inherited: hash equal c1/c2 =', hash(f1) == hash(f2), 'eq =', f1 == f2,
              'set size =', len({f1, f2, fa}), 'hash(abs)==hash(c1) =', hash(fa) == hash(f1))

    def test_deepcopy_eq(self):
        f = models.IntegerField()
        g = copy.deepcopy(f)
        h = copy.copy(f)
        print('PROBE deepcopy_unattached: eq =', f == g, 'hash eq =', hash(f) == hash(g), 'copy eq =', f == h)

    def test_attached_hash_stable(self):
        f = models.IntegerField()
        h0 = hash(f)

        class D(models.Model):
            n = f

        print('PROBE attached_hash_stable:', h0 == hash(f))

    def test_model_init_positional(self):
        class A2(models.Model):
            a = models.CharField(max_length=5)

            class Meta:
                abstract = True

        class B2(A2):
            b = models.CharField(max_length=5)

        obj = B2(None, 'first', 'second')
        print('PROBE positional_init: a=%r b=%r' % (obj.a, obj.b))
