from django import forms
from django.contrib.auth.models import Group, User
from django.db import models, transaction
from django.db.models import OuterRef, Subquery
from django.test import TestCase
from django.utils.functional import SimpleLazyObject

from .models import Employee


class PA(models.Model):
    class Meta:
        app_label = 'expressions'


class PB(models.Model):
    a = models.ForeignKey(PA, models.CASCADE)

    class Meta:
        app_label = 'expressions'


class PC(models.Model):
    owner = models.ForeignKey(User, models.CASCADE)

    class Meta:
        app_label = 'expressions'


class PUser(models.Model):
    code = models.CharField(max_length=10, primary_key=True)

    class Meta:
        app_label = 'expressions'


class PCU(models.Model):
    owner = models.ForeignKey(PUser, models.CASCADE)

    class Meta:
        app_label = 'expressions'


class PTarget(models.Model):
    num = models.IntegerField(unique=True)

    class Meta:
        app_label = 'expressions'


class PRef(models.Model):
    target = models.ForeignKey(PTarget, models.CASCADE, to_field='num')

    class Meta:
        app_label = 'expressions'


class PFloat(models.Model):
    val = models.FloatField()

    class Meta:
        app_label = 'expressions'


def out(label, fn):
    try:
        with transaction.atomic():
            res = fn()
    except Exception as e:
        res = '%s: %s' % (type(e).__name__, e)
    print('\nPROBE %s => %s' % (label, res))


class AuditProbe(TestCase):
    def test_01_issue_example_unevaluated_lazy_user(self):
        a = PA.objects.create()
        PB.objects.create(a=a)
        user = SimpleLazyObject(lambda: User.objects.create_user('testuser'))
        PC.objects.create(owner=User.objects.create_user('other'))

        def run():
            owner_user = PB.objects.filter(a=OuterRef('pk')).annotate(
                owner_user=Subquery(PC.objects.values('owner')[:1])).values('owner_user')
            return list(PA.objects.annotate(owner_user=Subquery(owner_user)).filter(owner_user=user))
        out('01 issue example, unevaluated SimpleLazyObject(User) (expect [] without error)', run)

    def test_02_issue_example_matching_lazy_user(self):
        a = PA.objects.create()
        PB.objects.create(a=a)
        u = User.objects.create_user('match')
        PC.objects.create(owner=u)
        user = SimpleLazyObject(lambda: User.objects.get(pk=u.pk))

        def run():
            owner_user = PB.objects.filter(a=OuterRef('pk')).annotate(
                owner_user=Subquery(PC.objects.values('owner')[:1])).values('owner_user')
            return [x.pk == a.pk for x in PA.objects.annotate(owner_user=Subquery(owner_user)).filter(owner_user=user)]
        out('02 issue shape, matching unevaluated lazy User (expect [True])', run)

    def test_03_charfield_pk_fk_lazy_instance(self):
        a = PA.objects.create()
        PB.objects.create(a=a)
        u = PUser.objects.create(code='x1')
        PCU.objects.create(owner=u)
        lazy = SimpleLazyObject(lambda: PUser.objects.get(pk='x1'))

        def run():
            inner = PB.objects.filter(a=OuterRef('pk')).annotate(
                owner_user=Subquery(PCU.objects.values('owner')[:1])).values('owner_user')
            return [x.pk == a.pk for x in PA.objects.annotate(owner_user=Subquery(inner)).filter(owner_user=lazy)]
        out('03 FK to CharField pk, lazy instance (expect [True])', run)

    def test_04_charfield_pk_fk_plain_instance(self):
        a = PA.objects.create()
        PB.objects.create(a=a)
        u = PUser.objects.create(code='x1')
        PCU.objects.create(owner=u)

        def run():
            inner = PB.objects.filter(a=OuterRef('pk')).annotate(
                owner_user=Subquery(PCU.objects.values('owner')[:1])).values('owner_user')
            return [x.pk == a.pk for x in PA.objects.annotate(owner_user=Subquery(inner)).filter(owner_user=u)]
        out('04 FK to CharField pk, plain instance (expect [True])', run)

    def test_05_to_field_fk_instance(self):
        t = PTarget.objects.create(num=50)
        r = PRef.objects.create(target=t)

        def run():
            sub = Subquery(PRef.objects.filter(pk=OuterRef('pk')).values('target'))
            return list(PRef.objects.annotate(t=sub).filter(t=t).values_list('pk', flat=True)), 'target pk', t.pk, 'num', t.num, 'ref pk', r.pk
        out('05 FK with to_field=num (pk 1, num 50), filter subquery by instance (expect [ref pk])', run)

    def test_06_integer_field_unrelated_instance(self):
        e = Employee.objects.create(firstname='Max', lastname='M', salary=1)
        out('06 Employee.objects.filter(salary=<Employee instance>) (base/gold: TypeError)',
            lambda: list(Employee.objects.filter(salary=e).values_list('firstname', flat=True)))

    def test_07_pk_filter_unrelated_instance(self):
        u = User.objects.create_user('u1')
        g = Group.objects.create(name='g')
        out('07 User.objects.filter(id=<Group instance>) (base/gold: TypeError)',
            lambda: list(User.objects.filter(id=g).values_list('username', flat=True)) + ['group pk %s user pk %s' % (g.pk, u.pk)])

    def test_08_float_field_instance(self):
        PFloat.objects.create(val=1.0)
        e = Employee.objects.create(firstname='Max', lastname='M', salary=1)
        out('08 PFloat.objects.filter(val=<Employee instance>) (base/gold: TypeError)',
            lambda: list(PFloat.objects.filter(val=e).values_list('val', flat=True)))

    def test_09_save_integer_field_with_instance(self):
        e = Employee.objects.create(firstname='Max', lastname='M', salary=1)

        def run():
            e2 = Employee.objects.create(firstname='X', lastname='Y', salary=e)
            return 'saved salary=%r' % Employee.objects.get(pk=e2.pk).salary
        out('09 Employee.objects.create(salary=<Employee instance>) (base/gold: TypeError)', run)

    def test_10_modelchoicefield_wrong_model(self):
        g = Group.objects.create(name='g')
        u = User.objects.create_user('u1')
        f = forms.ModelChoiceField(Group.objects.all())

        def run():
            return 'clean returned %r (user pk %s, group pk %s)' % (f.clean(u), u.pk, g.pk)
        out('10 ModelChoiceField(Group).clean(<User instance>) (base/gold: ValidationError)', run)

    def test_11_lazy_int(self):
        Employee.objects.create(firstname='Max', lastname='M', salary=3)
        out('11 filter(salary=SimpleLazyObject(lambda: 3))',
            lambda: list(Employee.objects.filter(salary=SimpleLazyObject(lambda: 3)).values_list('salary', flat=True)))

    def test_12_plain_fk_filter_lazy_instance(self):
        u = User.objects.create_user('u1')
        PC.objects.create(owner=u)
        out('12 PC.objects.filter(owner=SimpleLazyObject(User)) (direct FK, no subquery)',
            lambda: PC.objects.filter(owner=SimpleLazyObject(lambda: User.objects.get(pk=u.pk))).count())

    def test_13_values_fk_id_subquery_instance(self):
        a = PA.objects.create()
        PB.objects.create(a=a)
        u = User.objects.create_user('u1')
        PC.objects.create(owner=u)

        def run():
            inner = PB.objects.filter(a=OuterRef('pk')).annotate(
                o=Subquery(PC.objects.values('owner_id')[:1])).values('o')
            return PA.objects.annotate(o=Subquery(inner)).filter(o=u).count()
        out("13 subquery over values('owner_id') filtered by User instance", run)
