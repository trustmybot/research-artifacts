import django
from django.conf import settings
settings.configure(INSTALLED_APPS=['w16app'], DATABASES={'default': {'ENGINE': 'django.db.backends.sqlite3', 'NAME': ':memory:'}})
django.setup()
from django.db import connection
from django.test.utils import CaptureQueriesContext
from w16app.models import Item, Derived, Tagged

with connection.schema_editor() as ed:
    for m in (Item, Derived, Tagged):
        ed.create_model(m)


def rows():
    return sorted((i.uid, i.f) for i in Item.objects.all()), Derived.objects.count()


# 1. issue scenario via pk = None
d = Derived.objects.create(f=True)
obj = Item.objects.get(pk=d.pk).derived
obj.pk = None
obj.f = False
obj.save()
print('1 pk=None then save: items/derived =', rows())

# 2. issue literal scenario: parent pk attname (uid) = None
Item.objects.all().delete()
d = Derived.objects.create(f=True)
obj = Item.objects.get(pk=d.pk).derived
obj.uid = None
obj.f = False
obj.save()
print('2 uid=None then save: items/derived =', rows())

# 3. setting pk to a non-None value syncs parent pk?
Item.objects.all().delete()
d = Derived.objects.create(f=True)
old = d.pk
d.pk = old + 100
print('3 after d.pk = old+100: uid =', d.uid - old, 'item_ptr_id =', d.item_ptr_id - old, '(relative to old pk)')

# 4. _state.adding after pk=None and query count of save for UUID-default pk
t = Tagged.objects.create(name='a')
t.pk = None
print('4 _state.adding after pk=None:', t._state.adding)
with CaptureQueriesContext(connection) as c:
    t.save()
print('4 queries for save() after pk=None on UUID-default pk:', len(c), [q['sql'].split()[0] for q in c.captured_queries])

from w16app.models import Person, Politician, Congressman
with connection.schema_editor() as ed:
    for m in (Person, Politician, Congressman):
        ed.create_model(m)
Politician.objects.create(title='pad')
c = Congressman.objects.create(state='CA', name='Alice', title='Rep')
print('5 created: pk', c.pk, 'id', c.id, 'politician_id', c.politician_id, 'politician_ptr_id', c.politician_ptr_id)
c.pk = c.pk + 7
print('5 after c.pk = pk+7: pk', c.pk, 'id', c.id, 'politician_id', c.politician_id, 'politician_ptr_id', c.politician_ptr_id)

c1 = Congressman.objects.create(state='PA', name='John', title='senator 1')
c2 = Person.objects.get(pk=c1.pk).congressman
c2.pk = None
c2.name = 'Bill'; c2.title = 'senator 2'; c2.state = 'NY'
try:
    c2.save()
    print('6 congressman pk=None save: persons', sorted(Person.objects.values_list('name', flat=True)), 'politicians', sorted(Politician.objects.values_list('title', flat=True)), 'congressmen', Congressman.objects.count())
except Exception as e:
    print('6 ERROR', type(e).__name__, e)
