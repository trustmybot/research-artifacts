import datetime
from unittest import mock

from django.utils.http import parse_http_date

real = datetime.datetime


def at_year(y):
    class Fake(real):
        @classmethod
        def utcnow(cls):
            return real(y, 6, 1)
    return Fake


for now in (None, 2026, 2075, 2099, 2150, 1999):
    out = []
    for yy in ('00', '26', '76', '77', '99', '49', '50'):
        s = 'Sunday, 06-Nov-%s 08:49:37 GMT' % yy
        if now is None:
            ts = parse_http_date(s)
        else:
            with mock.patch('datetime.datetime', at_year(now)):
                ts = parse_http_date(s)
        out.append('%s->%d' % (yy, real.utcfromtimestamp(ts).year))
    print('now=%s' % (now or 'real'), ' '.join(out))
