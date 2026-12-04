import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth", "django.contrib.admin", "admin_widgets"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    USE_TZ=False,
)
django.setup()

from django.contrib import admin
from admin_widgets.models import Inventory

SENTINEL = object()


def make(label):
    class A(admin.ModelAdmin):
        radio_fields = {"parent": admin.VERTICAL}

        def formfield_for_foreignkey(self, db_field, request, **kwargs):
            if label is not SENTINEL:
                kwargs["empty_label"] = label
            return super().formfield_for_foreignkey(db_field, request, **kwargs)

    return A(Inventory, admin.site)


for label in [SENTINEL, "Custom", "", None]:
    ma = make(label)
    f = ma.formfield_for_dbfield(Inventory._meta.get_field("parent"), request=None)
    print("passed=%r -> empty_label=%r" % ("<unset>" if label is SENTINEL else label, f.empty_label))
