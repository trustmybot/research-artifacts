import enum


class A:
    class B:
        class C:
            @classmethod
            def cm(cls):
                return "deep"


class Profile:
    class Kind(enum.Enum):
        X = "x"

        @classmethod
        def default(cls):
            return cls.X.value


def make_generic():
    class Gen:
        @classmethod
        def cm(cls):
            return "gen"

    return Gen.cm


class Gen:
    @classmethod
    def cm(cls):
        return "module-level Gen"
