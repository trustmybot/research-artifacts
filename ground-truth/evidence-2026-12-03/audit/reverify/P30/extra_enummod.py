import enum

Odd = enum.Enum('Odd', [("it's", 1), ('new\nline', 2), ('sp ace', 3)])


class Perm(enum.IntFlag):
    R = 4
    W = 2
    X = 1
    RW = 6


class Nested:
    class Inner(enum.Enum):
        A = 'a'
