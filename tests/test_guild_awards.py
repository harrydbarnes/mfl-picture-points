import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from guild_awards import extract,rule
assert rule('actor','Outstanding Performance by a Cast in a Motion Picture')==(25,50)
assert rule('actor','Outstanding Performance by a Female Actor in a Supporting Role')==(20,35)
assert rule('actor','Outstanding Performance by an Ensemble in a Drama Series') is None
assert rule('dga','Comedy Series') is None
assert rule('pga','Outstanding Producer of Animated Theatrical Motion Pictures')==(15,30)
films=['Film '+x for x in 'ABCDEFGH']
conf={'id':'dga','edition':'79th','nom':'2027-01-07','win':'2027-01-30','url':'https://example.org'}
page='<h1>79th Directors Guild Awards</h1><table class="wikitable">'
for heading in ['Feature Film','Documentary Film']:
 page+='<tr><th>'+heading+'</th></tr><tr><td><p><b>Director – <i>Film A</i></b></p><ul><li><i>Film B</i></li><li><i>Film C</i></li><li><i>Film D</i></li></ul></td></tr>'
page+='</table>'
r=extract(page.encode(),conf,films,'2027-01-07');assert len(r)==8 and all(x['kind']=='nomination' for x in r)
r=extract(page.encode(),conf,films,'2027-01-30');assert len([x for x in r if x['kind']=='win'])==2
conf.update(id='actor',edition='33rd');page='<h1>33rd Actor Awards</h1><table class="wikitable"><tr>'
for heading in ['Outstanding Performance by a Cast in a Motion Picture','Outstanding Performance by a Male Actor in a Leading Role']:
 page+='<td><div>'+heading+'</div><ul><li><i><b>Film A</b></i><ul><li><i>Film B</i></li><li><i>Film C</i></li></ul></li></ul></td>'
page+='</tr></table>'
r=extract(page.encode(),conf,films,'2027-01-30');assert len([x for x in r if x['kind']=='nomination'])==6 and len([x for x in r if x['kind']=='win'])==2
assert any(x['points']==50 for x in r) and any(x['points']==35 for x in r)
print('Guild categories, points, tied nested nominees and winner dates passed.')
