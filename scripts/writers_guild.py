#!/usr/bin/env python3
"""Read the Writers Guild's own film-screenplay nominees and winners."""
import re,urllib.request
from urllib.parse import urlparse
from lxml import html
URL='https://awards.wga.org/awards/nominees-winners'
NOM='2027-01-08';WIN='2027-02-13'
CATEGORIES={'ORIGINAL SCREENPLAY','ADAPTED SCREENPLAY','DOCUMENTARY SCREENPLAY'}
def extract(page,films,today,year='2027',nom_date=NOM,win_date=WIN):
 doc=html.fromstring(page,parser=html.HTMLParser(encoding='utf-8'))
 headings=[' '.join(x.text_content().upper().split()) for x in doc.xpath('//h1|//h2|//h3')]
 if not any(year in h and 'WRITERS GUILD AWARDS' in h and 'NOMINEES' in h for h in headings):raise ValueError('Writers Guild page is not the expected season')
 for node in doc.xpath('//br'):node.tail='\n'+(node.tail or '')
 for node in doc.xpath('//p|//div|//h1|//h2|//h3|//h4|//h5|//h6|//li'):node.tail='\n'+(node.tail or '')
 active=None;seen=set();results=[];found=0;winners=0
 for line in (' '.join(x.split()) for x in doc.text_content().splitlines()):
  upper=line.upper()
  if upper in CATEGORIES:active=upper;seen.add(active);continue
  if upper.startswith('TELEVISION, STREAMING') or upper in ('DRAMA SERIES','COMEDY SERIES'):active=None;continue
  if not active:continue
  matches=[f for f in films if re.match(re.escape(f.strip())+r'\s*[,–—-]',line,re.I)]
  if len(matches)!=1:continue
  film=matches[0];found+=1
  results.append({'film':film,'category':active.title(),'date':nom_date,'points':10,'kind':'nomination','url':URL})
  if today>=win_date and re.search(r'\bWINNER\b',line,re.I):
   winners+=1;results.append({'film':film,'category':active.title(),'date':win_date,'points':20,'kind':'win','url':URL})
 if len(seen)<2 or found<5:raise ValueError('Writers Guild film nominees not complete or recognisable')
 if today>=win_date and winners<2:results=[e for e in results if e['kind']=='nomination']
 return results
def update(saved,films,today,errors):
 if today<NOM:return
 try:
  req=urllib.request.Request(URL,headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
  with urllib.request.urlopen(req,timeout=35) as resp:
   if urlparse(resp.geturl()).hostname!='awards.wga.org':raise ValueError('Unexpected Writers Guild redirect')
   results=extract(resp.read(),films,today)
  for kind,day in [('nomination',NOM),('win',WIN)]:
   rows=[e for e in results if e['kind']==kind]
   if rows:saved['wga-'+kind]={'id':'wga-'+kind,'title':'Writers Guild '+('nominations' if kind=='nomination' else 'winners'),'date':day,'source':URL,'results':rows}
  if today>=WIN and not any(e['kind']=='win' for e in results):errors.append('wga: winners unavailable or incomplete')
 except Exception as exc:errors.append('wga: '+str(exc))
