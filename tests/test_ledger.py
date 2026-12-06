import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from build_ledger import build
scores={'leaderboardUpdated':'December 4, 2026'}
base={'source':'https://example.com','films':{'Film':{'awardEvents':[{'label':'Gotham Awards · nominations','categories':'Feature','points':15}]}}}
box={'films':{'Film':{'events':[{'label':'Gross','date':'2026-11-29','points':5,'url':'https://example.com/week'}]}}}
critics=[{'film':'Film','category':'Best Picture','date':'2026-12-04','points':15,'url':'https://example.com/critics'}]
future={'events':[{'id':'lafca-win','title':'LA winners','date':'2026-12-06','source':'https://example.com/winners','results':[{'film':'Film','category':'Film','date':'2026-12-06','points':20}]}]}
r=build(scores,base,box,critics,future,{}, {'sources':[{'id':'awards','status':'attention'}]},'2026-12-06')
assert len(r['events'])==4 and len({e['id'] for e in r['events']})==4
assert next(e for e in r['events'] if e['group']=='LA winners')['confidence']=='sourced result; scoring unconfirmed'
assert next(e for e in r['coverage'] if e['name']=='Los Angeles Film Critics')['status']=='available'
assert next(e for e in r['coverage'] if e['name']=='Actor Awards nominations')['status']=='not yet supported'
assert next(e for e in r['coverage'] if e['name']=='Metacritic scoring')['status']=='scheduled; no data provider connected'
print('Ledger provenance, event identifiers and honest coverage statuses passed.')
