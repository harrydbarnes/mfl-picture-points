import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from lafca import extract, update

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
