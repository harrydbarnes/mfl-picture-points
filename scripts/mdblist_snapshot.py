#!/usr/bin/env python3
"""Optional scoring-day observations from MDBList, using a private API key.

MDBList is an aggregator and can lag the original sites. The captured values
are estimates, not proof of the values at Vulture's undisclosed scoring time.
No key, title match, rating or release status is guessed.
"""
import concurrent.futures,datetime as dt,json,os,re,sys,unicodedata,urllib.parse,urllib.request,urllib.error
from pathlib import Path
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
API='https://api.mdblist.com/'
DAYS={'critical':'2027-01-04','audience':'2027-03-01'}
def normalized(text):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',text).encode('ascii','ignore').decode().casefold())
def find_match(name,data):
 found=[]
 for row in data.get('search',[]):
  if normalized(row.get('title',''))!=normalized(name) or row.get('type') not in ('movie',None):continue
  if row.get('year') not in (2025,2026,2027):continue
  ident=(row.get('ids') or {}).get('tmdbid') or (row.get('ids') or {}).get('tmdb')
  if isinstance(ident,int) and ident>0:found.append(ident)
 return found[0] if len(found)==1 else None

def observation(name,doc,kind,now):
 if normalized(doc.get('title',''))!=normalized(name):return None
 try:released=dt.date.fromisoformat(doc.get('released',''))
 except (TypeError,ValueError):return None
 if released>now.astimezone(ZoneInfo('America/New_York')).date():return None
 entries={r.get('source'):r for r in doc.get('ratings',[]) if isinstance(r,dict)}
 meta=entries.get('metacritic',{}).get('value')
 if isinstance(meta,bool) or not isinstance(meta,(int,float)) or int(meta)!=meta or not 0<=meta<=100:return None
 rating=meta
 if kind=='audience':
  lb=entries.get('letterboxd',{});score=lb.get('score')
  if lb.get('value') is None or isinstance(score,bool) or not isinstance(score,(int,float)) or not 0<=score<=100:return None
  # MDBList's documented score is normalised to 0–100. Preserve that scale;
  # its separate value field may use a different provider scale.
  rating=score/20
 return {'film':name,'rating':rating,'observedAt':now.isoformat(timespec='seconds'),
  'released':True,'hasMetascore':True,'source':'MDBList (aggregated; may lag)',
  'url':'https://mdblist.com/movies/',
  'providerUpdatedAt':doc.get('updated')}

def request(path,params,key):
 query=urllib.parse.urlencode({**params,'apikey':key})
 req=urllib.request.Request(API+path+'?'+query,headers={'User-Agent':'PicturePoints/1.0','Accept':'application/json'})
 try:
  with urllib.request.urlopen(req,timeout=20) as r:
   if urllib.parse.urlparse(r.geturl()).hostname!='api.mdblist.com':raise ValueError('Unexpected MDBList redirect')
   return json.load(r)
 except urllib.error.HTTPError as exc:raise RuntimeError('MDBList request failed (HTTP '+str(exc.code)+')') from None
 except (urllib.error.URLError,TimeoutError,ValueError):raise RuntimeError('MDBList unavailable or returned invalid data') from None

def collect(kind,films,key,now,get=request,clock=None):
 def one(name):
  try:
   result=get('search/movie',{'query':name.strip(),'limit':30},key);ident=find_match(name,result)
   if not ident:return name,None
   doc=get('tmdb/movie/'+str(ident),{},key)
   if (doc.get('ids') or {}).get('tmdb')!=ident:return name,None
   observed=clock() if clock else now
   return name,observation(name,doc,kind,observed)
  except Exception:
   # Isolate per-film failures so one transient error doesn't abort all captures
   # and burn the daily free API quota on retries.
   return name,None
 rows=[];unmatched=[]
 # Approximately 440 reads for the current draft, below the free daily quota.
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
  for name,row in pool.map(one,films):
   if row:rows.append(row)
   else:unmatched.append(name)
 return rows,unmatched

def check_connection(key,get=request):
 # Check the key ahead of scoring day without logging the account response.
 user=get('user',{},key)
 if not isinstance(user,dict) or not isinstance(user.get('user_id'),int) or isinstance(user.get('user_id'),bool):
  raise RuntimeError('MDBList did not confirm the API key')

def capture_watchlist(films,key,now,get=request):
 """Optional pre-lock watchlist snapshot (at most once per 20h) for cliff-edge alerts only."""
 local_day=now.astimezone(ZoneInfo('America/New_York')).date().isoformat()
 # Focus quota on Metacritic until 4 Jan, then Letterboxd until 1 Mar.
 pending=['critical'] if local_day<DAYS['critical'] else (['audience'] if local_day<DAYS['audience'] else [])
 if not pending:return
 path=ROOT/'data/rating_watchlist.json'
 existing=json.loads(path.read_text()) if path.exists() else {}
 prev_ts=existing.get('observedAt')
 if prev_ts:
  try:
   age=(now-dt.datetime.fromisoformat(prev_ts.replace('Z','+00:00'))).total_seconds()
   if age<20*3600:print('Pre-lock rating watchlist is fresh; skipping.');return
  except ValueError:pass
 out={'observedAt':now.isoformat(timespec='seconds'),'source':'MDBList (pre-lock watchlist only; not official scoring evidence)'}
 for kind in pending:
  rows,_=collect(kind,films,key,now,get=get,clock=lambda:dt.datetime.now(dt.timezone.utc))
  out[kind]={r['film']:r['rating'] for r in rows}
 path.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
 print('Updated pre-lock rating watchlist for',', '.join(pending))

def main(now=None):
 key=os.environ.get('MDBLIST_API_KEY','');now=now or dt.datetime.now(dt.timezone.utc)
 if not key:print('MDBList capture waiting for API key.');return
 check_connection(key)
 print('MDBList API connection verified.')
 local=now.astimezone(ZoneInfo('America/New_York'));day=local.date().isoformat()
 kinds=[kind for kind,date in DAYS.items() if date==day and local.hour>=12]
 films=json.loads((ROOT/'data/scores.json').read_text())['scores']
 if not kinds:
  print('MDBList capture waiting for scoring day.')
  try:capture_watchlist(films,key,now)
  except Exception as exc:print('Pre-lock watchlist skipped:',str(exc))
  return
 path=ROOT/'data/rating_inputs.json';data=json.loads(path.read_text()) if path.exists() else {}
 for kind in kinds:
  if data.get(kind):print(kind,'snapshot already captured; preserving it');continue
  rows,missing=collect(kind,films,key,now,clock=lambda:dt.datetime.now(dt.timezone.utc))
  if not rows:raise RuntimeError('No matching, eligible rating observations returned; preserving previous data')
  data[kind]=rows;data[kind+'Capture']={'observedAt':now.isoformat(timespec='seconds'),'matched':len(rows),'notCaptured':len(missing),'missingFilms':missing,'source':'MDBList','caveat':'Aggregator values may lag the original site and the official scoring time is unknown.'}
  path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
  print('Captured',len(rows),kind,'ratings;',len(missing),'films could not be verified')
if __name__=='__main__':
 try:main()
 except Exception as exc:print('MDBList capture failed:',str(exc),file=sys.stderr);sys.exit(1)
