#!/usr/bin/env python3
"""Derive movie totals from Vulture's public leaderboard; keep observed changes."""
import csv, json, gzip, re, urllib.request, datetime, pathlib
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import lsqr
ROOT=pathlib.Path(__file__).resolve().parents[1]
HUB='https://www.vulture.com/movies-league/'
def parse_movies(text):
 if not text:return []
 return [x for x in next(csv.reader([text],skipinitialspace=True)) if x]
def get(url):
 req=urllib.request.Request(url,headers={'User-Agent':'MFLTracker/1.0 (+https://github.com/harrydbarnes/mfl-picture-points)','Accept-Encoding':'gzip','Cache-Control':'no-cache','Pragma':'no-cache'})
 with urllib.request.urlopen(req,timeout=60) as r:
  data=r.read()
  return gzip.decompress(data) if data[:2]==b'\x1f\x8b' else data
def parse_updated_date(label):
 if not label:return None
 try:return datetime.datetime.strptime(label.strip(),'%B %d, %Y').date()
 except ValueError:return None
if __name__=='__main__':
 # Revalidate both resources together, keeping the canonical URL for attribution.
 stamp='?pp='+str(int(datetime.datetime.now(datetime.timezone.utc).timestamp()))
 page=get(HUB+stamp).decode('utf8')
 m=re.search(r'players-url="(https://www\.vulture\.com/static/leaderboard/[^" ]+\.json)"',page)
 if not m: raise SystemExit('Leaderboard URL not found; preserving last known data')
 match=re.search(r'Updated ([A-Za-z]+ \d{1,2}, 20\d\d)',page)
 updated_label=match.group(1) if match else None
 out=ROOT/'data'/'scores.json';old=json.loads(out.read_text()) if out.exists() else {}
 old_date=parse_updated_date(old.get('leaderboardUpdated'))
 new_date=parse_updated_date(updated_label)
 if old_date and new_date and new_date<old_date:
  print(f'Skipping stale leaderboard snapshot ({updated_label} < {old["leaderboardUpdated"]}); preserving last known data.')
  raise SystemExit('Vulture returned an older leaderboard')
 all_rows=json.loads(get(m.group(1)+stamp))
 rows=[r for r in all_rows if isinstance(r.get('score'),(int,float)) and len(parse_movies(r.get('movies','')))==8 and len(set(parse_movies(r['movies'])))==8]
 if len(rows)<1000: raise SystemExit('Too few usable teams; preserving last known data')
 films=sorted({f for r in rows for f in parse_movies(r['movies'])})
 ids={f:i for i,f in enumerate(films)}; rr=[];cc=[]
 for i,r in enumerate(rows):
  for f in parse_movies(r['movies']):rr.append(i);cc.append(ids[f])
 a=csr_matrix((np.ones(len(rr)),(rr,cc)),shape=(len(rows),len(films)));y=np.array([r['score'] for r in rows]);sol=lsqr(a,y,atol=1e-11,btol=1e-11,iter_lim=5000)[0]
 rounded=np.rint(sol); error=np.max(np.abs(a@rounded-y))
 # Full column rank guarantees the per-film totals are individually identifiable.
 gram=(a.T@a).toarray()
 if np.linalg.matrix_rank(gram)!=len(films) or error>0.001 or np.max(np.abs(sol-rounded))>0.001:
  raise SystemExit(f'Score reconstruction ambiguous or inconsistent: max error {error}; preserving last known data')
 scores={f:int(rounded[i]) for i,f in enumerate(films)}
 now=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
 changes=old.get('changes',[])
 if old.get('scores'):
  for film,score in scores.items():
   before=old['scores'].get(film)
   if before is not None and score!=before:changes.insert(0,{'film':film,'delta':score-before,'date':now,'before':before,'after':score})
 result={'season':'2026-27','checkedAt':now,'leaderboardUpdated':updated_label,'leaderboardUrl':m.group(1),'teamCount':len(rows),'scores':scores,'changes':changes[:2000]}
 out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
 # Keep the public team list on the same origin and in the same snapshot as the scores.
 public=[{k:r.get(k) for k in ('displayName','leagueName','score','movies','ranking')} for r in all_rows if isinstance(r.get('score'),(int,float)) and r.get('movies')]
 (ROOT/'data'/'teams.json.gz').write_bytes(gzip.compress(json.dumps(public,ensure_ascii=False,separators=(',',':')).encode('utf8'),mtime=0))
 print(f'Derived {len(scores)} film scores from {len(rows)} teams. Max residual {error}.')
