import uuid

from django.db import IntegrityError, models, transaction
from django.test import TestCase

from .models import Congressman, Person, Politician, Profile, Senator, User


class AItem(models.Model):
    uid = models.AutoField(primary_key=True, editable=False)
    f = models.BooleanField(default=False)

    class Meta:
        app_label = 'model_inheritance_regress'


class ADerived(AItem):
    class Meta:
        app_label = 'model_inheritance_regress'


class AUuid(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4)
    name = models.CharField(max_length=10)

    class Meta:
        app_label = 'model_inheritance_regress'


class ABlog(models.Model):
    name = models.CharField(max_length=10)

    class Meta:
        app_label = 'model_inheritance_regress'


class AThemeBlog(ABlog):
    theme = models.CharField(max_length=10)

    class Meta:
        app_label = 'model_inheritance_regress'


def out(label, value):
    print('\nPROBE %s => %r' % (label, value))


class AuditProbe(TestCase):
    def test_1_issue_example_reset_uid(self):
        d = ADerived.objects.create(f=True)
        obj = AItem.objects.get(pk=d.pk).aderived
        obj.uid = None
        obj.f = False
        obj.save()
        out('issue example (obj.uid=None; save): original f, item count, derived count',
            (AItem.objects.get(pk=d.pk).f, AItem.objects.count(), ADerived.objects.count()))

    def test_2_issue_with_pk_none(self):
        d = ADerived.objects.create(f=True)
        obj = AItem.objects.get(pk=d.pk).aderived
        obj.pk = None
        obj.f = False
        obj.save()
        out('obj.pk=None; save: original f, item count, derived count',
            (AItem.objects.get(pk=d.pk).f, AItem.objects.count(), ADerived.objects.count()))

    def test_3_docs_copy_mti(self):
        b = AThemeBlog.objects.create(name='a', theme='t')
        b.pk = None
        b.id = None
        b.save()
        out('docs MTI copy (pk=None; id=None; save): blog count, themeblog count, new pk differs',
            (ABlog.objects.count(), AThemeBlog.objects.count(), b.pk))

    def test_4_uuid_pk_none_then_restore(self):
        o = AUuid.objects.create(name='a')
        saved = o.pk
        o.pk = None
        o.pk = saved
        o.name = 'b'
        try:
            with transaction.atomic():
                o.save()
            res = ('saved', AUuid.objects.count(), AUuid.objects.get(pk=saved).name)
        except IntegrityError as e:
            res = ('IntegrityError', str(e))
        out('UUID-default pk: pk=None; pk=saved; save()', res)

    def test_5_autopk_none_then_restore(self):
        o = ABlog.objects.create(name='a')
        saved = o.pk
        o.pk = None
        o.pk = saved
        o.name = 'b'
        try:
            with transaction.atomic():
                o.save()
            res = ('saved', ABlog.objects.count(), ABlog.objects.get(pk=saved).name)
        except IntegrityError as e:
            res = ('IntegrityError', str(e))
        out('Auto pk: pk=None; pk=saved; save()', res)

    def test_6_congressman_pk_non_none_then_save(self):
        c = Congressman.objects.create(state='CA', name='Alice', title='Rep')
        old = c.pk
        c.pk = old + 7
        attrs = (c.pk, c.id, c.person_ptr_id, c.politician_id, c.politician_ptr_id)
        try:
            with transaction.atomic():
                c.save()
            res = ('attrs pk,id,person_ptr_id,politician_id,politician_ptr_id after set', attrs,
                   'after save', (c.pk, c.id, c.person_ptr_id, c.politician_id, c.politician_ptr_id),
                   'rows person/politician/congressman',
                   (Person.objects.count(), Politician.objects.count(), Congressman.objects.count()),
                   'congressman rows', list(Congressman.objects.values_list('person_ptr_id', 'politician_ptr_id')))
        except Exception as e:
            res = ('attrs', attrs, type(e).__name__, str(e))
        out('Congressman pk=old+7; save', res)

    def test_7_congressman_pk_non_none_to_existing_other(self):
        c1 = Congressman.objects.create(state='CA', name='A', title='T1')
        c2 = Congressman.objects.create(state='NY', name='B', title='T2')
        c1.pk = c2.pk
        out('Congressman c1.pk = c2.pk: c1.politician_id, c1.pk, c2.politician_id',
            (c1.politician_id, c1.pk, c2.politician_id))

    def test_8_profile_pk_none_save(self):
        p1 = Profile.objects.create(username='john')
        p2 = User.objects.get(pk=p1.user_ptr_id).profile
        p2.pk = None
        p2.username = 'bill'
        try:
            with transaction.atomic():
                p2.save()
            res = ('saved', Profile.objects.count(), User.objects.get(pk=p1.user_ptr_id).username)
        except Exception as e:
            res = (type(e).__name__, str(e))
        out('Profile pk=None (only); save: profile count, original username', res)

    def test_9_senator_pk_none_save(self):
        s1 = Senator.objects.create(state='PA', name='John', title='s1')
        s2 = Person.objects.get(pk=s1.pk).congressman.senator
        s2.pk = None
        s2.name = 'Bill'
        try:
            with transaction.atomic():
                s2.save()
            res = ('saved', Senator.objects.count(), Person.objects.get(pk=s1.pk).name,
                   Politician.objects.count())
        except Exception as e:
            res = (type(e).__name__, str(e))
        out('Senator pk=None; save: senator count, original name, politician count', res)

    def test_10_congressman_pk_none_save(self):
        c1 = Congressman.objects.create(state='PA', name='John', title='s1')
        c2 = Person.objects.get(pk=c1.pk).congressman
        c2.pk = None
        c2.name = 'Bill'
        c2.title = 't2'
        try:
            with transaction.atomic():
                c2.save()
            res = ('saved', Congressman.objects.count(), Person.objects.get(pk=c1.pk).name,
                   Politician.objects.get(pk=c1.politician_ptr_id).title, Politician.objects.count())
        except Exception as e:
            res = (type(e).__name__, str(e))
        out('Congressman pk=None only; save: count, orig name, orig title, politician count', res)

    def test_11_derived_refresh_after_pk_none_reassign(self):
        d = ADerived.objects.create(f=True)
        saved = d.pk
        d.pk = None
        d.pk = saved
        d.f = False
        try:
            with transaction.atomic():
                d.save()
            res = ('saved', ADerived.objects.count(), AItem.objects.count(), AItem.objects.get(pk=d.uid).f)
        except Exception as e:
            res = (type(e).__name__, str(e))
        out('Derived pk=None then pk=uid; save', res)

    def test_12_congressman_ids_diverge_pk_reassigned_same_value(self):
        standalone = Politician.objects.create(title='standalone')
        c = Congressman.objects.create(state='CA', name='Alice', title='Rep')
        before = (c.pk, c.politician_id, c.politician_ptr_id)
        c.pk = c.pk
        c.title = 'changed'
        try:
            with transaction.atomic():
                c.save()
            res = ('before pk,politician_id,politician_ptr_id', before,
                   'after save', (c.pk, c.politician_id, c.politician_ptr_id),
                   'standalone politician title', Politician.objects.get(pk=standalone.pk).title,
                   "congressman's own politician title", Politician.objects.get(pk=before[1]).title)
        except Exception as e:
            res = (type(e).__name__, str(e))
        out('ids diverge: c.pk = c.pk; c.title=changed; save', res)
