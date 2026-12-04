"""Probes for the duplicated required-group block in P01 (django__django-11749). Run with PYTHONPATH=<tree>.

Each kwarg of a required mutually exclusive group is passed once through call_command(); the probes
count how many times argparse processes it (type converter calls, DB queries in a converter, custom actions).
"""
import argparse

import django
from django.conf import settings

settings.configure(
    SECRET_KEY='x',
    INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.contrib.auth.models import User
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import connection
from django.test.utils import CaptureQueriesContext

converter_calls = []


def counted_int(value):
    converter_calls.append(value)
    return int(value)


def existing_user_pk(value):
    if not User.objects.filter(pk=value).exists():
        raise argparse.ArgumentTypeError('no user %s' % value)
    return int(value)


class TrackSelection(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        setattr(namespace, self.dest, values)
        seen = list(getattr(namespace, 'selected_via', None) or [])
        seen.append(option_string)
        namespace.selected_via = seen


class StoreOnce(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        if getattr(namespace, '_seen_' + self.dest, False):
            parser.error('%s given more than once' % option_string)
        setattr(namespace, '_seen_' + self.dest, True)
        setattr(namespace, self.dest, values)


class Converter(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', type=counted_int, dest='shop_id')
        g.add_argument('--shop', dest='shop_name')

    def handle(self, *args, **options):
        return repr(options['shop_id'])


class DbConverter(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--user-id', type=existing_user_pk, dest='user_id')
        g.add_argument('--username', dest='username')

    def handle(self, *args, **options):
        return repr(options['user_id'])


class Tracking(BaseCommand):
    def add_arguments(self, parser):
        parser.set_defaults(selected_via=None)
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', action=TrackSelection, dest='shop_id')
        g.add_argument('--shop', action=TrackSelection, dest='shop_name')

    def handle(self, *args, **options):
        return repr({'shop_id': options['shop_id'], 'selected_via': options['selected_via']})


class Once(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', action=StoreOnce, dest='shop_id')
        g.add_argument('--shop', action=StoreOnce, dest='shop_name')

    def handle(self, *args, **options):
        return repr(options['shop_id'])


def run(label, fn):
    try:
        result = fn()
    except CommandError as e:
        result = 'EXCEPTION CommandError: %s' % e
    print('%-62s %s' % (label, result))


call_command('migrate', verbosity=0)
User.objects.create(pk=7, username='u7')

run('type converter: call_command(cmd, shop_id="5")', lambda: call_command(Converter(), shop_id='5'))
print('%-62s %r' % ('  converter calls', converter_calls))

with CaptureQueriesContext(connection) as ctx:
    run('DB-backed type converter: call_command(cmd, user_id=7)', lambda: call_command(DbConverter(), user_id=7))
print('%-62s %d' % ('  DB queries during the call', len(ctx.captured_queries)))

run('custom action tracking options: call_command(cmd, shop_id="5")', lambda: call_command(Tracking(), shop_id='5'))
run('custom store-once action: call_command(cmd, shop_id="5")', lambda: call_command(Once(), shop_id='5'))
run('custom store-once action via args "--shop-id=5"', lambda: call_command(Once(), '--shop-id=5'))
