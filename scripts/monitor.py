#!/usr/bin/env python3
"""Daily independent health check. GitHub Actions can alert on failed runs."""
import datetime as dt,json,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def check(ledger,now):
 problems=[]
 try:
  generated=dt.datetime.fromisoformat(ledger['generatedAt'].replace('Z','+00:00'))
  if now-generated>dt.timedelta(hours=6):problems.append('Ledger has not refreshed for over 6 hours.')
 except (KeyError,ValueError,TypeError):problems.append('Ledger refresh timestamp is unavailable.')
 for source in ledger.get('sourceHealth',[]):
  if source.get('status')=='ok':continue
  ident=source.get('id')
  label=source.get('label') or ident or 'Unknown source'
  detail='; '.join(source.get('problems') or []) or source.get('status') or 'unavailable'
  if ident=='leaderboard':
   problems.append('Vulture leaderboard refresh failed.')
  elif ident=='awards':
   last_ok=source.get('lastSuccess')
   stale=True
   if last_ok:
    try:stale=now-dt.datetime.fromisoformat(last_ok.replace('Z','+00:00'))>dt.timedelta(hours=24)
    except (ValueError,TypeError):stale=True
   if stale:problems.append(label+': '+detail)
  else:
   problems.append(label+': '+detail)
 today=now.date()
 for item in ledger.get('coverage',[]):
  try:due=dt.date.fromisoformat(item['date'])
  except (KeyError,ValueError):continue
  status=item.get('status','')
  if today>due+dt.timedelta(days=2) and (status in ('not yet supported','source unavailable','awaiting source or complete results','partial results available') or status.startswith('missing')):
   problems.append(item['name']+': '+status)
 return problems
if __name__=='__main__':
 try:data=json.loads((ROOT/'data/ledger.json').read_text());problems=check(data,dt.datetime.now(dt.timezone.utc))
 except (OSError,ValueError) as exc:problems=['Could not read scoring ledger: '+str(exc)]
 if problems:
  for item in problems:print('::error::'+item)
  sys.exit(1)
 print('Scoring ledger and due sources are healthy.')
