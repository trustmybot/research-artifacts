import re

import django
from django.apps import AppConfig
from django.conf import settings


class LibraryConfig(AppConfig):
    name = "__main__"
    label = "library"


settings.configure(
    DEBUG=True,
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=[
        "django.contrib.admin", "django.contrib.auth", "django.contrib.contenttypes",
        "django.contrib.sessions", "django.contrib.messages", "__main__.LibraryConfig",
    ],
    MIDDLEWARE=[
        "django.contrib.sessions.middleware.SessionMiddleware",
        "django.contrib.auth.middleware.AuthenticationMiddleware",
        "django.contrib.messages.middleware.MessageMiddleware",
    ],
    TEMPLATES=[{
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": [
            "django.template.context_processors.request",
            "django.contrib.auth.context_processors.auth",
            "django.contrib.messages.context_processors.messages",
        ]},
    }],
    ROOT_URLCONF="__main__",
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
    ALLOWED_HOSTS=["testserver"],
    USE_TZ=False,
    SECRET_KEY="probe-only",
)
django.setup()

from django.contrib import admin
from django.contrib.auth.models import User
from django.core import checks
from django.core.management import call_command
from django.db import connection, models
from django.http import HttpResponse
from django.test import Client
from django.urls import clear_url_caches, include, path


class Author(models.Model):
    name = models.CharField(max_length=10)

    def __str__(self):
        return self.name


class Book(models.Model):
    title = models.CharField(max_length=10)
    author = models.ForeignKey(Author, models.CASCADE)


class BookAdmin(admin.ModelAdmin):
    readonly_fields = ["author"]


staff_site = admin.AdminSite(name="staff")
staff_site.register(Author)
staff_site.register(Book, BookAdmin)
admin.site.register(Author)
admin.site.register(Book, BookAdmin)


def people_index(request):
    return HttpResponse("people")


admin_urls = [
    path("admin/", admin.site.urls),
    path("staff-admin/", staff_site.urls),
]
people_urls = path("people/", include(([path("", people_index, name="index")], "staff"), namespace="directory"))
urlpatterns = list(admin_urls)

call_command("migrate", verbosity=0)
with connection.schema_editor() as editor:
    editor.create_model(Author)
    editor.create_model(Book)

user = User.objects.create_superuser("su", "su@example.com", "x")
book = Book.objects.create(title="t", author=Author.objects.create(name="Ann"))
client = Client()
client.force_login(user)

for label, patterns in (("admin sites only", admin_urls), ("with an app named staff under another namespace", admin_urls + [people_urls])):
    urlpatterns[:] = patterns
    clear_url_caches()
    print("RESULT %s: system checks -> %r" % (label, [message.id for message in checks.run_checks()]))
    for prefix in ("admin", "staff-admin"):
        response = client.get("/%s/library/book/%s/change/" % (prefix, book.pk))
        match = re.search(r'<div class="readonly">(.*?)</div>', response.content.decode(), re.S)
        print("RESULT %s: /%s/ change page -> %s, read-only author field: %s" % (
            label, prefix, response.status_code, match.group(1).strip() if match else None))
