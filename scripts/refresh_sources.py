#!/usr/bin/env python3
"""Refresh independently, retain snapshots on errors, publish source health."""
import time, datetime as dt, json, os, subprocess, sys
from pathlib import Path
from zoneinfo import ZoneInfo
from ratings import DATES
ROOT=Path(__file__).resolve().parents[1]
PATH=ROOT/'data/source_health.json'
SOURCES=[('leaderboard','Vulture leaderboard','update.py'),('critics-choice','Critics Choice nominations','critics.py'),('awards','Future awards','future_awards.py'),('boxoffice','Domestic box office','boxoffice.py'),('ratings-provider','MDBList rating capture','mdblist_snapshot.py'),('ratings','Rating import','ratings.py')]
def rating_problems(captured, now):
 """Report missed scoring-day captures only after their Eastern day ends."""
 eastern=now.astimezone(ZoneInfo('America/New_York'))
 present={event.get('type') for event in captured.get('events',[]) if event.get('results')}
 labels={'critical':'Metacritic','audience':'Letterboxd'}
 return [labels[kind]+' scoring-day observations were not captured on '+day+'.'
         for kind,day in DATES.items() if eastern.date()>dt.date.fromisoformat(day) and kind not in present]
def is_fresh(previous, now_dt, max_hours=24):
 stamp=previous.get('lastFetched') or previous.get('lastSuccess')
 if previous.get('status')!='ok' or not stamp:return False
 try:return now_dt-dt.datetime.fromisoformat(stamp.replace('Z','+00:00'))<dt.timedelta(hours=max_hours)
 except ValueError:return False
def run():
 old=json.loads(PATH.read_text()) if PATH.exists() else {}; prior={x['id']:x for x in old.get('sources',[])}
 now_dt=dt.datetime.now(dt.timezone.utc);now=now_dt.isoformat(timespec='seconds');result=[]
 for ident,label,script in SOURCES:
  previous=prior.get(ident,{})
  if ident=='critics-choice' and (ROOT/'data/critics.json').exists() and is_fresh(previous,now_dt,24):
   try:
    existing=json.loads((ROOT/'data/critics.json').read_text())
   except (OSError,ValueError):
    existing=[]
   if existing:
    result.append({'id':ident,'label':label,'status':'ok',
     'lastAttempt':now,'lastSuccess':previous.get('lastSuccess') or now,
     'lastFetched':previous.get('lastFetched') or previous.get('lastSuccess') or now,'problems':[]})
    continue
  problems=[]
  try:
   for attempt in range(3):
    try:
     proc=subprocess.run([sys.executable,str(ROOT/'scripts'/script)],cwd=ROOT,text=True,capture_output=True,timeout=600 if ident=='ratings-provider' else 180)
    except subprocess.TimeoutExpired:
     if attempt==2 or ident=='ratings-provider':raise
    else:
     if not proc.returncode or ident=='ratings-provider':break
    if attempt<2:time.sleep(2**attempt)
   if proc.stdout:print(proc.stdout,end='')
   if proc.stderr:print(proc.stderr,end='',file=sys.stderr)
   if proc.returncode:problems.append((proc.stderr or proc.stdout or 'Refresh failed').strip().splitlines()[-1][:350])
   if ident=='awards' and not proc.returncode:problems=json.loads((ROOT/'data/future_awards.json').read_text()).get('errors',[])
   if ident=='ratings-provider' and not os.environ.get('MDBLIST_API_KEY'):problems.append('MDBList API key is not configured.')
   if ident=='ratings' and not proc.returncode:
    captured=json.loads((ROOT/'data/rating_snapshots.json').read_text())
    problems.extend(rating_problems(captured,dt.datetime.now(dt.timezone.utc)))
  except (subprocess.TimeoutExpired,OSError,ValueError) as exc:
   problems.append(str(exc)[:350])
  result.append({'id':ident,'label':label,'status':'attention' if problems else 'ok',
   'lastAttempt':now,'lastSuccess':previous.get('lastSuccess') if problems else now,
   'lastFetched':now,'problems':problems})
 PATH.write_text(json.dumps({'checkedAt':now,'sources':result},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':run()
