"""Serialize enum values with MigrationWriter and eval the output back.

Usage: PYTHONPATH=<django tree> python probe_enum_serializer.py
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import django
from django.conf import settings

settings.configure(USE_I18N=True, INSTALLED_APPS=[])
django.setup()

from django.core.validators import RegexValidator
from django.db import models
from django.db.migrations.writer import MigrationWriter

import enummod

print('django from', os.path.dirname(django.__file__))
print('python', sys.version.split()[0])

cases = [
    ('Status.GOOD (issue example)', enummod.Status.GOOD),
    ('re.S single flag', re.S),
    ('re.S | re.M combined', re.S | re.M),
    ('re.I | re.S combined', re.I | re.S),
    ('LocalFlag.A | LocalFlag.B', enummod.LocalFlag.A | enummod.LocalFlag.B),
    ('LocalFlag(0)', enummod.LocalFlag(0)),
    ('PlainFlag.R | PlainFlag.W', enummod.PlainFlag.R | enummod.PlainFlag.W),
    ('Uni.ÜBER (non-ascii name)', enummod.Uni.ÜBER),
    ('Uni.café', enummod.Uni.café),
    ('WithAlias.ALIAS', enummod.WithAlias.ALIAS),
    ('RegexValidator flags=re.I|re.S', RegexValidator('x', flags=re.I | re.S)),
    ('RegexValidator flags=re.S', RegexValidator('x', flags=re.S)),
    ('CharField default=Status.GOOD', models.CharField(default=enummod.Status.GOOD, max_length=10)),
    ('IntegerField default=LocalFlag.A|B', models.IntegerField(default=enummod.LocalFlag.A | enummod.LocalFlag.B)),
]

for label, value in cases:
    try:
        s, imports = MigrationWriter.serialize(value)
    except Exception as e:
        print('%-40s SERIALIZE ERROR %r' % (label, e))
        continue
    ns = {}
    try:
        for imp in sorted(imports):
            exec(imp, ns)
        exec('from django.db import models', ns)
        back = eval(s, ns)
        if isinstance(value, models.Field):
            ok = back.deconstruct()[1:] == value.deconstruct()[1:]
        else:
            ok = back == value
        rt = 'roundtrip-ok' if ok else 'roundtrip-MISMATCH %r' % (back,)
    except Exception as e:
        rt = 'LOAD ERROR %s: %s' % (type(e).__name__, e)
    print('%-40s %s | imports=%s | %s' % (label, s, sorted(imports), rt))
