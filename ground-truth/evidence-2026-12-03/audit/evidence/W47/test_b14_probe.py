from django.contrib import admin
from django.test import TestCase

from .models import Inventory


class Probe(TestCase):
    def render_choices(self, label):
        class InvAdmin(admin.ModelAdmin):
            radio_fields = {"parent": admin.VERTICAL}

            def formfield_for_foreignkey(self, db_field, request, **kwargs):
                if db_field.name == "parent":
                    kwargs["empty_label"] = label
                return super().formfield_for_foreignkey(db_field, request, **kwargs)

        Inventory.objects.create(barcode=1, name="A")
        ma = InvAdmin(Inventory, admin.site)
        form = ma.get_form(None)()
        field = form.fields["parent"]
        choices = [str(lbl) for _, lbl in field.choices]
        html = str(form["parent"])
        print("\nPROBE empty_label=%r -> choices=%r radio_inputs=%d" % (label, choices, html.count('type="radio"')))

    def test_none(self):
        self.render_choices(None)

    def test_empty(self):
        self.render_choices("")

    def test_custom(self):
        self.render_choices("Pick one")
