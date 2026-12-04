import timeit
from django.conf import settings
settings.configure()
from django.utils.html import escape, urlize

for s in ["<a href='x'>&\"", ]:
    print('escape', repr(escape(s)))
cases = [
    'http://example.com/?a=1&amp;lt;2',
    'http://example.com/?q=&eacute;t&eacute;',
    'www.example.com/?x=&copy;',
    'http://example.com/?q=1&lt',
    'see http://example.com/&#x27;),',
    'http://example.com/?q=&nbsp;.',
]
for c in cases:
    print(repr(c), '->', repr(urlize(c, autoescape=False)))
text = ' '.join('http://example.com/?a=%d&amp;b=&lt;%d&gt;.' % (i, i) for i in range(2000))
t = min(timeit.repeat(lambda: urlize(text), number=3, repeat=3))
print('urlize 2000 urls x3: %.3fs' % t)
