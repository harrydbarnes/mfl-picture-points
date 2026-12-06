#!/usr/bin/env python3
"""Validate attributed, scoring-day rating observations, without scraping sources.

Input is an explicitly supplied JSON export from an authorised source, or manually
verified observations. Do not turn missing, unreleased or unverifiable values into 0.
"""
import datetime as dt, json, math
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo
ROOT=Path(__file__).resolve().parents[1]
DATES={'critical':'2027-01-04','audience':'2027-03-01'}
def points(kind, value):
 if isinstance(value,bool) or not isinstance(value,(int,float)) or not math.isfinite(value): raise ValueError('Rating must be numeric')
 if kind=='critical':
  if value<0 or value>100 or int(value)!=value: raise ValueError('Metascore must be an integer from 0 to 100')
  return next(p for upper,p in [(19,-10),(39,-5),(49,0),(59,10),(69,20),(79,40),(89,70),(100,100)] if value<=upper)
 if kind=='audience':
  if not 0<=value<=5: raise ValueError('Letterboxd rating must be between 0 and 5')
  return next(p for upper,p in [(1,-10),(2,-5),(2.5,0),(3,10),(3.5,40),(4,70),(5.01,100)] if value<upper)
 raise ValueError('Unknown rating type')
def build(inputs,film_names,now=None):
 now=now or dt.datetime.now(dt.timezone.utc)
 events=[];seen=set();known=set(film_names)
 for kind in ('critical','audience'):
  rows=[]
  for item in inputs.get(kind,[]):
   name=item['film'];key=(kind,name)
   if name not in known or key in seen: raise ValueError('Unknown or duplicated film: '+name)
   seen.add(key)
   stamp=dt.datetime.fromisoformat(item['observedAt'].replace('Z','+00:00'))
   if stamp.tzinfo is None or stamp > now or stamp.astimezone(ZoneInfo('America/New_York')).date().isoformat()!=DATES[kind]: raise ValueError('Observation must be timestamped on scoring day in Eastern time')
   if item.get('released') is not True or item.get('hasMetascore') is not True: raise ValueError('Release and Metascore eligibility must be verified')
   url=item.get('url','');parsed=urlparse(url)
   if parsed.scheme!='https' or not parsed.netloc: raise ValueError('An HTTPS evidence URL is required')
   source=item.get('source','').strip()
   if not source: raise ValueError('An evidence source is required')
   score=points(kind,item['rating'])
   rows.append({'film':name,'category':('Metacritic Metascore' if kind=='critical' else 'Letterboxd rating')+': '+str(item['rating']),'date':DATES[kind],'points':score,'kind':'rating','url':url,'source':source,'observedAt':item['observedAt'],'providerUpdatedAt':item.get('providerUpdatedAt')})
  if rows:events.append({'id':kind+'-rating','type':kind,'title':'Metacritic scores' if kind=='critical' else 'Letterboxd ratings','date':DATES[kind],'source':'https://www.vulture.com/movies-league/','results':rows})
 return events
if __name__=='__main__':
 inputs=ROOT/'data/rating_inputs.json'; out=ROOT/'data/rating_snapshots.json'
 if not inputs.exists():
  if not out.exists():out.write_text('{"events": []}\n')
 else:
  observations=json.loads(inputs.read_text());films=json.loads((ROOT/'data/scores.json').read_text())['scores']
  events=build(observations,films)
  out.write_text(json.dumps({'events':events},ensure_ascii=False,indent=2)+'\n')
 print('Validated rating events; missing observations remain unavailable.')
