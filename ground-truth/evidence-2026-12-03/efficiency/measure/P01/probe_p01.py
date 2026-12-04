"""Measure the P01 (django-11749, Refact) remarks: the required-group block is pasted twice in call_command, so each
group option goes to the parser twice. Run with PYTHONPATH=<tree>. Records the argv handed to parse_args, type
converter calls, DB queries in a DB-backed converter, and the returned value."""
import argparse
import json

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
from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.db import connection
from django.test.utils import CaptureQueriesContext

ARGV = []
orig_parse_args = CommandParser.parse_args


def recording_parse_args(self, args=None, namespace=None):
    ARGV.append(list(args) if args is not None else None)
    return orig_parse_args(self, args, namespace)


CommandParser.parse_args = recording_parse_args

CONVERTER_CALLS = []


def counted_int(value):
    CONVERTER_CALLS.append(value)
    return int(value)


def existing_user_pk(value):
    if not User.objects.filter(pk=value).exists():
        raise argparse.ArgumentTypeError('no user %s' % value)
    return int(value)


class Plain(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', dest='shop_id')
        g.add_argument('--shop', dest='shop_name')

    def handle(self, *args, **options):
        return repr((options['shop_id'], options['shop_name']))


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


def run(cmd, **kw):
    ARGV.clear()
    CONVERTER_CALLS.clear()
    with CaptureQueriesContext(connection) as ctx:
        try:
            value = call_command(cmd, **kw)
        except CommandError as e:
            value = 'CommandError: %s' % e
    return dict(value=value, parse_args_argv=ARGV[-1] if ARGV else None, converter_calls=len(CONVERTER_CALLS),
                queries=len(ctx.captured_queries))


call_command('migrate', verbosity=0)
User.objects.create(pk=7, username='u7')

out = {
    'plain_shop_id': run(Plain(), shop_id='5'),
    'converter_shop_id': run(Converter(), shop_id='5'),
    'db_converter_user_id': run(DbConverter(), user_id=7),
}
print('RESULT ' + json.dumps(out))
