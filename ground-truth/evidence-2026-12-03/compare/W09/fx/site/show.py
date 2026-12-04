from django.utils.autoreload import get_child_arguments
import sys
print([a if not str(a).startswith("/") else "<path>"+str(a).split("fx")[-1] for a in get_child_arguments()])
