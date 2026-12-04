import re
import django
from django.conf import settings

settings.configure(
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.contenttypes', 'django.contrib.auth', 'django.contrib.admin',
                    'django.contrib.sessions', 'django.contrib.messages'],
    ROOT_URLCONF=__name__,
    SECRET_KEY='x',
    MIDDLEWARE=['django.contrib.sessions.middleware.SessionMiddleware',
                'django.contrib.auth.middleware.AuthenticationMiddleware',
                'django.contrib.messages.middleware.MessageMiddleware'],
    TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates', 'APP_DIRS': True,
                'OPTIONS': {'context_processors': ['django.contrib.auth.context_processors.auth',
                                                   'django.contrib.messages.context_processors.messages',
                                                   'django.template.context_processors.request']}}],
    ALLOWED_HOSTS=['*'],
)
django.setup()

from django.contrib import admin
from django.contrib.admin.models import LogEntry, ADDITION
from django.contrib.auth.models import User
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import Client
from django.urls import include, path


class LogAdmin(admin.ModelAdmin):
    readonly_fields = ['user', 'content_type']


custom = admin.AdminSite(name='custom')
custom.register(LogEntry, LogAdmin)
custom.register(User)
twin = admin.AdminSite(name='twin')
twin.register(LogEntry, LogAdmin)
admin.site.register(ContentType)

urlpatterns = [
    path('admin/', admin.site.urls),
    path('outer/', include(([path('custom/', custom.urls)], 'outerapp'), namespace='outer')),
    path('twin/', twin.urls),
    path('top/', custom.urls) if False else path('x/', admin.site.urls),
]

call_command('migrate', verbosity=0)
su = User.objects.create_superuser('su', 'su@x.com', 'pw')
ct = ContentType.objects.get_for_model(User)
le = LogEntry.objects.create(user=su, content_type=ct, object_id='1', object_repr='su', action_flag=ADDITION)

c = Client()
c.force_login(su)
for label, url in [
    ('twin site: User/ContentType registered only on default site', '/twin/admin/logentry/%d/change/' % le.pk),
]:
    r = c.get(url)
    divs = [d.strip() for d in re.findall(r'<div class="readonly">(.*?)</div>', r.content.decode(), re.S)]
    print('PROBE', label, '| GET', url, '->', r.status_code, '|', divs)
