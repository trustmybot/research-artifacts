import sys

import django
from django.conf import settings

cnf = sys.argv[1]
settings.configure(
    DATABASES={
        "default": {
            "ENGINE": "django.db.backends.mysql",
            "NAME": "",
            "USER": "",
            "PASSWORD": "",
            "OPTIONS": {"read_default_file": cnf},
        }
    },
    INSTALLED_APPS=[],
)
django.setup()

from django.db import connection

import MySQLdb

print("django", django.get_version(), "| mysqlclient", MySQLdb.version_info, "| client lib", MySQLdb.get_client_info())
params = connection.get_connection_params()
print("connect kwargs:", {k: v for k, v in sorted(params.items()) if k not in ("conv", "client_flag")})
try:
    with connection.cursor() as cur:
        cur.execute("SELECT CURRENT_USER(), DATABASE(), VERSION()")
        print("connected:", cur.fetchone())
except Exception as exc:
    print("RAISED", type(exc).__name__, exc)
