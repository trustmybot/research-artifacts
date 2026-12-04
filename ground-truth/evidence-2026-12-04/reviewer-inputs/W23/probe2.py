import re
import sys

import django
from django.apps import AppConfig
from django.conf import settings

MODE = sys.argv[1]


class LibraryConfig(AppConfig):
    name = '__main__'
    label = 'library'


settings.configure(
    DEBUG=True,
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.admin', 'django.contrib.auth', 'django.contrib.contenttypes',
                    'django.contrib.sessions', 'django.contrib.messages', '__main__.LibraryConfig'],
    MIDDLEWARE=['django.contrib.sessions.middleware.SessionMiddleware',
                'django.contrib.auth.middleware.AuthenticationMiddleware',
                'django.contrib.messages.middleware.MessageMiddleware'],
    TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates', 'APP_DIRS': True,
                'OPTIONS': {'context_processors': ['django.template.context_processors.request',
                                                   'django.contrib.auth.context_processors.auth',
                                                   'django.contrib.messages.context_processors.messages']}}],
    ROOT_URLCONF='__main__',
    DEFAULT_AUTO_FIELD='django.db.models.AutoField',
    ALLOWED_HOSTS=['testserver'],
    USE_TZ=False,
    SECRET_KEY='probe-only',
)
django.setup()

from django.contrib import admin
from django.core import checks
from django.core.management import call_command
from django.db import connection, models
from django.http import HttpResponse
from django.test import Client
from django.urls import include, path


class Author(models.Model):
    name = models.CharField(max_length=10)

    def __str__(self):
        return self.name


class Book(models.Model):
    title = models.CharField(max_length=10)
    author = models.ForeignKey(Author, models.CASCADE)


class BookAdmin(admin.ModelAdmin):
    readonly_fields = ['author']


staff_site = admin.AdminSite(name='staff')
staff_site.register(Author)
staff_site.register(Book, BookAdmin)
admin.site.register(Author)
admin.site.register(Book, BookAdmin)


def people_index(request):
    return HttpResponse('people')


urlpatterns = [
    path('admin/', admin.site.urls),
    path('staff-admin/', staff_site.urls),
]
if MODE in ('collide', 'collide_default'):
    people_patterns = ([path('', people_index, name='index')], 'staff')
    urlpatterns.append(path('people/', include(people_patterns, namespace='directory' if MODE == 'collide' else None)))

print('mode:', MODE)
print('system checks (django.core.checks.run_checks):', checks.run_checks())
call_command('check')
call_command('migrate', verbosity=0)
with connection.schema_editor() as editor:
    editor.create_model(Author)
    editor.create_model(Book)

from django.contrib.auth.models import User

user = User.objects.create_superuser('su', 'su@example.com', 'x')
book = Book.objects.create(title='t', author=Author.objects.create(name='Ann'))
client = Client()
client.force_login(user)
for prefix in ('admin', 'staff-admin'):
    response = client.get('/%s/library/book/%s/change/' % (prefix, book.pk))
    match = re.search(r'<div class="readonly">(.*?)</div>', response.content.decode(), re.S)
    print('GET /%s/library/book/%s/change/ -> %s, read-only author field: %s' % (
        prefix, book.pk, response.status_code, match.group(1).strip() if match else None))
