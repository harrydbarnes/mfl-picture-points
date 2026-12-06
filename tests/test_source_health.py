import json,sys,tempfile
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
 assert s['ratings']['status']=='attention' and 'No scoring-day' in s['ratings']['problems'][0]
print('Source failures, partial awards and last successful check passed.')
