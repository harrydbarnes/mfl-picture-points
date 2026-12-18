import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from oscar_shortlists import discover, extract, update

index = b'''<a href="/news/99th-oscars-shortlists-announced">99TH OSCARS SHORTLISTS ANNOUNCED</a>
<a href="https://elsewhere.test/news">99TH OSCARS SHORTLISTS ANNOUNCED</a>
<a href="/news/98th">98TH OSCARS SHORTLISTS ANNOUNCED</a>'''
url = discover(index)
assert url == 'https://press.oscars.org/news/99th-oscars-shortlists-announced'
heads = ['CASTING', 'CINEMATOGRAPHY', 'DOCUMENTARY FEATURE FILM',
         'INTERNATIONAL FEATURE FILM', 'MUSIC (ORIGINAL SONG)', 'SOUND']
parts = ['<h1>99TH OSCARS SHORTLISTS ANNOUNCED</h1>']
for heading in heads:
    parts.append('<p><strong>' + heading + '</strong></p>')
    parts.append('<p>The films, listed in alphabetical order by title, are:</p>')
    entries = ['“Song One” from “Film A”', '“Song Two” from “Film A”', '“Song Three” from “Film B”', '“Song Four” from “Other”', '“Song Five” from “Other”'] if heading == 'MUSIC (ORIGINAL SONG)' else ['“Film A”', '“Film B”', '“Other 1”', '“Other 2”', '“Other 3”']
    parts.append('<p>' + '<br>'.join(entries) + '</p>')
page = ''.join(parts).encode()
results = extract(page, url, ['Film A', 'Film B'])
assert len(results) == 13
assert sum(r['points'] for r in results if r['film'] == 'Film A') == 35
assert any(r['category'].endswith('Song One') for r in results)
assert all(r['url'] == url and r['kind'] == 'shortlist' for r in results)
try:
    extract(page.replace(b'99TH', b'98TH'), url, ['Film A'])
    raise AssertionError('accepted wrong year')
except ValueError:
    pass
try:
    extract(page.replace(b'<br>', b' ', 5), url, ['Film A'])
    raise AssertionError('accepted a partial list')
except ValueError:
    pass
saved = {'old': {'id': 'old'}}; errors = []
update(saved, ['Film A'], '2026-12-14', errors)
assert saved == {'old': {'id': 'old'}} and errors == []
print('Official shortlist discovery, matches, song attribution and failure handling passed.')

import oscar_shortlists as _os
from unittest.mock import patch
def _mock_fetch(url, expected_hosts=('press.oscars.org',)):
    if 'press.oscars.org' in url:
        raise RuntimeError('HTTP Error 403: Forbidden')
    return page
saved = {}; errors = []
with patch.object(_os, 'fetch', _mock_fetch):
    update(saved, ['Film A', 'Film B'], '2026-12-18', errors)
assert 'oscar-shortlists' in saved and not errors
assert len(saved['oscar-shortlists']['results']) == 13
assert saved['oscar-shortlists']['source'] == _os.FALLBACK_URLS[0]
alias_page = page.replace(b'\xe2\x80\x9cOther 1\xe2\x80\x9d', b'\xe2\x80\x9cEbenezer\xe2\x80\x9d', 1).replace(b'\xe2\x80\x9cOther 2\xe2\x80\x9d', b'\xe2\x80\x9cStar Wars: The Mandalorian and Grogu\xe2\x80\x9d', 1)
alias_results = extract(alias_page, url, ['Film A', 'Film B', 'Ebenezer: A Christmas Carol', 'The Mandalorian and Grogu'])
assert any(r['film'] == 'Ebenezer: A Christmas Carol' for r in alias_results)
assert any(r['film'] == 'The Mandalorian and Grogu' for r in alias_results)


