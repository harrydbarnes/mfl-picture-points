#!/usr/bin/env python3
"""Safely extract eligible National Society and AARP film award winners."""
import copy,urllib.request
from urllib.parse import urlparse
from lxml import html
from future_awards import norm
NSFC='https://en.wikipedia.org/wiki/2026_National_Society_of_Film_Critics_Awards'
AARP='https://en.wikipedia.org/wiki/26th_AARP_Movies_for_Grownups_Awards'
NSFC_CATS={'best picture':20,'best director':10,'best actor':10,'best actress':10,'best supporting actor':10,'best supporting actress':10,'best screenplay':10,'best cinematography':10}
AARP_CATS={'best picture','best film','best movie for grownups','best movie for grown-ups','best director','best actor','best actress','best supporting actor','best supporting actress','best screenplay','best screenwriter','best ensemble','best documentary','best foreign-language film','best international film','best intergenerational film','best period film','best time capsule'}
def index(films):
 result={}
 for f in films:result.setdefault(norm(f),[]).append(f)
 return result
def match(node,names):
 matches={f for it in node.xpath('.//i|.//em') for f in names.get(norm(' '.join(it.text_content().split())),[])}
 return matches.pop() if len(matches)==1 else None
def nsfc(page,films,date='2027-01-02'):
 doc=html.fromstring(page,parser=html.HTMLParser(encoding='utf-8'))
 if '2026 national society of film critics awards' not in doc.text_content().lower():raise ValueError('Wrong National Society edition')
 names=index(films);events=[];announced=set()
 for head in doc.xpath('//h3|//h4'):
  title=' '.join(head.text_content().split()).replace('[edit]','').strip();key=title.casefold()
  if key not in NSFC_CATS:continue
  lists=head.xpath('following::ol[1]')
  if not lists:continue
  prev=lists[0].xpath('preceding::h3[1]|preceding::h4[1]')
  if not prev or head not in prev:continue
  for li in lists[0].xpath('./li[b or strong or i/b or i/strong or em/b or em/strong or a/b or a/strong or i/a/b or i/a/strong]'):
   announced.add(key)
   film=match(li,names)
   if film:events.append({'film':film,'category':title,'date':date,'points':NSFC_CATS[key],'kind':'win','url':NSFC})
 if len(announced)<6 or len(events)<3:raise ValueError('National Society results incomplete or unmatched')
 return events

def aarp(page,films,date='2027-01-09'):
 doc=html.fromstring(page,parser=html.HTMLParser(encoding='utf-8'))
 if '26th aarp movies for grownups awards' not in doc.text_content().lower():raise ValueError('Wrong AARP edition')
 names=index(films);events=[];categories=set();announced=set()
 for cell in doc.xpath('//table[contains(concat(" ",normalize-space(@class)," ")," wikitable ")]//td[ul]'):
  div=cell.xpath('./div[1]');title=' '.join(div[0].text_content().split()) if div else ''
  if not title:
   index_td=len(cell.xpath('./preceding-sibling::td'));heads=cell.xpath('../preceding-sibling::tr[1]/th');title=' '.join(heads[index_td].text_content().split()) if index_td<len(heads) else ''
  key=title.casefold()
  if key not in AARP_CATS:continue
  for li in cell.xpath('./ul//li'):
   item=copy.deepcopy(li)
   for child in item.xpath('./ul|./ol'):child.getparent().remove(child)
   if not item.xpath('./b|./strong|./i/b|./i/strong|./em/b|./em/strong|./a/b|./a/strong|./i/a/b|./i/a/strong'):continue
   announced.add(key);film=match(item,names)
   if film:categories.add(key);events.append({'film':film,'category':title,'date':date,'points':20 if key in {'best picture','best film','best movie for grownups','best movie for grown-ups'} else 10,'kind':'win','url':AARP})
 if len(announced)<6 or len(categories)<3:raise ValueError('AARP winners incomplete or unmatched')
 return events

def update(saved,films,today,errors):
 for ident,title,url,day,parser in [('nsfc-win','National Society of Film Critics winners',NSFC,'2027-01-02',nsfc),('aarp-win','AARP Movies for Grownups winners',AARP,'2027-01-09',aarp)]:
  if today<day:continue
  try:
   request=urllib.request.Request(url,headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
   with urllib.request.urlopen(request,timeout=35) as response:
    if urlparse(response.geturl()).hostname!='en.wikipedia.org':raise ValueError('Unexpected source redirect')
    rows=parser(response.read(),films)
   saved[ident]={'id':ident,'title':title,'date':day,'source':url,'results':rows}
  except Exception as exc:errors.append(ident+': '+str(exc))
