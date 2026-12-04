import django
from django.conf import settings
settings.configure(INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth", "django.contrib.admin"])
django.setup()
from django.contrib.admin.templatetags.admin_modify import submit_row
from django.template import Context
for add in (True, False):
    for chg in (True, False):
        ctx = Context({"add": False, "change": True, "is_popup": False, "save_as": True,
                       "has_add_permission": add, "has_change_permission": chg, "has_view_permission": True,
                       "has_editable_inline_admin_formsets": False, "has_delete_permission": False})
        print("add=%s change=%s -> show_save_as_new=%s" % (add, chg, submit_row(ctx)["show_save_as_new"]))
