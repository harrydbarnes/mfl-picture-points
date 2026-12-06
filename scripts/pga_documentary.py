#!/usr/bin/env python3
"""Discover Producers Guild documentary nominations from its own website."""
import re, urllib.request
from urllib.parse import urljoin,urlparse
from lxml import html
from future_awards import norm
SEARCH='https://producersguild.org/?s=2027+documentary+nominees'
DATE='2026-12-08'
def discover(page,year='2027'):
 doc=html.fromstring(page,parser=html.HTMLParser(encoding='utf-8'));urls=set()
 for a in doc.xpath('//a[@href]'):
  label=' '.join(a.text_content().lower().split());url=urljoin(SEARCH,a.get('href')).split('?')[0]
  if year in label and 'documentary' in label and ('nominee' in label or 'nomination' in label) and urlparse(url).hostname in ('producersguild.org','www.producersguild.org') and urlparse(url).path!='/':urls.add(url)
 if len(urls)!=1:raise ValueError('PGA documentary announcement not found unambiguously')
 return urls.pop()
def extract(page,films,url,year='2027',date=DATE):
 doc=html.fromstring(page,parser=html.HTMLParser(encoding='utf-8'))
 heads=doc.xpath('//h1');title=' '.join(heads[0].text_content().split()).lower() if heads else ''
 if year not in title or 'documentary' not in title or ('nominee' not in title and 'nomination' not in title):raise ValueError('Not the expected PGA documentary announcement')
 names={}
 for film in films:names.setdefault(norm(film),[]).append(film)
 candidates=[]
 for ul in doc.xpath('//ul[count(li)>=5]'):
  before=' '.join(ul.xpath('preceding::*[self::p or self::h2 or self::h3 or self::h4][1]//text()')).lower()
  if 'documentary' not in before or ('nominat' not in before and 'nominee' not in before):continue
  rows=[]
  for li in ul.xpath('./li'):
   text=' '.join(li.text_content().split());stripped=re.sub(r'\s*\([^()]*\)\s*$','',text).strip()
   matches=set(names.get(norm(text),[])+names.get(norm(stripped),[]))
   if len(matches)==1:rows.append(matches.pop())
  candidates.append(rows)
 if len(candidates)!=1 or len(candidates[0])<1:raise ValueError('PGA documentary list incomplete or without unique film matches')
 return [{'film':film,'category':'Documentary feature nomination','date':date,'points':15,'kind':'nomination','url':url} for film in candidates[0]]
def fetch(url):
 req=urllib.request.Request(url,headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
 with urllib.request.urlopen(req,timeout=35) as r:
  if urlparse(r.geturl()).hostname not in ('producersguild.org','www.producersguild.org'):raise ValueError('Unexpected PGA redirect')
  return r.read()
def update(saved,films,today,errors):
 if today<DATE:return
 try:
  url=discover(fetch(SEARCH));results=extract(fetch(url),films,url)
  saved['pga-documentary-nomination']={'id':'pga-documentary-nomination','title':'Producers Guild documentary nominations','date':DATE,'source':url,'results':results}
 except Exception as exc:errors.append('pga-documentary: '+str(exc))
