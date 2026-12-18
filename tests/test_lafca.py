import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from lafca import extract, extract_secondary, update

categories=['BEST PICTURE','BEST DIRECTOR','BEST LEAD PERFORMANCE','BEST SUPPORTING PERFORMANCE','BEST SCREENPLAY','BEST ANIMATION','BEST CINEMATOGRAPHY']
page='<h1>Los Angeles Film Critics Association Awards 2026</h1>'
for c in categories:
    page += '<h2>'+c+'</h2><p>Winner<br>"Film A"<br>Runner-up: "Film B"</p>'
page += '<h2>BEST LEAD PERFORMANCE</h2><p>Another winner<br>"Film C"<br>Runners-up:<br>"Film D"</p>'
r=extract(page.encode(),['Film A','Film B','Film C','Film D'])
assert len(r)==8
assert all(x['film'] not in ['Film B','Film D'] for x in r)
assert next(x['points'] for x in r if x['category']=='Best Picture')==20
assert any(x['film']=='Film C' and x['points']==10 for x in r)
secondary='<h1>2026 Los Angeles Film Critics Association Awards</h1><ul>'
for c in categories:
    secondary += '<li><b>'+c+':</b><ul><li><i>Film A</i></li><li>Runner-up: <i>Film B</i></li></ul></li>'
secondary += '</ul>'
result=extract_secondary(secondary.encode(),['Film A','Film B'])
assert len(result)==7 and all(x['film']=='Film A' for x in result)
partial='<h1>2026 Los Angeles Film Critics Association Awards</h1><ul><li>BEST LEAD PERFORMANCE:<ul><li><i>Film A</i></li></ul></li><li>BEST CINEMATOGRAPHY:<ul><li><i>Film B</i></li><li>Runner-up: <i>Film C</i></li></ul></li></ul>'
early=extract_secondary(partial.encode(),['Film A','Film B','Film C']);assert len(early)==2 and all(x['film']!='Film C' for x in early)
try:
    extract(page.replace('2026','2025').encode(),['Film A'])
    raise AssertionError('accepted wrong year')
except ValueError: pass
try:
    extract(b'<h1>Los Angeles Film Critics 2026</h1><h2>BEST PICTURE</h2><p>"Film A"</p>',['Film A'])
    raise AssertionError('accepted partial announcement')
except ValueError: pass
saved={'old':{'id':'old'}}; errors=[]
update(saved,['Film A'],'2026-12-05',errors)
assert saved=={'old':{'id':'old'}} and not errors
print('LAFCA winners, runners-up, scoring and incomplete sources passed.')

nested='<h1>2026 Los Angeles Film Critics Association Awards</h1><ul><li>BEST LEAD PERFORMANCE:<ul><li><i>Film A</i><ul><li>Runner-up: <i>Film C</i></li></ul></li></ul></li><li>BEST SCREENPLAY:<ul><li>Film B<ul><li>Runner-up: <i>Film D</i></li></ul></li></ul></li></ul>'
nested_results=extract_secondary(nested.encode(),['Film A','Film B','Film C','Film D'])
assert {x['film'] for x in nested_results}=={'Film A','Film B'}

from unittest.mock import patch
class _Resp:
    def __init__(self, body, url): self._body=body; self._url=url
    def read(self): return self._body
    def geturl(self): return self._url
    def __enter__(self): return self
    def __exit__(self, *a): pass
def _mock_urlopen(req, timeout=35):
    u = req.full_url if hasattr(req, 'full_url') else req
    if 'lafca.net' in u: raise OSError('TLS verify failed')
    return _Resp(secondary.encode(), u)
saved={}; errors=[]
with patch('urllib.request.urlopen', _mock_urlopen):
    update(saved, ['Film A', 'Film B'], '2026-12-18', errors)
assert saved['lafca-win']['title']=='Los Angeles Film Critics winners' and not errors
def _mock_partial(req, timeout=35):
    u = req.full_url if hasattr(req, 'full_url') else req
    if 'lafca.net' in u: raise OSError('TLS verify failed')
    return _Resp(partial.encode(), u)
saved={}; errors=[]
with patch('urllib.request.urlopen', _mock_partial):
    update(saved, ['Film A', 'Film B', 'Film C'], '2026-12-18', errors)
assert saved['lafca-win']['title']=='Los Angeles Film Critics results so far' and not errors

