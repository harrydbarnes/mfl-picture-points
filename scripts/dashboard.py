"""Keep compact scoring history, generate disposable Pages assets."""
import json,gzip,hashlib,datetime as dt
from pathlib import Path
D=Path(__file__).resolve().parents[1]/'data'
def read(name):
 return json.loads((D/name).read_text())
def bucket(name):
 return hashlib.sha256(name.strip().encode()).hexdigest()[:2]
def build():
 scores=read('scores.json')
 forecast=read('mystic-ball-predictions.json')['films']
 path=D/'history.json'
 history=read('history.json') if path.exists() else []
 entry={'date':scores['leaderboardUpdated'],'scores':scores['scores'],'forecast':{k:v['projectedFinalPoints'] for k,v in forecast.items()}}
 if not history or any(history[-1][k]!=v for k,v in entry.items()):
  entry['time']=scores['checkedAt']
  history.append(entry)
  path.write_text(json.dumps(history,separators=(',',':'),ensure_ascii=False))
 with gzip.open(D/'teams.json.gz','rt') as file: teams=json.load(file)
 shards={}
 for row in teams:
  name=(row.get('leagueName') or '').strip()
  if name:shards.setdefault(bucket(name),[]).append(row)
 folder=D/'leagues';folder.mkdir(exist_ok=True)
 for key,rows in shards.items():
  (folder/(key+'.json')).write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
 (D/'version.json').write_text(json.dumps({'checked':scores['checkedAt'],'generated':read('ledger.json')['generatedAt']}))
 print(len(shards),'league buckets;',len(history),'snapshots')
if __name__=='__main__':build()
