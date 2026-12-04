import django
from django.conf import settings

settings.configure(
    INSTALLED_APPS=["cmpapp"],
    DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}},
    DEFAULT_AUTO_FIELD="django.db.models.AutoField",
)
django.setup()

from django.apps import apps
from django.core.exceptions import ObjectDoesNotExist
from django.db import connection
from django.db.models import Prefetch, Value
from django.test.utils import CaptureQueriesContext

from cmpapp.models import Post, Profile, User

with connection.schema_editor() as se:
    for m in apps.get_app_config("cmpapp").get_models():
        se.create_model(m)

u = User.objects.create(email="e@x", kind="ADMIN")
Profile.objects.create(user=u, full_name="T")
Post.objects.create(user=u, title="p")
u2 = User.objects.create(email="f@x", kind="REG")
Post.objects.create(user=u2, title="q")


def case(label, build, access):
    with CaptureQueriesContext(connection) as c1:
        obj = build()
    with CaptureQueriesContext(connection) as c2:
        try:
            val = access(obj)
        except (ObjectDoesNotExist, AttributeError) as e:
            val = "EXC %s" % type(e).__name__
    print("%-44s fetch=%d access=%d value=%r" % (label, len(c1.captured_queries), len(c2.captured_queries), val))


case("1 issue O2O: profile.user.kind",
     lambda: User.objects.only("email").prefetch_related(
         Prefetch("profile", queryset=Profile.objects.prefetch_related(
             Prefetch("user", queryset=User.objects.only("kind"))))).first(),
     lambda o: o.profile.user.kind)
case("2 issue FK: posts[0].user.kind",
     lambda: User.objects.only("email").prefetch_related(
         Prefetch("posts", queryset=Post.objects.prefetch_related(
             Prefetch("user", queryset=User.objects.only("kind"))))).first(),
     lambda o: o.posts.all()[0].user.kind)
case("3 FK inner select_related: posts[0].user.kind",
     lambda: User.objects.only("email").prefetch_related(
         Prefetch("posts", queryset=Post.objects.select_related("user"))).first(),
     lambda o: o.posts.all()[0].user.kind)
case("4 O2O inner select_related: profile.user.kind",
     lambda: User.objects.only("email").prefetch_related(
         Prefetch("profile", queryset=Profile.objects.select_related("user"))).first(),
     lambda o: o.profile.user.kind)
case("5 FK nested user filtered out: user is outer",
     lambda: User.objects.prefetch_related(
         Prefetch("posts", queryset=Post.objects.prefetch_related(
             Prefetch("user", queryset=User.objects.filter(pk=-1))))).first(),
     lambda o: (o.posts.all()[0].user is o, o.posts.all()[0].user))
case("6 O2O nested user filtered out",
     lambda: User.objects.prefetch_related(
         Prefetch("profile", queryset=Profile.objects.prefetch_related(
             Prefetch("user", queryset=User.objects.filter(pk=-1))))).first(),
     lambda o: (o.profile.user is o, o.profile.user))
case("7 FK nested annotated user: has x",
     lambda: User.objects.prefetch_related(
         Prefetch("posts", queryset=Post.objects.prefetch_related(
             Prefetch("user", queryset=User.objects.annotate(x=Value(1)))))).first(),
     lambda o: (o.posts.all()[0].user is o, hasattr(o.posts.all()[0].user, "x")))
case("8 forward FK to_attr: post.user has x",
     lambda: list(Post.objects.order_by("pk").prefetch_related(
         Prefetch("user", queryset=User.objects.annotate(x=Value(1)), to_attr="u_attr"))),
     lambda ps: [hasattr(p.user, "x") for p in ps])
case("9 forward FK to_attr only(): post.user.kind",
     lambda: list(Post.objects.order_by("pk").prefetch_related(
         Prefetch("user", queryset=User.objects.only("id"), to_attr="u_attr"))),
     lambda ps: [p.user.kind for p in ps])
case("10 plain prefetch posts then user is outer",
     lambda: User.objects.prefetch_related("posts").first(),
     lambda o: o.posts.all()[0].user is o)
case("11 forward FK prefetch: post.user.kind",
     lambda: list(Post.objects.order_by("pk").prefetch_related("user")),
     lambda ps: [p.user.kind for p in ps])
