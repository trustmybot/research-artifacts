import json
import warnings

import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['p19app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection
from django.http import HttpResponse
from django.test import RequestFactory
from django.utils.functional import SimpleLazyObject
from django.views.generic import TemplateView
from p19app.models import Account

warnings.simplefilter('ignore')
with connection.schema_editor() as ed:
    ed.create_model(Account)
Account.objects.create(slug='abc')
seen = {}


class OfferView(TemplateView):
    def get_context_data(self, **kwargs):
        seen.update(kwargs)
        return {}

    def render_to_response(self, context, **kw):
        return HttpResponse('')


OfferView.as_view()(RequestFactory().get('/'), offer_slug='abc', pk=1)
slug = seen['offer_slug']


def attempt(label, fn):
    try:
        print(label, '->', fn())
    except Exception as e:
        print(label, '-> ERROR', type(e).__name__, str(e)[:80])


attempt('0 type of TemplateView kwarg', lambda: type(slug).__name__)
attempt('1 issue: Account.objects.filter(slug=kwarg).count()', lambda: Account.objects.filter(slug=slug).count())
attempt('2 Account.objects.filter(pk=int kwarg).count()', lambda: Account.objects.filter(pk=seen['pk']).count())
attempt('3 kwarg + "x"', lambda: slug + 'x')
attempt('4 json.dumps(kwarg)', lambda: json.dumps(slug))


def raw():
    with connection.cursor() as c:
        c.execute('SELECT COUNT(*) FROM p19app_account WHERE slug = %s', [slug])
        return c.fetchone()[0]


attempt('5 raw cursor.execute with kwarg param', raw)
attempt('6 filter(slug=SimpleLazyObject(lambda: "abc")) outside views', lambda: Account.objects.filter(slug=SimpleLazyObject(lambda: 'abc')).count())
