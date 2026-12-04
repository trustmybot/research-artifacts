"""Public-API probes for django__django-11333 (get_resolver caching). Run with PYTHONPATH=<tree>:<tree>/tests."""
import django
from django.conf import settings

settings.configure(
    DEBUG=True,
    SECRET_KEY='x',
    ROOT_URLCONF='check_framework.urls.name_with_colon',
    INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth'],
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
)
django.setup()

from django.core.checks.urls import check_url_config
from django.urls import get_resolver, reverse, resolve, set_urlconf, get_urlconf, clear_url_caches
from django.urls.resolvers import URLResolver

populate_calls = []
_orig = URLResolver._populate


def counting(self):
    populate_calls.append(self.urlconf_name)
    return _orig(self)


URLResolver._populate = counting


def show(label, value):
    print('%-62s %r' % (label, value))


print('--- probe 1: issue scenario (get_resolver before and after set_urlconf(ROOT_URLCONF))')
clear_url_caches(); set_urlconf(None); populate_calls.clear()
r1 = get_resolver(get_urlconf())
r1.reverse_dict
set_urlconf(settings.ROOT_URLCONF)
r2 = get_resolver(get_urlconf())
r2.reverse_dict
show('same resolver object before/after set_urlconf', r1 is r2)
show('URLResolver._populate calls', len(populate_calls))
set_urlconf(None)

print('--- probe 2: get_resolver() with a thread-local urlconf different from ROOT_URLCONF')
clear_url_caches()
set_urlconf('check_framework.urls.no_warnings')
show('get_resolver().urlconf_name', get_resolver().urlconf_name)
show('get_resolver(None).urlconf_name', get_resolver(None).urlconf_name)

print('--- probe 3: system check check_url_config() while a thread-local urlconf is set')
show('check ids (ROOT_URLCONF has a name with a colon -> urls.W003)', [m.id for m in check_url_config(None)])
set_urlconf(None)
clear_url_caches()
show('check ids with no thread-local urlconf', [m.id for m in check_url_config(None)])

print('--- probe 4: clear_url_caches() really drops the cached resolver')
a = get_resolver()
clear_url_caches()
b = get_resolver()
show('new object after clear_url_caches()', a is not b)

print('--- probe 5: explicit urlconfs and falsy keys')
show("resolve('/foo/', urlconf=no_warnings) view", resolve('/foo/', urlconf='check_framework.urls.no_warnings').func.__name__)
show("get_resolver('') is get_resolver()", get_resolver('') is get_resolver())
show("get_resolver(settings.ROOT_URLCONF) is get_resolver()", get_resolver(settings.ROOT_URLCONF) is get_resolver())
