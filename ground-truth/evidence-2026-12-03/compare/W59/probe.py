import django
from django.conf import settings
settings.configure(INSTALLED_APPS=[], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.core.exceptions import ObjectDoesNotExist
from django.db import IntegrityError, connection, models, transaction


class Product(models.Model):
    sku = models.CharField(primary_key=True, max_length=50)

    class Meta:
        app_label = 'probe'


class Order(models.Model):
    product = models.ForeignKey(Product, models.CASCADE)

    class Meta:
        app_label = 'probe'


class Parent(models.Model):
    code = models.CharField(max_length=10, null=True, unique=True)

    class Meta:
        app_label = 'probe'


class Child(models.Model):
    parent = models.ForeignKey(Parent, models.CASCADE, to_field='code')

    class Meta:
        app_label = 'probe'


with connection.schema_editor() as e:
    for m in (Product, Order, Parent, Child):
        e.create_model(m)


def attempt(label, fn):
    try:
        with transaction.atomic():
            print(label, '->', fn())
    except (IntegrityError, KeyError, ObjectDoesNotExist) as exc:
        print(label, '-> %s: %s' % (type(exc).__name__, exc))


def issue_case():
    order = Order()
    order.product = Product()
    order.product.sku = 'foo'
    order.product.save()
    order.save()
    return 'saved product_id=%r; Order.filter(product=order.product).exists()=%s' % (order.product_id, Order.objects.filter(product=order.product).exists())


def pk_changed_after_assignment():
    p = Product.objects.create(sku='a')
    order = Order(product=p)
    p.sku = 'b'
    p.save()
    order.save()
    return 'saved product_id=%r; DB product_id=%r; order.product.sku=%r' % (
        order.product_id, Order.objects.get(pk=order.pk).product_id, order.product.sku)


def to_field_set_after_assignment():
    p = Parent()
    c = Child()
    c.parent = p
    p.code = 'X'
    p.save()
    c.save()
    return 'saved parent_id=%r (Parent pk=%r)' % (c.parent_id, p.pk)


attempt('issue: FK to CharField pk set after assignment', issue_case)
attempt('related pk changed after assignment (saved as new row)', pk_changed_after_assignment)
attempt('to_field FK, to_field value set after assignment', to_field_set_after_assignment)
