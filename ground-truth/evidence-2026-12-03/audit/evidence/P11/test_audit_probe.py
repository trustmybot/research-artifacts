from django.db import IntegrityError, connection
from django.db.models import (
    CASCADE, AutoField, BigAutoField, CharField, ForeignKey, IntegerField,
    OneToOneField, SlugField,
)
from django.test import TransactionTestCase
from django.test.utils import CaptureQueriesContext

from .models import Author, Note


class AuditProbe(TransactionTestCase):
    available_apps = []

    def tearDown(self):
        with connection.cursor() as cursor:
            existing = {t.name for t in connection.introspection.get_table_list(cursor)}
        with connection.schema_editor() as editor:
            for model in (Author, Note):
                if model._meta.db_table in existing:
                    editor.delete_model(model)

    def probe(self, label, field, name, rows=True):
        with connection.schema_editor() as editor:
            editor.create_model(Author)
            editor.create_model(Note)
        if rows:
            Author.objects.create(name='A1', height=1)
            Author.objects.create(name='A2', height=2)
        field.set_attributes_from_name(name)
        try:
            with CaptureQueriesContext(connection) as ctx:
                with connection.schema_editor() as editor:
                    editor.add_field(Author, field)
            remake = any('CREATE TABLE' in q['sql'].upper() for q in ctx.captured_queries)
            with connection.cursor() as cursor:
                cons = connection.introspection.get_constraints(cursor, Author._meta.db_table)
            col = field.column
            uniq = sum(1 for c in cons.values() if c['columns'] == [col] and c['unique'])
            pk = sum(1 for c in cons.values() if c['columns'] == [col] and c['primary_key'])
            print('PROBE %s: ok remake=%s uniques=%s pk=%s' % (label, remake, uniq, pk))
        except Exception as e:
            print('PROBE %s: %s: %s' % (label, type(e).__name__, e))

    def test_o2o_null(self):
        self.probe('o2o_null', OneToOneField(Note, CASCADE, null=True), 'note')

    def test_fk_unique_null(self):
        self.probe('fk_unique_null', ForeignKey(Note, CASCADE, null=True, unique=True), 'unote')

    def test_char_unique_null(self):
        self.probe('char_unique_null', CharField(max_length=10, null=True, unique=True), 'code')

    def test_slug_unique_null(self):
        self.probe('slug_unique_null', SlugField(null=True, unique=True), 'slug')

    def test_int_unique_null(self):
        self.probe('int_unique_null', IntegerField(null=True, unique=True), 'num')

    def test_int_pk_null_norows(self):
        self.probe('int_primary_key_null_norows', IntegerField(primary_key=True, null=True), 'newpk', rows=False)

    def test_fk_null(self):
        self.probe('fk_null_nonunique', ForeignKey(Note, CASCADE, null=True), 'fknote')

    def test_char_null(self):
        self.probe('char_null_nonunique', CharField(max_length=10, null=True), 'plain')

    def test_char_default(self):
        self.probe('char_default', CharField(max_length=10, default='x'), 'withdef')

    def test_char_unique_null_db_default_none(self):
        f = CharField(max_length=10, null=True, unique=True, blank=True)
        self.probe('char_unique_null_blank', f, 'code2')
