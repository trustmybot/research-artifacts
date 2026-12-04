from django.conf import settings
settings.configure()
import django
django.setup()

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

CALLS = []


def counting_int(v):
    CALLS.append(v)
    return int(v)


class Cmd(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', nargs='?', type=counting_int, default=None, dest='shop_id')
        g.add_argument('--shop', nargs='?', type=str, default=None, dest='shop_name')

    def handle(self, *args, **opts):
        return 'shop_id=%r shop_name=%r' % (opts['shop_id'], opts['shop_name'])


class CmdDest(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=True)
        g.add_argument('--shop-id', type=int, dest='shop')
        g.add_argument('--shop-name', dest='name')

    def handle(self, *args, **opts):
        return 'shop=%r name=%r' % (opts['shop'], opts['name'])


class CmdOptional(BaseCommand):
    def add_arguments(self, parser):
        g = parser.add_mutually_exclusive_group(required=False)
        g.add_argument('--a', dest='a')
        g.add_argument('--b', dest='b')

    def handle(self, *args, **opts):
        return 'a=%r b=%r' % (opts['a'], opts['b'])


class CmdSub(BaseCommand):
    def add_arguments(self, parser):
        sub = parser.add_subparsers(dest='sub')
        p = sub.add_parser('go')
        g = p.add_mutually_exclusive_group(required=True)
        g.add_argument('--x', dest='x')
        g.add_argument('--y', dest='y')

    def handle(self, *args, **opts):
        return 'sub=%r x=%r y=%r' % (opts.get('sub'), opts.get('x'), opts.get('y'))


def run(label, fn):
    del CALLS[:]
    try:
        r = fn()
    except (CommandError, TypeError, SystemExit) as e:
        r = '%s: %s' % (type(e).__name__, e)
    print(label, '->', r, '| type() calls:', len(CALLS))


run("Cmd shop_id=1", lambda: call_command(Cmd(), shop_id=1))
run("Cmd shop_name='x'", lambda: call_command(Cmd(), shop_name='x'))
run("Cmd shop_id=1, shop_name='x'", lambda: call_command(Cmd(), shop_id=1, shop_name='x'))
run("CmdDest shop=5 (dest name)", lambda: call_command(CmdDest(), shop=5))
run("CmdOptional a=1, b=2", lambda: call_command(CmdOptional(), a='1', b='2'))
run("CmdSub 'go', x='1'", lambda: call_command(CmdSub(), 'go', x='1'))
run("CmdDest shop_id=5 (option name, dest differs)", lambda: call_command(CmdDest(), shop_id=5))
