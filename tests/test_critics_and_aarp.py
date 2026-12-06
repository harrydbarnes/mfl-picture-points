import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from critics_and_aarp import nsfc,aarp
films=['Film A','Film B','Film C','Runner']
p='<h1>2026 National Society of Film Critics Awards</h1>'
for title,film in [('Best Picture','Film A'),('Best Director','Film B'),('Best Actor','Film C'),('Best Actress','Other 1'),('Best Supporting Actor','Other 2'),('Best Supporting Actress','Other 3')]:
 p+='<h3>'+title+'</h3><ol><li><i><b>'+film+'</b></i> (57)</li><li><i>Runner</i></li></ol>'
r=nsfc(p.encode(),films);assert len(r)==3 and r[0]['points']==20 and all(x['film']!='Runner' for x in r)
p='<h1>26th AARP Movies for Grownups Awards</h1><table class="wikitable"><tr>'
for title,film in [('Best Picture','Film A'),('Best Director','Film B'),('Best Actor','Film C'),('Best Actress','Other 1'),('Best Supporting Actor','Other 2'),('Best Supporting Actress','Other 3'),('Best Actor (TV)','Runner')]:
 p+='<td><div>'+title+'</div><ul><li><i><b>'+film+'</b></i><ul><li><i>Runner</i></li></ul></li></ul></td>'
p+='</tr></table>'
r=aarp(p.encode(),films);assert len(r)==3 and r[0]['points']==20 and all(x['film']!='Runner' for x in r)
print('National Society and AARP scoring, winners and runner-up exclusion passed.')
