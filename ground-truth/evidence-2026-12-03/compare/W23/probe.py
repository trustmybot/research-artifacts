import re
import sys
sys.path.insert(0, sys.argv[1])
sys.path.insert(0, '<scratch>/compare/W23')
import django
from django.conf import settings

settings.configure(
    DEBUG=True,
    DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}},
    INSTALLED_APPS=['django.contrib.admin', 'django.contrib.auth', 'django.contrib.contenttypes',
                    'django.contrib.sessions', 'django.contrib.messages', 'w23app'],
    MIDDLEWARE=['django.contrib.sessions.middleware.SessionMiddleware',
                'django.contrib.auth.middleware.AuthenticationMiddleware',
                'django.contrib.messages.middleware.MessageMiddleware'],
    TEMPLATES=[{'BACKEND': 'django.template.backends.django.DjangoTemplates', 'APP_DIRS': True,
                'OPTIONS': {'context_processors': ['django.template.context_processors.request',
                                                   'django.contrib.auth.context_processors.auth',
                                                   'django.contrib.messages.context_processors.messages']}}],
    ROOT_URLCONF='w23app.urls',
    DEFAULT_AUTO_FIELD='django.db.models.AutoField',
    ALLOWED_HOSTS=['testserver'],
    USE_TZ=False,
    SECRET_KEY='probe-only',
)
django.setup()
from django.core.management import call_command
from django.test import Client
from django.test.utils import setup_test_environment

setup_test_environment()
call_command('migrate', run_syncdb=True, verbosity=0)
from django.contrib.auth.models import User
from w23app.models import Author, Book

user = User.objects.create_superuser('su', 'su@example.com', 'x')
book = Book.objects.create(title='t', author=Author.objects.create(name='Ann'))
c = Client()
c.force_login(user)
for prefix in ('admin', 'custom-full', 'custom-partial'):
    r = c.get(f'/{prefix}/w23app/book/{book.pk}/change/')
    m = re.search(r'<div class="readonly">(.*?)</div>', r.content.decode(), re.S)
    print(f'/{prefix}/ book change page: status={r.status_code} author readonly field = {m.group(1).strip() if m else None}')
