import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from pga_documentary import discover,extract,update
search=b'<a href="/2027-pga-awards-documentary-nominees/">2027 PGA Awards Documentary Nominees</a>'
url=discover(search);assert url=='https://producersguild.org/2027-pga-awards-documentary-nominees/'
page='''<h1>2027 PGA Awards Documentary Nominees and Innovation Finalists</h1><p>The films nominated for Documentary Motion Pictures are listed below.</p><ul><li>Film A (Distributor)</li><li>Film B (Netflix)</li><li>Film C</li><li>Film D</li><li>Film E</li></ul><p>The finalists for the PGA Innovation Award are listed below.</p><ul><li>Film F</li><li>Film G</li><li>Film H</li><li>Film I</li><li>Film J</li></ul>'''
r=extract(page.encode(),['Film A','Film B','Film F'],url)
assert len(r)==2 and all(x['points']==15 for x in r) and not any(x['film']=='Film F' for x in r)
try:extract(page.replace('2027','2026').encode(),['Film A'],url);raise AssertionError('Wrong year accepted')
except ValueError:pass
saved={};errors=[];update(saved,['Film A'],'2026-12-07',errors);assert not errors and not saved
print('PGA documentary discovery, source scope, scoring and dates passed.')
