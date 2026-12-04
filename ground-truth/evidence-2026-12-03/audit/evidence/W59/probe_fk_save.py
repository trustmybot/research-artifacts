"""Public-API probe for django-13964: Model.save() with cached related objects.

Standalone project (SQLite file DB, autocommit) with its own app; each scenario prints the FK value
stored in the database (fresh query) or the error raised.
"""
import os
import sys
import tempfile
import textwrap
from decimal import Decimal

d = tempfile.mkdtemp(prefix='p13964_')
os.makedirs(os.path.join(d, 'probeapp'))
open(os.path.join(d, 'probeapp', '__init__.py'), 'w').close()
with open(os.path.join(d, 'probeapp', 'models.py'), 'w') as f:
    f.write(textwrap.dedent('''
        from django.db import models

        class Parent(models.Model):
            name = models.CharField(max_length=20, unique=True)

        class ToFieldChild(models.Model):
            parent = models.ForeignKey(Parent, models.CASCADE, to_field='name')

        class Reporter(models.Model):
            name = models.CharField(max_length=20)

        class Article(models.Model):
            reporter = models.ForeignKey(Reporter, models.CASCADE)

        class StrPK(models.Model):
            name = models.CharField(primary_key=True, max_length=20)

        class StrChild(models.Model):
            parent = models.ForeignKey(StrPK, models.CASCADE, null=True)

        class DecPK(models.Model):
            pkd = models.DecimalField(primary_key=True, max_digits=10, decimal_places=0)

        class DecChild(models.Model):
            parent = models.ForeignKey(DecPK, models.CASCADE, null=True)
    '''))
sys.path.insert(0, d)

from django.conf import settings  # noqa: E402

settings.configure(
    INSTALLED_APPS=['probeapp'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': os.path.join(d, 'db.sqlite3')}},
    DEFAULT_AUTO_FIELD='django.db.models.AutoField',
)
import django  # noqa: E402

django.setup()
from django.core.management import call_command  # noqa: E402
from django.db import transaction  # noqa: E402

call_command('migrate', run_syncdb=True, verbosity=0)
from probeapp.models import (  # noqa: E402
    Article, DecChild, DecPK, Parent, Reporter, StrChild, StrPK, ToFieldChild,
)


def scenario(label, fn):
    got = []
    try:
        with transaction.atomic():
            got.append(fn())
        print('%-60s -> %s' % (label, got[0]))
    except Exception as e:  # report any error the save or the commit raises
        print('%-60s -> %s; raised %s: %s' % (label, got[0] if got else '(no value)', type(e).__name__, e))


def s_tofield_edit_cached_parent_name():
    p = Parent.objects.create(name='a')
    c = ToFieldChild.objects.create(parent=p)
    c.parent.name = 'b'
    c.save()
    return 'stored parent_id=%r' % ToFieldChild.objects.filter(pk=c.pk).values_list('parent_id', flat=True)[0]


def s_cached_parent_pk_changed_unsaved():
    r = Reporter.objects.create(name='r')
    a = Article.objects.create(reporter=r)
    orig = r.pk
    a.reporter.pk = 9999
    a.save()
    return 'stored reporter_id=%r (original %r)' % (Article.objects.get(pk=a.pk).reporter_id, orig)


def s_copy_related_object():
    r = Reporter.objects.create(name='orig')
    a = Article.objects.create(reporter=r)
    a = Article.objects.get(pk=a.pk)
    rep = a.reporter
    rep.pk = None
    rep.save()
    a.save()
    return 'stored reporter_id=%r (original %r, copy %r)' % (Article.objects.get(pk=a.pk).reporter_id, r.pk, rep.pk)


def s_explicit_fk_assignment_after_cache():
    r1 = Reporter.objects.create(name='r1')
    r2 = Reporter.objects.create(name='r2')
    a = Article.objects.create(reporter=r1)
    a.reporter  # cache
    a.reporter_id = r2.pk
    a.save()
    return 'stored reporter_id=%r (wanted r2=%r), a.reporter=%r' % (
        Article.objects.get(pk=a.pk).reporter_id, r2.pk, a.reporter.name)


def s_issue_case_strpk():
    c = StrChild()
    c.parent = StrPK()
    c.parent.name = 'foo'
    c.parent.save()
    c.save()
    return 'stored parent_id=%r' % StrChild.objects.get(pk=c.pk).parent_id


def s_strpk_none_then_empty_string():
    p = StrPK(name=None)
    c = StrChild(parent=p)
    p.name = ''
    p.save()
    c.save()
    return 'stored parent_id=%r (parent row pk %r exists=%s)' % (
        StrChild.objects.get(pk=c.pk).parent_id, '', StrPK.objects.filter(pk='').exists())


def s_tofield_unsaved_parent_empty_name_then_set():
    p = Parent()
    c = ToFieldChild(parent=p)
    p.name = 'tf'
    p.save()
    c.save()
    return 'stored parent_id=%r (parent name %r, parent pk %r)' % (
        ToFieldChild.objects.get(pk=c.pk).parent_id, p.name, p.pk)


def s_swe_abs_decimal():
    DecPK.objects.create(pkd=Decimal('0'))
    c = DecChild()
    u = DecPK()
    u.pkd = Decimal('0')
    c.parent = u
    u.pkd = Decimal('1')
    u.save()
    c.save()
    return 'stored parent_id=%r' % DecChild.objects.get(pk=c.pk).parent_id


def s_parent_deleted_then_child_saved():
    r = Reporter.objects.create(name='x')
    a = Article.objects.create(reporter=r)
    r2 = Reporter.objects.create(name='y')
    a.reporter = r2
    a.save()
    return 'stored reporter_id=%r (r2 %r)' % (Article.objects.get(pk=a.pk).reporter_id, r2.pk)


scenario('R1 to_field FK, cached parent.name edited (unsaved)', s_tofield_edit_cached_parent_name)
scenario('R2 cached parent.pk changed (unsaved), child saved', s_cached_parent_pk_changed_unsaved)
scenario('R3 copy related object (pk=None, save), then child.save', s_copy_related_object)
scenario('R4 explicit FK id assignment after relation cached', s_explicit_fk_assignment_after_cache)
scenario('R5 StrPK(name=None) assigned, then name=\'\' and saved', s_strpk_none_then_empty_string)
scenario('P1 issue case: unsaved str-pk parent, pk set later', s_issue_case_strpk)
scenario('P2 to_field FK, unsaved parent (name=\'\'), name set later', s_tofield_unsaved_parent_empty_name_then_set)
scenario('P3 SWE-ABS decimal 0 -> parent pk changed to 1', s_swe_abs_decimal)
scenario('P4 plain reassignment to a saved parent', s_parent_deleted_then_child_saved)
