import argparse

import django
from django.conf import settings

settings.configure(SECRET_KEY="x", INSTALLED_APPS=[])
django.setup()

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError


class StoreOnce(argparse.Action):
    def __call__(self, parser, namespace, values, option_string=None):
        if getattr(namespace, "_seen_" + self.dest, False):
            parser.error("%s given more than once" % option_string)
        setattr(namespace, "_seen_" + self.dest, True)
        setattr(namespace, self.dest, values)


class Command(BaseCommand):
    def add_arguments(self, parser):
        group = parser.add_mutually_exclusive_group(required=True)
        group.add_argument("--shop-id", action=StoreOnce, dest="shop_id")
        group.add_argument("--shop", action=StoreOnce, dest="shop_name")

    def handle(self, *args, **options):
        self.seen = options["shop_id"]


def attempt(label, *args, **kwargs):
    command = Command()
    try:
        call_command(command, *args, **kwargs)
        print("RESULT %s: shop_id=%r" % (label, command.seen))
    except CommandError as error:
        print("RESULT %s: CommandError: %s" % (label, error))


attempt("call_command(cmd, shop_id='5')", shop_id="5")
attempt("call_command(cmd, '--shop-id=5')", "--shop-id=5")
