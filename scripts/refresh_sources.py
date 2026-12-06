#!/usr/bin/env python3
"""Refresh independently, retain snapshots on errors, publish source health."""
import datetime as dt, json, os, subprocess, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PATH=ROOT/'data/source_health.json'
SOURCES=[('leaderboard','Vulture leaderboard','update.py'),('critics-choice','Critics Choice nominations','critics.py'),('awards','Future awards','future_awards.py'),('boxoffice','Domestic box office','boxoffice.py'),('ratings-provider','MDBList rating capture','mdblist_snapshot.py'),('ratings','Rating import','ratings.py')]
def run():
 old=json.loads(PATH.read_text()) if PATH.exists() else {}; prior={x['id']:x for x in old.get('sources',[])}
 now=dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds');result=[]
 for ident,label,script in SOURCES:
  problems=[]
  try:
   proc=subprocess.run([sys.executable,str(ROOT/'scripts'/script)],cwd=ROOT,text=True,capture_output=True,timeout=600 if ident=='ratings-provider' else 180)
   if proc.stdout:print(proc.stdout,end='')
   if proc.stderr:print(proc.stderr,end='',file=sys.stderr)
   if proc.returncode:problems.append((proc.stderr or proc.stdout or 'Refresh failed').strip().splitlines()[-1][:350])
   if ident=='awards' and not proc.returncode:problems=json.loads((ROOT/'data/future_awards.json').read_text()).get('errors',[])
   if ident=='ratings-provider' and not os.environ.get('MDBLIST_API_KEY'):problems.append('MDBList API key is not configured.')
   if ident=='ratings' and not proc.returncode:
    captured=json.loads((ROOT/'data/rating_snapshots.json').read_text())
    if not captured.get('events'):problems.append('No scoring-day observations have been captured yet.')
  except (subprocess.TimeoutExpired,OSError,ValueError) as exc:
   problems.append(str(exc)[:350])
  previous=prior.get(ident,{})
  result.append({'id':ident,'label':label,'status':'attention' if problems else 'ok',
   'lastAttempt':now,'lastSuccess':previous.get('lastSuccess') if problems else now,
   'problems':problems})
 PATH.write_text(json.dumps({'checkedAt':now,'sources':result},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':run()
