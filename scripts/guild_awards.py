#!/usr/bin/env python3
"""Parse film-only guild categories; keep event points provisional.

The source is Wikipedia's structured film table; winner marks are only trusted
on or after each ceremony. Source and category validation reject partial shapes.
"""
import copy,re,urllib.request
from urllib.parse import urlparse
from lxml import html
from future_awards import norm
SOURCES=[
 {'id':'dga','title':'Directors Guild','url':'https://en.wikipedia.org/wiki/79th_Directors_Guild_of_America_Awards','nom':'2027-01-07','win':'2027-01-30','edition':'79th'},
 {'id':'pga','title':'Producers Guild','url':'https://en.wikipedia.org/wiki/38th_Producers_Guild_of_America_Awards','nom':'2027-01-08','win':'2027-02-27','edition':'38th'},
 {'id':'actor','title':'Actor Awards','url':'https://en.wikipedia.org/wiki/33rd_Actor_Awards','nom':'2027-01-06','win':'2027-02-28','edition':'33rd'},
]
def rule(kind,heading):
 h=' '.join(heading.casefold().split())
 if kind=='dga' and h in {'feature film','documentary film','first-time feature film','first-time theatrical feature film'}:return 15,30
 if kind=='pga' and ('outstanding producer of' in h or 'zanuck award' in h) and ('theatrical motion picture' in h or 'documentary motion picture' in h):return 15,30
 if kind=='actor':
  if 'series' in h or 'television' in h:return None
  if 'cast in a motion picture' in h:return 25,50
  if 'stunt ensemble in a motion picture' in h:return 5,10
  if ('male actor' in h or 'female actor' in h) and ('leading role' in h or 'supporting role' in h):return 20,35
 return None

def extract(page,conf,films,today):
 doc=html.fromstring(page,parser=html.HTMLParser(encoding='utf-8'))
 if conf['edition'].lower() not in doc.text_content().lower():raise ValueError('Wrong awards edition')
 names={}
 for f in films:names.setdefault(norm(f),[]).append(f)
 cats={};out=[]
 for cell in doc.xpath('//table[contains(concat(" ",normalize-space(@class)," ")," wikitable ")]//td[ul or p]'):
  div=cell.xpath('./div[1]');h=' '.join(div[0].text_content().split()) if div else ''
  if not h:
   headers=cell.xpath('../preceding-sibling::tr[1]/th');h=' '.join(headers[0].text_content().split()) if len(headers)==1 else ''
  pts=rule(conf['id'],h)
  if not pts:continue
  cats[h]=0
  for entry in cell.xpath('./p|./ul//li'):
   item=copy.deepcopy(entry)
   for child in item.xpath('./ul|./ol'):child.getparent().remove(child)
   matches={n for it in item.xpath('.//i|.//em') for n in names.get(norm(' '.join(it.text_content().split())),[])}
   if len(matches)!=1:continue
   f=matches.pop();cats[h]+=1
   is_winner=bool(item.xpath('./b|./strong|./i/b|./i/strong|./em/b|./em/strong|./a/b|./a/strong|./i/a/b|./i/a/strong|./p/b|./p/strong|./p/i/b|./p/i/a/b'))
   if conf['id']!='pga' or 'documentary' not in h.lower():
    out.append({'film':f,'category':h,'date':conf['nom'],'points':pts[0],'kind':'nomination','url':conf['url']})
   if today>=conf['win'] and is_winner:out.append({'film':f,'category':h,'date':conf['win'],'points':pts[1],'kind':'win','url':conf['url']})
 # Require multiple recognisable categories; a stub is not a result.
 if sum(bool(n) for n in cats.values())<2 or sum(cats.values())<5:raise ValueError('Film categories are incomplete or unrecognisable')
 if today>=conf['win'] and sum(e['kind']=='win' for e in out)<2:out=[e for e in out if e['kind']=='nomination']
 return out

def update(saved,films,today,errors):
 for conf in SOURCES:
  if today<conf['nom']:continue
  try:
   req=urllib.request.Request(conf['url'],headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
   with urllib.request.urlopen(req,timeout=35) as r:
    if urlparse(r.geturl()).hostname!='en.wikipedia.org':raise ValueError('Unexpected source redirect')
    events=extract(r.read(),conf,films,today)
   for kind,day in [('nomination',conf['nom']),('win',conf['win'])]:
    result=[e for e in events if e['kind']==kind];ident=conf['id']+'-'+kind
    if result:saved[ident]={'id':ident,'title':conf['title']+(' nominations' if kind=='nomination' else ' winners'),'date':day,'source':conf['url'],'results':result}
   if today>=conf['win'] and not any(e['kind']=='win' for e in events):errors.append(conf['id']+': winners unavailable or incomplete')
  except Exception as exc:errors.append(conf['id']+': '+str(exc))
