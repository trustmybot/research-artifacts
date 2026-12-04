"""Public-API probes of call_command() for django__django-11749. Run with PYTHONPATH=<tree>."""
from io import StringIO

import django
from django.conf import settings

settings.configure(
    SECRET_KEY='x',
    INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError


class Recorder(BaseCommand):
    keys = ()

    def handle(self, *args, **options):
        return repr({k: options.get(k) for k in self.keys})


class RequiredGroup(Recorder):
    keys = ('shop_id', 'shop_name')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', nargs='?', type=int, default=None, dest='shop_id')
        g.add_argument('--shop', nargs='?', type=str, default=None, dest='shop_name')


class OptionalGroup(Recorder):
    keys = ('a', 'b')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=False)
        g.add_argument('--a', type=str, dest='a')
        g.add_argument('--b', type=str, dest='b')


class OptionalSharedDest(Recorder):
    keys = ('mode',)

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group()
        g.add_argument('--fast', action='store_const', const='fast', dest='mode')
        g.add_argument('--slow', action='store_const', const='slow', dest='mode')


class OptionalStoreTrue(Recorder):
    keys = ('x', 'y')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group()
        g.add_argument('--x', action='store_true')
        g.add_argument('--y', action='store_true')


class RequiredStoreTrue(Recorder):
    keys = ('on', 'off')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--on', action='store_true')
        g.add_argument('--off', action='store_true')


class RequiredAppend(Recorder):
    keys = ('tag', 'other')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--tag', action='append')
        g.add_argument('--other')


class RequiredTyped(Recorder):
    keys = ('count', 'name')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--count', type=int)
        g.add_argument('--name')


class RequiredGroupPositional(Recorder):
    keys = ('name', 'ident')

    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('name', nargs='?')
        g.add_argument('--ident')


class SubcommandRequiredGroup(Recorder):
    keys = ('subcommand', 'foo', 'bar')

    def add_arguments(self, parser):
        sub = parser.add_subparsers(dest='subcommand')
        x = sub.add_parser('x')
        g = x.add_mutually_exclusive_group(required=True)
        g.add_argument('--foo')
        g.add_argument('--bar')


def run(label, cmd, *args, **kwargs):
    try:
        result = call_command(cmd, *args, **kwargs)
    except (CommandError, TypeError, ValueError, KeyError, SystemExit) as e:
        result = 'EXCEPTION %s: %s' % (type(e).__name__, e)
    print('%-58s %s' % (label, result))


run('issue: required group shop_id=1', RequiredGroup(), shop_id=1)
run('required group shop_name="x" (dest name)', RequiredGroup(), shop_name='x')
run('required group shop="x" (option name, dest shop_name)', RequiredGroup(), shop='x')
run('required group shop_id=1, shop_name=None', RequiredGroup(), shop_id=1, shop_name=None)
run('required group shop_id=1, shop_name="x" (conflict)', RequiredGroup(), shop_id=1, shop_name='x')
run('required group, nothing passed', RequiredGroup())
run('required group via args "--shop-id=3"', RequiredGroup(), '--shop-id=3')
run('required group count=3 (type=int, nargs=None)', RequiredTyped(), count=3)
run('required group count="abc" (bad int)', RequiredTyped(), count='abc')
run('required group store_true on=True', RequiredStoreTrue(), on=True)
run('required group append tag="t"', RequiredAppend(), tag='t')
run('required group append tag=["t1","t2"]', RequiredAppend(), tag=['t1', 't2'])
run('required group with positional: name="n"', RequiredGroupPositional(), name='n')
run('required group with positional: ident="i"', RequiredGroupPositional(), ident='i')
run('optional group a="A", b="B"', OptionalGroup(), a='A', b='B')
run('optional group a="A", b=None', OptionalGroup(), a='A', b=None)
run('optional group a="A"', OptionalGroup(), a='A')
run('optional store_true group x=False, y=True', OptionalStoreTrue(), x=False, y=True)
run('optional group sharing dest: mode="fast"', OptionalSharedDest(), mode='fast')
run('subcommand x with required group: "x", foo="1"', SubcommandRequiredGroup(), 'x', foo='1')
run('subcommand x with required group: "x", "--foo=1"', SubcommandRequiredGroup(), 'x', '--foo=1')

call_command('migrate', verbosity=0)
for fmt in ('plan', 'list'):
    out = StringIO()
    try:
        call_command('showmigrations', 'auth', format=fmt, stdout=out)
        result = 'OK, %d output lines' % len(out.getvalue().splitlines())
    except CommandError as e:
        result = 'EXCEPTION CommandError: %s' % e
    print('%-58s %s' % ("builtin: showmigrations auth format=%r" % fmt, result))
