"""Model.delete() cascades through the public API, compared across Django trees.

Usage: PYTHONPATH=<django tree> python probe_delete.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=['django.contrib.contenttypes', 'probeapp'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.core.management import call_command
from django.db import connection, transaction
from django.test.utils import CaptureQueriesContext

from probeapp.models import (
    A, B, Child, Entry, Grand, Owner, Parent, Person, Post, Tag, Tagged,
    TaggedChild, User,
)

print('django from', os.path.dirname(django.__file__))
call_command('migrate', run_syncdb=True, verbosity=0)


def scenario(label, build, act, report):
    with transaction.atomic():
        objs = build()
        try:
            with transaction.atomic():
                with CaptureQueriesContext(connection) as ctx:
                    result = act(objs)
            outcome = 'ok %r' % (result,)
        except (ValueError, TypeError, AttributeError) as e:
            outcome = 'ERROR %s: %s' % (type(e).__name__, e)
            ctx = None
        deletes = None if ctx is None else [q['sql'] for q in ctx.captured_queries if q['sql'].startswith('DELETE')]
        print('--', label)
        print('   delete():', outcome)
        print('   after:', report())
        if deletes is not None:
            print('   DELETE queries (%d):' % len(deletes))
            for d in deletes:
                print('     ', d)
        transaction.set_rollback(True)


def build_cross():
    o = Owner.objects.create(pk=1)
    a = A.objects.create(pk=1, owner=o)
    b = B.objects.create(pk=1, owner=o)
    Entry.objects.create(pk=1, a=a)
    Entry.objects.create(pk=2, b=b)
    Entry.objects.create(pk=3, a=a, b=b)
    return o


scenario(
    'different parent models with equal pks (Owner -> A, B -> Entry.a / Entry.b)',
    build_cross, lambda o: o.delete(),
    lambda: dict(owner=Owner.objects.count(), a=A.objects.count(), b=B.objects.count(), entry=Entry.objects.count()),
)


def build_parent_child():
    p1 = Parent.objects.create(pk=1)
    p2 = Parent.objects.create(pk=2)
    c1 = Child.objects.create(pk=1, parent=p1)
    Child.objects.create(pk=2, parent=p2)
    Grand.objects.create(pk=1, parent=p1)
    Grand.objects.create(pk=2, child=Child.objects.get(pk=2))
    Grand.objects.create(pk=3, child=c1)
    return p1


scenario(
    'Parent(pk=1) and Child(pk=1), Grand FKs to both',
    build_parent_child, lambda p: p.delete(),
    lambda: dict(parent=sorted(Parent.objects.values_list('pk', flat=True)),
                 child=sorted(Child.objects.values_list('pk', flat=True)),
                 grand=sorted(Grand.objects.values_list('pk', flat=True))),
)


def build_generic():
    t = Tagged.objects.create()
    Tag.objects.create(obj=t)
    TaggedChild.objects.create(tagged=t)
    return t


scenario(
    'GenericRelation on parent + fast-deletable reverse FK child',
    build_generic, lambda t: t.delete(),
    lambda: dict(tagged=Tagged.objects.count(), tag=Tag.objects.count(), tagged_child=TaggedChild.objects.count()),
)


def build_users():
    u = User.objects.create(username='u1')
    v = User.objects.create(username='u2')
    Post.objects.create(created_by=u, updated_by=v, by_name=v)
    Post.objects.create(created_by=v, updated_by=u)
    Post.objects.create(created_by=v, updated_by=v, by_name=u)
    Post.objects.create(created_by=v, updated_by=v)
    return u


scenario(
    'issue example: User with Post.created_by / updated_by / by_name(to_field=username)',
    build_users, lambda u: u.delete(),
    lambda: dict(user=User.objects.count(), post=Post.objects.count()),
)


def build_users_qs():
    us = [User.objects.create(username='q%d' % i) for i in range(3)]
    other = User.objects.create(username='keep')
    for u in us:
        Post.objects.create(created_by=u, updated_by=other)
        Post.objects.create(created_by=other, updated_by=u)
    Post.objects.create(created_by=other, updated_by=other)
    return us


scenario(
    'queryset delete of 3 Users',
    build_users_qs, lambda us: User.objects.filter(pk__in=[u.pk for u in us]).delete(),
    lambda: dict(user=User.objects.count(), post=Post.objects.count()),
)


def build_person():
    p = Person.objects.create()
    q = Person.objects.create()
    p.friends.add(q)
    return p


scenario(
    'issue example: Person with symmetrical M2M friends',
    build_person, lambda p: p.delete(),
    lambda: dict(person=Person.objects.count(), through=Person.friends.through.objects.count()),
)
