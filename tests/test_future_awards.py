import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from future_awards import rule,extract
assert rule('globes','Best Motion Picture – Drama')==(20,35)
assert rule('globes','Best Motion Picture – Animated')==(15,25)
assert rule('globes','Best Television Series – Drama') is None
assert rule('globes','Best Male Actor in a Limited Series, Anthology Series, or Motion Picture Made for Television') is None
assert rule('critics','Best Actor in a Drama Series') is None
assert rule('critics','Best Actor in a Limited Series or Movie Made for Television') is None
assert rule('critics','Best Comedy Special') is None
assert rule('spirit','Best Lead Performance in a New Scripted Series') is None
assert rule('spirit','Best New Non-Scripted or Documentary Series') is None
assert rule('spirit','Best International Film')==(5,10)
assert rule('oscars','Best Picture')==(50,100)
assert rule('bafta','Best Cinematography')==(10,20)
assert rule('critics','Best Actor')==(15,25)
assert rule('critics','Best Young Actor / Actress')==(5,10)
cat=['Best Motion Picture – Drama','Best Motion Picture – Musical or Comedy','Best Motion Picture – Animated','Best Director','Best Screenplay','Best Original Score']
cells=''.join('<td><div>'+h+'</div><ul>'+''.join('<li>'+('<b><i>Film '+str(i)+'</i></b>' if i==0 else '<i>Film '+str(i)+'</i>')+'</li>' for i in range(3))+'</ul></td>' for h in cat)
page=('<table class="wikitable"><tr>'+cells+'</tr></table>').encode();cfg={'kind':'globes','url':'https://example.org','nominations':'2026-12-07','wins':'2027-01-10'}
r=extract(page,cfg,['Film 0','Film 1','Film 2'],'2026-12-07')
assert len(r)==18 and not any(x['kind']=='win' for x in r)
r=extract(page,cfg,['Film 0','Film 1','Film 2'],'2027-01-11')
assert len([x for x in r if x['kind']=='win'])==6
assert extract(b'<html></html>',cfg,['Film 0'],'2027-01-11')==[]
print('Award category mapping, future winners and incomplete sources passed.')
# Independent Spirit pages put category headings in a separate preceding row.
head='<tr>'+''.join('<th>'+h+'</th>' for h in ['Best Feature','Best Director','Best Lead Performance','Best Supporting Performance','Best Screenplay','Best Cinematography'])+'</tr>'
cells='<tr>'+''.join('<td><ul>'+''.join('<li>'+('<b><i>Film '+str(i)+'</i></b>' if i==0 else '<i>Film '+str(i)+'</i>')+'</li>' for i in range(3))+'</ul></td>' for _ in range(6))+'</tr>'
spirit=('<table class="wikitable">'+head+cells+'</table>').encode();cfg['kind']='spirit'
r=extract(spirit,cfg,['Film 0','Film 1','Film 2'],'2027-01-11')
assert len([x for x in r if x['kind']=='win'])==6
assert any(x['category']=='Best Cinematography' and x['kind']=='win' and x['points']==10 for x in r)
linked_cells=''.join('<td><div>'+h+'</div><ul>'+''.join('<li>'+('<i><a href="/w"><b>Film '+str(i)+'</b></a></i>' if i==0 else '<i>Film '+str(i)+'</i>')+'</li>' for i in range(3))+'</ul></td>' for h in cat)
linked=('<table class="wikitable"><tr>'+linked_cells+'</tr></table>').encode();cfg['kind']='globes'
r=extract(linked,cfg,['Film 0','Film 1','Film 2'],'2027-01-11')
assert len([x for x in r if x['kind']=='win'])==6

