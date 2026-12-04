import json
import warnings

import django
from django.conf import settings

settings.configure(
    DEBUG=True,
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    INSTALLED_APPS=["django.contrib.auth", "django.contrib.contenttypes"],
    TEMPLATES=[{"BACKEND": "django.template.backends.django.DjangoTemplates", "DIRS": [], "OPTIONS": {"loaders": [
        ("django.template.loaders.locmem.Loader", {"t.html": "{{ result }}|{{ slug }}"}),
    ]}}],
)
django.setup()
warnings.simplefilter("ignore")

from django.contrib.auth.models import Group, Permission, User
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.db import connection
from django.shortcuts import get_object_or_404
from django.test import RequestFactory
from django.views.generic import TemplateView

call_command("migrate", verbosity=0)
g = Group.objects.create(name="abc")
u = User.objects.create(username="abc")
u.groups.add(g)
ct = ContentType.objects.get_for_model(User)
rf = RequestFactory()


def via_view(url_kwargs, fn):
    class V(TemplateView):
        template_name = "t.html"

        def get_context_data(self, **kwargs):
            ctx = super().get_context_data(**kwargs)
            ctx["result"] = fn(kwargs)
            return ctx

    resp = V.as_view()(rf.get("/"), **url_kwargs)
    resp.render()
    return resp.context_data["result"], resp.content.decode()


def show(label, url_kwargs, fn):
    try:
        r, content = via_view(url_kwargs, fn)
        print("%-62s %r   rendered=%r" % (label, r, content))
    except Exception as e:
        print("%-62s EXC %s: %s" % (label, type(e).__name__, str(e).splitlines()[0] if str(e) else ""))


S = {"slug": "abc"}
show("issue: Group.objects.get(name=slug).pk", S, lambda k: Group.objects.get(name=k["slug"]).pk)
show("issue: get_object_or_404(User, username=slug).pk", S, lambda k: get_object_or_404(User, username=k["slug"]).pk)
show("filter(name__in=[slug]).count()", S, lambda k: Group.objects.filter(name__in=[k["slug"]]).count())
show("filter(name__iexact=slug).count()", S, lambda k: Group.objects.filter(name__iexact=k["slug"]).count())
show("filter(name__startswith=slug).count()", S, lambda k: Group.objects.filter(name__startswith=k["slug"]).count())
show("filter(username__regex=slug).count()", S, lambda k: User.objects.filter(username__regex=k["slug"]).count())
show("raw('... username = %s', [slug])", S, lambda k: [x.pk for x in User.objects.raw("SELECT * FROM auth_user WHERE username = %s", [k["slug"]])])
show("cursor.execute('... name = %s', [slug])", S, lambda k: (lambda c: (c.execute("SELECT id FROM auth_group WHERE name = %s", [k["slug"]]), c.fetchall())[1])(connection.cursor()))
show("filter(user__username=slug).count()", S, lambda k: Group.objects.filter(user__username=k["slug"]).count())
show("slug + '-suffix'", S, lambda k: k["slug"] + "-suffix")
show("'%s-x' % slug", S, lambda k: "%s-x" % k["slug"])
show("f'{slug}-x'", S, lambda k: f"{k['slug']}-x")
show("slug.upper()", S, lambda k: k["slug"].upper())
show("slug == 'abc'", S, lambda k: k["slug"] == "abc")
show("json.dumps(slug)", S, lambda k: json.dumps(k["slug"]))
I = {"pk": u.pk, "ct": ct.pk, "gid": g.pk}
show("filter(pk=int kwarg).count()", I, lambda k: User.objects.filter(pk=k["pk"]).count())
show("FK: Permission.filter(content_type=int kwarg).count()", I, lambda k: Permission.objects.filter(content_type=k["ct"]).count())
show("FK: Permission.filter(content_type_id=int kwarg).count()", I, lambda k: Permission.objects.filter(content_type_id=k["ct"]).count())
show("M2M: Group.filter(user=int kwarg).count()", I, lambda k: Group.objects.filter(user=k["pk"]).count())
show("M2M: User.filter(groups=int kwarg).count()", I, lambda k: User.objects.filter(groups=k["gid"]).count())
show("M2M: user.groups.filter(pk=int kwarg).count()", I, lambda k: u.groups.filter(pk=k["gid"]).count())
show("M2M add: user.groups.add(int kwarg)", I, lambda k: (u.groups.add(k["gid"]), u.groups.count())[1])
show("int kwarg + 1", I, lambda k: k["pk"] + 1)
show("int kwarg .bit_length()", I, lambda k: k["pk"].bit_length())
show("range(int kwarg)", I, lambda k: list(range(k["pk"])))
show("json.dumps(int kwarg)", I, lambda k: json.dumps(k["pk"]))
show("Group.objects.create(name=slug+'2').name", S, lambda k: Group.objects.create(name=k["slug"] + "2").name)
show("Group(name=slug).save() then refetch", S, lambda k: (lambda gg: (gg.save(), Group.objects.get(pk=gg.pk).name)[1])(Group(name=k["slug"] + "3")))
show("filter(name=slug).update(name=slug)", S, lambda k: Group.objects.filter(name=k["slug"]).update(name=k["slug"]))
