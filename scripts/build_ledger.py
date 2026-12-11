#!/usr/bin/env python3
"""Create a sourced, provisional scoring-event ledger and coverage status."""
import datetime as dt, json, hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];DATA=ROOT/'data'
RULES='https://www.vulture.com/movies-league/'
AWARDS=[
 ('Gotham nominations','2026-10-27','historical'),('AARP nominations','2026-11-23','historical'),('Gotham winners','2026-11-30','historical'),('New York Film Critics','2026-12-01','historical'),('Independent Spirit nominations','2026-12-02','historical'),('National Board of Review','2026-12-02','historical'),('Critics Choice nominations','2026-12-04','critics-choice'),('Los Angeles Film Critics','2026-12-06','lafca-win'),('Golden Globes nominations','2026-12-07','golden-globes-nomination'),('Producers Guild documentary nominations','2026-12-08','pga-documentary-nomination'),('Oscar shortlists','2026-12-15','oscar-shortlists'),('National Society of Film Critics','2027-01-02','nsfc-win'),('Critics Choice winners','2027-01-03','critics-choice-win'),('Actor Awards nominations','2027-01-06','actor-nomination'),('Directors Guild nominations','2027-01-07','dga-nomination'),('Producers Guild nominations','2027-01-08','pga-nomination'),('Writers Guild nominations','2027-01-08','wga-nomination'),('AARP winners','2027-01-09','aarp-win'),('Golden Globes winners','2027-01-10','golden-globes-win'),('BAFTA nominations','2027-01-19','bafta-nomination'),('Oscar nominations','2027-01-21','oscars-nomination'),('Directors Guild winners','2027-01-30','dga-win'),('Writers Guild winners','2027-02-13','wga-win'),('BAFTA winners','2027-02-21','bafta-win'),('Producers Guild winners','2027-02-27','pga-win'),('Actor Awards winners','2027-02-28','actor-win'),('Independent Spirit winners','2027-03-06','independent-spirit-win'),('Oscar winners','2027-03-14','oscars-win')]
def load(name,default):
 p=DATA/name
 return json.loads(p.read_text()) if p.exists() else default
def day(label):
 if label.startswith('Gotham'):return '2026-10-27' if 'nominations' in label else '2026-11-30'
 for name,date in [('AARP','2026-11-23'),('Independent','2026-12-02'),('New York','2026-12-01'),('National','2026-12-02')]:
  if label.startswith(name):return date
 return None
def build(scores,base,box,critics,future,ratings,health,today):
 events=[]
 def add(film,category,date,points,source,kind,certainty,group):
  if not date or not source:return
  ident=hashlib.sha256(json.dumps([film,category,date,points,source,kind],ensure_ascii=False).encode()).hexdigest()[:20]
  events.append({'id':ident,'film':film,'category':category,'date':date,'points':points,'source':source,'kind':kind,'confidence':certainty,'group':group})
 for film,record in base.get('films',{}).items():
  for e in record.get('awardEvents',[]):add(film,e['label']+(': '+e['categories'] if e.get('categories') else ''),day(e['label']),e['points'],base.get('source'),'awards','historical independent tally',e['label'])
 for e in critics:add(e['film'],e['category'],e['date'],e['points'],e['url'],'awards','official announcement; scoring unconfirmed','Critics Choice nominations')
 for group in future.get('events',[])+ratings.get('events',[]):
  for e in group.get('results',[]):add(e['film'],e['category'],e.get('date',group['date']),e['points'],e.get('url',group.get('source')),group.get('type','awards'),'sourced result; scoring unconfirmed',group['title'])
 for change in scores.get('changes',[]):
  add(change['film'],f"Leaderboard total {change['before']} to {change['after']}",change['date'],change['delta'],scores.get('leaderboardUrl'),'leaderboard','official total change; cause unknown','Official leaderboard update')
 for film,record in box.get('films',{}).items():
  for e in record.get('events',[]):add(film,e['label'],e['date'],e['points'],e['url'],'boxoffice','calculated from reported grosses','Domestic box office')
 ids={e['id'] for e in future.get('events',[])}; errors=future.get('errors',[]);coverage=[]
 for label,date,adapter in AWARDS:
  if adapter=='historical': status='historical snapshot; may be incomplete'
  elif adapter=='critics-choice':status='available' if critics else 'source unavailable'
  elif adapter=='missing':status='not yet supported'
  elif adapter in ids:status='partial results available' if any(e['id']==adapter and 'so far' in e.get('title','').lower() for e in future.get('events',[])) else 'available'
  elif today<date:status='scheduled'
  else:status='awaiting source or complete results'
  coverage.append({'name':label,'date':date,'status':status,'rules':RULES})
 ratings_ids={e['id'] for e in ratings.get('events',[])}
 for name,date,ident in [('Metacritic scoring','2027-01-04','critical-rating'),('Letterboxd scoring','2027-03-01','audience-rating')]:
  status='observations available; coverage may be incomplete' if ident in ratings_ids else (('scheduled' if any(x.get('id')=='ratings-provider' and x.get('status')=='ok' for x in health.get('sources',[])) else 'scheduled; no data provider connected') if today<date else 'missing scoring-day observations')
  coverage.append({'name':name,'date':date,'status':status,'rules':RULES})
 return {'generatedAt':dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),'leaderboardDate':scores.get('leaderboardUpdated'),'events':events,'coverage':coverage,'sourceHealth':health.get('sources',[]),'awardsErrors':errors,'note':'Events are sourced calculations or historical estimates. A matching total does not prove Vulture awarded a particular event.'}
if __name__=='__main__':
 scores=load('scores.json',{});base=load('baseline.json',{});box=load('boxoffice.json',{});critics=load('critics.json',[]);future=load('future_awards.json',{});ratings=load('rating_snapshots.json',{});health=load('source_health.json',{})
 ledger=build(scores,base,box,critics,future,ratings,health,dt.datetime.now(dt.timezone.utc).date().isoformat())
 (DATA/'ledger.json').write_text(json.dumps(ledger,ensure_ascii=False,indent=2)+'\n')
 print('Scoring ledger:',len(ledger['events']),'sourced events;',len(ledger['coverage']),'coverage entries')
