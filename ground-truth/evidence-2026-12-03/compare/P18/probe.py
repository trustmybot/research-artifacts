import sys
import types

from django.conf import settings

for name in ('root_urls', 'other_urls'):
    m = types.ModuleType(name)
    m.urlpatterns = []
    sys.modules[name] = m
settings.configure(ROOT_URLCONF='root_urls')
import django
django.setup()

from django.urls import clear_url_caches, get_resolver, set_urlconf
from django.urls import resolvers

r1 = get_resolver()
r2 = get_resolver('root_urls')
print('get_resolver() is get_resolver(ROOT_URLCONF):', r1 is r2)
set_urlconf('other_urls')
r3 = get_resolver()
print('after set_urlconf(other_urls): get_resolver().urlconf_name =', r3.urlconf_name)
set_urlconf(None)
clear_url_caches()
print('after clear_url_caches new object:', get_resolver() is not r1)
