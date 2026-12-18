import datetime as dt,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from mdblist_snapshot import find_match,observation,collect,check_connection
now=dt.datetime(2027,3,1,18,tzinfo=dt.timezone.utc)
search={'search':[{'title':'Example','year':2026,'type':'movie','ids':{'tmdbid':42}}]}
assert find_match('Example',search)==42
assert find_match('Example',{'search':search['search']*2}) is None
doc={'title':'Example','released':'2026-12-01','ids':{'tmdb':42},'updated':'2027-03-01T15:00:00Z','ratings':[{'source':'metacritic','value':75,'score':75},{'source':'letterboxd','value':7.6,'score':76}]}
r=observation('Example',doc,'audience',now);assert r['rating']==3.8 and r['hasMetascore'] and r['providerUpdatedAt']
assert observation('Another',doc,'audience',now) is None
assert observation('Example',{**doc,'released':'2027-03-03'},'audience',now) is None
assert observation('Example',{**doc,'ratings':[{'source':'letterboxd','value':7.6,'score':76}]},'audience',now) is None
calls=[]
def fake(path,params,key):
 calls.append(path);return search if path=='search/movie' else doc
rows,missing=collect('audience',['Example'],'test-key',now,fake);assert len(rows)==1 and not missing and len(calls)==2
check_connection('test-key',lambda path,params,key:{'user_id':1})
try:check_connection('test-key',lambda path,params,key:{'error':'invalid key'})
except RuntimeError:pass
else:raise AssertionError('Invalid keys must not be marked as connected')
print('MDBList matching, scale conversion, eligibility and capture passed.')
accent_search={'search':[{'title':'Andre Is an Idiot','year':2026,'type':'movie','ids':{'tmdbid':99}}]}
assert find_match('André Is an Idiot',accent_search)==99
accent_doc={'title':'Andre Is an Idiot','released':'2026-10-15','ids':{'tmdb':99},'ratings':[{'source':'metacritic','value':68,'score':68}]}
assert observation('André Is an Idiot',accent_doc,'critical',now)['rating']==68
seen_queries=[]
def flaky(path,params,key):
 if path=='search/movie':
  seen_queries.append(params['query'])
  if params['query']=='Flaky':raise RuntimeError('transient timeout')
  return search
 return doc
rows,missing=collect('audience',['Flaky','Example '],'test-key',now,flaky)
assert missing==['Flaky'] and set(seen_queries)=={'Flaky','Example'} and len(rows)==1 and rows[0]['film']=='Example '

