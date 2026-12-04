def make_local():
    class LocalOuter:
        class Inner:
            @classmethod
            def cm(cls):
                return "local"

    return LocalOuter.Inner.cm


def make_local_flat():
    class Flat:
        @classmethod
        def cm(cls):
            return "flat-local"

    return Flat.cm


class Flat:
    @classmethod
    def cm(cls):
        return "module-level Flat"


class Outer:
    class Inner:
        @classmethod
        def cm(cls):
            return "nested"
