"""Keep compact scoring history and forecast history, generate disposable Pages assets."""
import json,gzip,hashlib,datetime as dt
from pathlib import Path
D=Path(__file__).resolve().parents[1]/'data'
def read(name):
 return json.loads((D/name).read_text())
def bucket(name):
 return hashlib.sha256(name.strip().encode()).hexdigest()[:2]
def parse_label_date(label):
 if not label:return None
 try:return dt.datetime.strptime(label.strip(),'%B %d, %Y').date()
 except ValueError:return None
def compact_score_history(raw_history, scores_entry):
 """Deduplicate official score snapshots, keeping earliest time per distinct score vector
 and advancing its label date only forward when Vulture updates the header."""
 result=[]
 for item in raw_history:
  sc=item.get('scores')
  if not isinstance(sc,dict) or not sc:continue
  row={'date':item.get('date'),'time':item.get('time'),'scores':sc}
  if result and result[-1]['scores']==sc:
   prev_d=parse_label_date(result[-1].get('date'))
   cur_d=parse_label_date(row.get('date'))
   if cur_d and (not prev_d or cur_d>prev_d):result[-1]['date']=row['date']
   continue
  result.append(row)
 sc=scores_entry.get('scores')
 if isinstance(sc,dict) and sc:
  if not result or result[-1]['scores']!=sc:
   result.append({'date':scores_entry.get('leaderboardUpdated'),'time':scores_entry.get('checkedAt'),'scores':sc})
  else:
   prev_d=parse_label_date(result[-1].get('date'))
   cur_d=parse_label_date(scores_entry.get('leaderboardUpdated'))
   if cur_d and (not prev_d or cur_d>prev_d):result[-1]['date']=scores_entry.get('leaderboardUpdated')
 return result
def compact_forecast_history(raw_forecast_history, raw_score_history, scores_entry, forecast_map):
 result=[]
 source=raw_forecast_history if raw_forecast_history else [
  {'date':item.get('date'),'time':item.get('time'),'forecast':item.get('forecast')}
  for item in raw_score_history if isinstance(item.get('forecast'),dict) and item.get('forecast')
 ]
 for item in source:
  fc=item.get('forecast')
  if not isinstance(fc,dict) or not fc:continue
  if result and result[-1]['forecast']==fc:continue
  result.append({'date':item.get('date'),'time':item.get('time'),'forecast':fc})
 if isinstance(forecast_map,dict) and forecast_map:
  if not result or result[-1]['forecast']!=forecast_map:
   result.append({'date':scores_entry.get('leaderboardUpdated'),'time':scores_entry.get('checkedAt'),'forecast':forecast_map})
 return result
def data_version(scores, ledger, forecast):
 h=hashlib.sha256()
 payload={
  'leaderboardUpdated':scores.get('leaderboardUpdated'),
  'scores':scores.get('scores'),
  'changes':scores.get('changes',[])[:5],
  'events':ledger.get('events',[]),
  'teams':hashlib.sha256((D/'teams.json.gz').read_bytes()).hexdigest() if (D/'teams.json.gz').exists() else None,
  'coverage':ledger.get('coverage',[]),
  'forecast':{k:v.get('projectedFinalPoints') for k,v in (forecast or {}).items()},
 }
 h.update(json.dumps(payload,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode('utf-8'))
 return h.hexdigest()[:16]
def build():
 scores=read('scores.json')
 forecast=read('mystic-ball-predictions.json')['films']
 ledger=read('ledger.json')
 hpath=D/'history.json'
 fpath=D/'forecast_history.json'
 raw_history=read('history.json') if hpath.exists() else []
 raw_forecast=read('forecast_history.json') if fpath.exists() else []
 history=compact_score_history(raw_history,scores)
 forecast_history=compact_forecast_history(raw_forecast,raw_history,scores,{k:v['projectedFinalPoints'] for k,v in forecast.items()})
 new_h=json.dumps(history,separators=(',',':'),ensure_ascii=False)
 if not hpath.exists() or hpath.read_text()!=new_h:hpath.write_text(new_h)
 new_f=json.dumps(forecast_history,separators=(',',':'),ensure_ascii=False)
 if not fpath.exists() or fpath.read_text()!=new_f:fpath.write_text(new_f)
 with gzip.open(D/'teams.json.gz','rt') as file: teams=json.load(file)
 shards={}
 for row in teams:
  name=(row.get('leagueName') or '').strip()
  if name:shards.setdefault(bucket(name),[]).append(row)
 folder=D/'leagues';folder.mkdir(exist_ok=True)
 for key,rows in shards.items():
  (folder/(key+'.json')).write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
 (D/'version.json').write_text(json.dumps({'checked':scores['checkedAt'],'generated':ledger['generatedAt'],'dataVersion':data_version(scores,ledger,forecast)}))
 print(len(shards),'league buckets;',len(history),'score snapshots;',len(forecast_history),'forecast snapshots')
if __name__=='__main__':build()
