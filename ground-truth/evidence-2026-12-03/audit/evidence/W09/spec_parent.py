"""Shows that a real ModuleSpec named '__main__' cannot have parent 'top_level_pkg' (ModuleSpec.parent is derived from the name)."""
from importlib.machinery import ModuleSpec

for name, is_pkg in [('__main__', False), ('__main__', True), ('top_level_pkg.__main__', False), ('singlemodule', False)]:
    spec = ModuleSpec(name, None, is_package=is_pkg)
    print(name, 'package' if is_pkg else 'module', '-> parent', repr(spec.parent))
try:
    ModuleSpec('__main__', None).parent = 'top_level_pkg'
except AttributeError as e:
    print('setting parent:', type(e).__name__, e)
