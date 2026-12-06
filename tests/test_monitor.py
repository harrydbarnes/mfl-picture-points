import sys,datetime as dt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from monitor import check
now=dt.datetime(2026,12,10,12,tzinfo=dt.timezone.utc)
base={'generatedAt':now.isoformat(),'sourceHealth':[{'id':'leaderboard','status':'ok'}],'coverage':[{'name':'Upcoming','date':'2026-12-11','status':'not yet supported'}]}
assert not check(base,now)
base['coverage'].append({'name':'LA','date':'2026-12-06','status':'awaiting source or complete results'})
assert any('LA:' in x for x in check(base,now))
base['generatedAt']='2026-12-09T12:00:00+00:00'
assert any('6 hours' in x for x in check(base,now))
print('Independent monitoring detects stale data and overdue coverage.')
