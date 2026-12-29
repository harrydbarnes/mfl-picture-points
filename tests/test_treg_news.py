import datetime as dt
import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import treg_news as n

rows = {'results': [
    {'title': 'Film awards news', 'url': 'https://example.com/article'},
    {'title': 'duplicate', 'url': 'https://example.com/article'},
    {'title': 'bad', 'url': 'javascript:alert(1)'},
    {'title': 'credentials', 'url': 'https://user:pass@example.com/'},
]}
assert n.safe_articles(rows) == [{'title': 'Film awards news', 'url': 'https://example.com/article'}]
with tempfile.TemporaryDirectory() as directory:
    n.TARGET = Path(directory) / 'news.json'
    n.TARGET.write_text(json.dumps({'checkedAt': '2026-12-29T00:00:00+00:00', 'articles': [{'title': 'old', 'url': 'https://example.com/'}]}))
    now = dt.datetime(2026, 12, 29, 8, tzinfo=dt.timezone.utc)
    assert n.refresh('', now) == 'Not configured'
    assert n.refresh('fake', now) == 'Recent snapshot retained'
    old = n.TARGET.read_text()
    with patch('urllib.request.build_opener', side_effect=OSError('sensitive error')):
        assert 'retained' in n.refresh('fake', now + dt.timedelta(days=2))
    saved = json.loads(n.TARGET.read_text())
    assert saved['articles'] == json.loads(old)['articles'] and saved['status'] == 'unavailable'
    assert n.refresh('fake', now + dt.timedelta(days=2, hours=1)) == 'Recent snapshot retained'
    class Response:
        status = 200
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def read(self, maximum): return json.dumps(rows).encode()
    class Opener:
        def open(self, request, timeout):
            assert request.full_url == n.ENDPOINT and request.full_url.endswith(':free')
            assert request.get_header('X-treg-route-waterfall') == '0'
            assert json.loads(request.data)['q'] == n.QUERY
            return Response()
    with patch('urllib.request.build_opener', return_value=Opener()):
        assert n.refresh('fake', now + dt.timedelta(days=2, hours=7)) == 'Optional news refreshed'
    assert json.loads(n.TARGET.read_text())['articles'][0]['title'] == 'Film awards news'
print('News link validation, free limits and error retention passed.')
