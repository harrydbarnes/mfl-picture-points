import datetime as dt,json,sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import send_notifications as n
UTC=dt.timezone.utc
created='2026-12-01T12:00:00Z'
wednesday=dt.datetime(2026,12,9,9,15,tzinfo=UTC)
assert n.weekly_due({'created_at':created},wednesday)
assert not n.weekly_due({'created_at':created,'last_digest':'2026-12-09'},wednesday)
assert not n.weekly_due({'created_at':'2026-12-09T09:05:00Z'},wednesday)
assert not n.weekly_due({'created_at':created,'last_digest':'2026-12-02'},wednesday.replace(hour=8))
assert n.weekly_due({'created_at':created},wednesday.replace(day=10))
assert not n.weekly_due({'created_at':created,'last_digest':'2026-12-09'},wednesday.replace(day=10))
# Summer daylight saving: 08:15 UTC is 09:15 in London.
assert n.weekly_due({'created_at':'2027-06-01T10:00:00Z'},dt.datetime(2027,6,9,8,15,tzinfo=UTC))
events=[{'seq':1,'film':'Film A','title':'Awards','kind':'awards','points':10,'date':'2026-12-09'},{'seq':2,'film':'Film B','title':'Box office','kind':'boxoffice','points':3,'date':'2026-12-07'}]
assert n.selected_events(events,['Film B'])==events[1:]
assert n.message(events,'weekly')['title'].startswith('Your weekly')
class Fake:
 def __init__(self,users):self.users=users;self.acks=[]
 def call(self,path,body=None):
  if path=='/admin/sync':return {'cursor':2}
  if path.startswith('/admin/subscriptions'):return {'subscriptions':self.users}
  if path.startswith('/admin/events'):return {'events':events}
  if path=='/admin/ack':self.acks.append(body);return {'ok':True}
  raise AssertionError(path)
def user(id,cadence,films):return {'id':id,'cadence':cadence,'films_json':json.dumps(films),'subscription_json':'{}','cursor':0,'created_at':created,'last_digest':None}
with tempfile.TemporaryDirectory() as tmp:
 n.ROOT=Path(tmp);(n.ROOT/'data').mkdir();(n.ROOT/'data'/'ledger.json').write_text('{"events": []}')
 api=Fake([user('1','instant',['Film A']),user('2','weekly',['Film B']),user('3','instant',['Film C'])]);sent=[]
 n.run(api,lambda sub,msg:sent.append(msg),wednesday)
 assert len(sent)==2 and len(api.acks)==3 and api.acks[1]['digest']=='2026-12-09'
 assert sent[0]['title']=='Awards' and 'Film B' in sent[1]['body'] and 'Film A' not in sent[1]['body']
 api=Fake([user('1','instant',['Film A'])])
 try:n.run(api,lambda sub,msg:(_ for _ in ()).throw(RuntimeError('send failed')),wednesday)
 except RuntimeError:pass
 else:raise AssertionError('delivery failures must fail the job')
 assert not api.acks
 api=Fake([user('1','instant',['Film A'])]);n.run(api,lambda sub,msg:(_ for _ in ()).throw(n.Gone()),wednesday);assert api.acks[0]['delete']
print('Notification relevance, weekly scheduling, retries and expired subscriptions passed.')
