#!/usr/bin/env python3
"""Poll structured awards tables. Publish only recognised, complete results.

Third-party results are estimates until Vulture includes them. On source or shape
failure keep the prior snapshot. Upcoming tables are never interpreted as results.
"""
import copy, datetime as dt, json, re, sys, urllib.request
from pathlib import Path
from lxml import html
ROOT=Path(__file__).resolve().parents[1]
SOURCES=[
 {'id':'critics-choice','title':'Critics Choice Awards','url':'https://en.wikipedia.org/wiki/32nd_Critics%27_Choice_Awards','nominations':'2027-01-03','wins':'2027-01-03','kind':'critics','include_nominations':False},
 {'id':'independent-spirit','title':'Independent Spirit Awards','url':'https://en.wikipedia.org/wiki/42nd_Independent_Spirit_Awards','nominations':'2027-03-06','wins':'2027-03-06','kind':'spirit','include_nominations':False},
 {'id':'golden-globes','title':'Golden Globes','url':'https://en.wikipedia.org/wiki/84th_Golden_Globe_Awards','nominations':'2026-12-07','wins':'2027-01-10','kind':'globes'},
 {'id':'bafta','title':'BAFTA Film Awards','url':'https://en.wikipedia.org/wiki/80th_British_Academy_Film_Awards','nominations':'2027-01-19','wins':'2027-02-21','kind':'bafta'},
 {'id':'oscars','title':'Academy Awards','url':'https://en.wikipedia.org/wiki/99th_Academy_Awards','nominations':'2027-01-21','wins':'2027-03-14','kind':'oscars'},
]
def norm(s):return re.sub(r'[^a-z0-9]','',s.casefold())
def rule(kind,name):
 s=' '.join(name.lower().replace('–','-').split())
 if kind in ('globes','critics','spirit') and any(x in s for x in ['series','television','made for tv','comedy special','stand-up','podcast']):return None
 if kind=='globes':
  if 'motion picture' in s and ('musical or comedy' in s or 'drama' in s) and not any(x in s for x in ['actor','actress']):return (20,35)
  if (('actor' in s or 'actress' in s) and 'motion picture' in s) or s in ['best director','best screenplay','best original score','best original song','cinematic and box office achievement'] or ('motion picture' in s and ('animated' in s or 'non-english' in s)):return (15,25)
 if kind in ('critics','spirit'):
  major=['best picture','best feature','director','actor','actress','lead performance','supporting performance','breakthrough performance','original screenplay','adapted screenplay','best screenplay']
  technical=['young actor','ensemble','cinematography','editing','costume','production design','score','song','sound','makeup','make-up','visual effects','animated','comedy','foreign','stunt','first feature','first screenplay','documentary','international feature','international film','cassavetes','altman']
  if any(x in s for x in technical):return (5,10)
  if any(x in s for x in major):return (15,25)
 if kind in ('oscars','bafta'):
  if s in ('best picture','best film'):return (50,100) if kind=='oscars' else (20,35)
  major=['director','actor','actress','screenplay'];mid=['animated','documentary','international feature','film not in the english language'];technical=['cinematography','costume','production design','makeup','make-up','sound','visual effects','film editing','original song','original score','casting']
  if any(x in s for x in major):return (25,75) if kind=='oscars' else (20,35)
  if any(x in s for x in mid):return (25,75) if kind=='oscars' else (10,20)
  if any(x in s for x in technical) or (kind=='bafta' and any(x in s for x in ['british film','british debut','children','editing'])):return (15,50) if kind=='oscars' else (10,20)
 return None

def extract(page,config,film_names,today):
 doc=html.fromstring(page);normalised={}
 for name in film_names:normalised.setdefault(norm(name),[]).append(name)
 possible=[]
 for table in doc.xpath('//table[contains(concat(" ",normalize-space(@class)," ")," wikitable ")]'):
  events=[];categories=set()
  for cell in table.xpath('.//td[ul]'):
   heading=' '.join(cell.xpath('./div[1]//text()')).strip()
   if not heading:
    index=len(cell.xpath('./preceding-sibling::td'));heads=cell.xpath('../preceding-sibling::tr[1]/th')
    if index<len(heads):heading=' '.join(heads[index].text_content().split())
   points=rule(config['kind'],heading)
   if not points:continue
   categories.add(heading)
   for li in cell.xpath('./ul//li'):
    item=copy.deepcopy(li)
    for sub in item.xpath('./ul|./ol'):sub.getparent().remove(sub)
    names=[]
    for italic in item.xpath('.//i|.//em'):
     title=' '.join(italic.text_content().split());match=normalised.get(norm(title),[])
     if len(match)==1 and match[0] not in names:names.append(match[0])
    if len(names)!=1:continue
    film=names[0];events.append({'film':film,'category':heading,'date':config['nominations'],'points':points[0],'kind':'nomination','url':config['url']})
    if today>=config['wins'] and item.xpath('./b|./strong|./i/b|./i/strong|./em/b|./em/strong|./a/b|./a/strong|./i/a/b|./i/a/strong'):
     events.append({'film':film,'category':heading,'date':config['wins'],'points':points[1],'kind':'win','url':config['url']})
  if len(categories)>=6 and sum(e['kind']=='nomination' for e in events)>=15:possible.append((len(categories),events))
 if not possible:return []
 events=max(possible,key=lambda x:x[0])[1]
 # Refuse partial winner parsing; nominations can safely survive independently.
 if today>=config['wins'] and sum(x['kind']=='win' for x in events)<3:events=[e for e in events if e['kind']=='nomination']
 return events

def is_settled(saved, event_id, today_date, checked, now_dt, max_hours=24):
 event=saved.get(event_id)
 if not event or 'so far' in event.get('title','').lower():return False
 try:event_date=dt.date.fromisoformat(event['date'])
 except (KeyError,ValueError):return False
 if today_date<=event_date+dt.timedelta(days=3):return False
 stamp=checked.get(event_id)
 if not stamp:return False
 try:return now_dt-dt.datetime.fromisoformat(stamp.replace('Z','+00:00'))<dt.timedelta(hours=max_hours)
 except ValueError:return False

def main():
 path=ROOT/'data/future_awards.json';old=json.loads(path.read_text()) if path.exists() else {'events':[]};saved={e['id']:e for e in old.get('events',[])};checked=dict(old.get('eventChecked',{}));now_dt=dt.datetime.now(dt.timezone.utc);now_iso=now_dt.isoformat(timespec='seconds');today_date=now_dt.date();today=today_date.isoformat();films=json.loads((ROOT/'data/scores.json').read_text())['scores'];errors=[]
 for source in SOURCES:
  if today<source['nominations']:continue
  due_ids=[]
  if source.get('include_nominations',True):due_ids.append(source['id']+'-nomination')
  if today>=source['wins']:due_ids.append(source['id']+'-win')
  if due_ids and all(is_settled(saved,ident,today_date,checked,now_dt) for ident in due_ids):continue
  try:
   req=urllib.request.Request(source['url'],headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
   with urllib.request.urlopen(req,timeout=35) as resp:page=resp.read()
   results=extract(page,source,films,today)
   for kind in ('nomination','win'):
    if kind=='nomination' and not source.get('include_nominations',True):continue
    selected=[x for x in results if x['kind']==kind];ident=source['id']+'-'+kind
    if selected:
     saved[ident]={'id':ident,'title':source['title']+(' nominations' if kind=='nomination' else ' winners'),'date':source['nominations'] if kind=='nomination' else source['wins'],'source':source['url'],'results':selected}
     checked[ident]=now_iso
   if not results:errors.append(source['id']+': no complete recognised film table')
   elif today>=source['wins'] and not any(x['kind']=='win' for x in results):errors.append(source['id']+': winners not yet verified')
  except Exception as e:errors.append(source['id']+': '+str(e))
 def run_adapter(event_id, due_date, fn):
  before=len(errors)
  if due_date and today>=due_date and is_settled(saved,event_id,today_date,checked,now_dt):return
  fn(saved,films,today,errors)
  if event_id in saved and len(errors)==before and 'so far' not in saved[event_id].get('title','').lower():
   checked[event_id]=now_iso
 from oscar_shortlists import update as update_shortlists, DATE as OSCAR_DATE
 run_adapter('oscar-shortlists', OSCAR_DATE, update_shortlists)
 from lafca import update as update_lafca, DATE as LAFCA_DATE
 run_adapter('lafca-win', LAFCA_DATE, update_lafca)
 from pga_documentary import update as update_pga, DATE as PGA_DOC_DATE
 run_adapter('pga-documentary-nomination', PGA_DOC_DATE, update_pga)
 from writers_guild import update as update_wga
 update_wga(saved,films,today,errors)
 from guild_awards import update as update_guilds
 update_guilds(saved,films,today,errors)
 from critics_and_aarp import update as update_critics
 update_critics(saved,films,today,errors)
 path.write_text(json.dumps({'events':list(saved.values()),'errors':errors,'eventChecked':checked},ensure_ascii=False,indent=2)+'\n')
 print('Award events available:',len(saved),'; incomplete or unavailable:',len(errors))
if __name__=='__main__':main()
