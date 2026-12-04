"""parse_http_date on RFC 850 two-digit years with utcnow pinned to chosen years.

Usage: PYTHONPATH=<django tree> python probe_parse_http_date.py
"""
import datetime as real_dt
import os
from unittest import mock

import django
from django.utils import http

REAL_DATETIME = real_dt.datetime
print('django from', os.path.dirname(django.__file__))


def rfc7231(yy, now_year):
    cands = [c * 100 + yy for c in range(now_year // 100 - 1, now_year // 100 + 2)]
    ok = [y for y in cands if y - now_year <= 50]
    return max(ok)


cases = [(2101, 51), (2101, 0), (2101, 52), (2150, 0), (2150, 71), (2060, 5), (2060, 10), (2019, 69), (2019, 70), (2048, 99), (2099, 0)]
for now_year, yy in cases:
    now = REAL_DATETIME(now_year, 1, 1)
    with mock.patch('django.utils.http.datetime.datetime') as m:
        m.side_effect = REAL_DATETIME
        m.utcnow = mock.Mock(return_value=now)
        ts = http.parse_http_date('Sunday, 01-Jan-%02d 00:00:00 GMT' % yy)
    got = (REAL_DATETIME(1970, 1, 1) + real_dt.timedelta(seconds=ts)).year
    want = rfc7231(yy, now_year)
    print('now=%d yy=%02d -> %d  (RFC 7231: %d) %s' % (now_year, yy, got, want, 'OK' if got == want else 'WRONG'))
