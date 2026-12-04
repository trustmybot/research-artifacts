from django.db import models


class Parent(models.Model):
    name = models.CharField(max_length=10)


def child(name, ordering):
    meta = type('Meta', (), {'ordering': [ordering], 'app_label': 'w58app'})
    return type(name, (models.Model,), {
        '__module__': __name__,
        'parent': models.ForeignKey(Parent, models.CASCADE, null=True),
        'Meta': meta,
    })


CASES = {
    'parent__isnull (issue)': child('C1', 'parent__isnull'),
    'parent__foo__bar (two unknown parts)': child('C2', 'parent__foo__bar'),
    'parent__isnull__isnull (lookup not last)': child('C3', 'parent__isnull__isnull'),
    'parent__name__lower (transform last)': child('C4', 'parent__name__lower'),
    'parent__name__exact__lower (lookup then transform)': child('C5', 'parent__name__exact__lower'),
}
