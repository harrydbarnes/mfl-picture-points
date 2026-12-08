import datetime as dt,json,sys,tempfile
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import refresh_sources as m
with tempfile.TemporaryDirectory() as d:
 root=Path(d);(root/'data').mkdir();(root/'scripts').mkdir();m.ROOT=root;m.PATH=root/'data/source_health.json'
 m.PATH.write_text(json.dumps({'sources':[{'id':'leaderboard','lastSuccess':'old-success'}]}))
 (root/'data/rating_snapshots.json').write_text(json.dumps({'events':[]}))
 (root/'data/future_awards.json').write_text(json.dumps({'errors':['lafca: unavailable']}))
 def fake(args,**kwargs):
  if args[-1].endswith('update.py'):return SimpleNamespace(stdout='',stderr='network unavailable',returncode=1)
  return SimpleNamespace(stdout='',stderr='',returncode=0)
 with patch.object(m.subprocess,'run',fake):m.run()
 data=json.loads(m.PATH.read_text());s={x['id']:x for x in data['sources']}
 assert s['leaderboard']['status']=='attention' and s['leaderboard']['lastSuccess']=='old-success'
 assert s['awards']['status']=='attention' and s['awards']['problems']==['lafca: unavailable']
 assert s['boxoffice']['status']=='ok' and s['boxoffice']['lastSuccess']
 assert s['ratings']['problems']==m.rating_problems({'events':[]},dt.datetime.now(dt.timezone.utc))
 assert s['ratings']['status']==('attention' if s['ratings']['problems'] else 'ok')
print('Source failures, partial awards and last successful check passed.')

def at(day): return dt.datetime.fromisoformat(day).replace(tzinfo=dt.timezone.utc)
assert m.rating_problems({'events':[]},at('2026-12-08T21:00:00')) == []
assert m.rating_problems({'events':[]},at('2027-01-05T04:59:00')) == []
assert 'Metacritic' in m.rating_problems({'events':[]},at('2027-01-05T05:00:00'))[0]
critical={'type':'critical','results':[{'film':'Example'}]}
assert m.rating_problems({'events':[critical]},at('2027-02-01T12:00:00')) == []
assert 'Letterboxd' in m.rating_problems({'events':[critical]},at('2027-03-02T06:00:00'))[0]
assert not m.rating_problems({'events':[critical,{'type':'audience','results':[{'film':'Example'}]}]},at('2027-03-02T06:00:00'))
