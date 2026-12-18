import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from writers_guild import extract,update
page='<h2>2027 Writers Guild Awards Nominees &amp; Winners</h2><h5>ORIGINAL SCREENPLAY</h5>'
for x in ['A','B','C']:page+='<p>Film '+x+', Written by Someone; Distributor'+(' - WINNER' if x=='A' else '')+'</p>'
page+='<h5>ADAPTED SCREENPLAY</h5>'
for x in ['D','E','F']:page+='<p>Film '+x+', Screenplay by Someone'+(' - WINNER' if x=='D' else '')+'</p>'
page+='<h4>TELEVISION, STREAMING, AND NEWS NOMINEES &amp; WINNERS</h4><p>Film G, Written by Someone - WINNER</p>'
films=['Film '+x for x in 'ABCDEFG']
r=extract(page.encode(),films,'2027-01-08');assert len(r)==6 and not any(x['kind']=='win' for x in r)
r=extract(page.encode(),films,'2027-02-13');assert len(r)==8 and len([x for x in r if x['kind']=='win'])==2 and all(x['film']!='Film G' for x in r)
try:extract(page.replace('2027','2026').encode(),films,'2027-02-13');raise AssertionError('Wrong season accepted')
except ValueError:pass
saved={};errors=[];update(saved,films,'2027-01-07',errors);assert not saved and not errors
print('Writers Guild film categories, wins, dates and television exclusion passed.')
r_ws=extract(page.encode(),['Film A ' if f=='Film A' else f for f in films],'2027-01-08')
assert len(r_ws)==6 and any(x['film']=='Film A ' for x in r_ws)

