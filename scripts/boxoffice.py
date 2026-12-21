#!/usr/bin/env python3
"""Reconstruct domestic box-office scores from completed Box Office Mojo weekends.

Only exact unambiguous title matches are used. Opening date must be on or after
season start, and dates, milestones and number-one weekends are retained.
"""
import concurrent.futures, datetime as dt, json, math, re, sys, time, unicodedata, urllib.error, urllib.request
from pathlib import Path
from lxml import html
ROOT=Path(__file__).resolve().parents[1]
START=dt.date(2026,10,2)
BASE='https://www.boxofficemojo.com'
LIMITS=[(25,10),(50,15),(75,15),(100,20),(125,15),(150,15),(175,15),(200,25)]
ALIASES={
 'ebenezer':'Ebenezer: A Christmas Carol',
 'zeroadthebirthofchrist':'Zero A.D.',
}
def get(url):
 request=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; PicturePoints/1.0; +https://github.com/harrydbarnes/mfl-picture-points)'})
 with urllib.request.urlopen(request,timeout=45) as r:return r.read()
def norm(s):return re.sub(r'[^a-z0-9]+','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
def money(s):return int(re.sub(r'[^0-9]','',s) or 0)
def box_score(gross, number_one_weeks):
 return gross//1_000_000+sum(p for million,p in LIMITS if gross>million*1_000_000)+20*number_one_weeks
def weekend_code(sunday):
 # Box Office Mojo numbers weekends by the Friday's year/ordinal week (no ISO week 53:
 # Fri Jan 1–Sun Jan 3, 2027 is 2027W01, matching 2021W01, whereas ISO gives 2026W53 -> HTTP 400).
 friday=sunday-dt.timedelta(days=2)
 return f'{friday.year}W{(friday.timetuple().tm_yday-1)//7+1:02d}'
def week_urls(now):
 sunday=now-dt.timedelta(days=(now.weekday()+1)%7)
 if sunday==now:sunday-=dt.timedelta(days=7)
 first=START+dt.timedelta(days=2)
 result=[]
 while sunday>=first:
  result.append((sunday,f'{BASE}/weekend/{weekend_code(sunday)}/'));sunday-=dt.timedelta(days=7)
 return list(reversed(result))
def chart(item):
 sunday,url=item;doc=html.fromstring(get(url));tables=doc.xpath('//table[.//th[contains(normalize-space(.),"Total Gross")]]')
 if len(tables)!=1:raise ValueError('Weekend chart changed or unavailable: '+url)
 result=[]
 for tr in tables[0].xpath('.//tr[td]'):
  cells=tr.xpath('./td')
  if len(cells)<9:continue
  link=cells[2].xpath('.//a[@href]')
  if not link:continue
  try: rank=int(cells[0].text_content().strip());gross=money(cells[8].text_content())
  except ValueError:continue
  name=' '.join(link[0].text_content().split());href=link[0].get('href').split('?')[0]
  if gross and href.startswith('/release/'):result.append({'title':name,'rank':rank,'gross':gross,'url':BASE+href,'week':sunday.isoformat(),'chart':url})
 if len(result)<5:raise ValueError('Insufficient rows: '+url)
 return result
def parse_release_date(content):
 doc=html.fromstring(content);els=doc.xpath('//div[span[starts-with(normalize-space(.),"Release Date")]]')
 if len(els)!=1:return None
 text=' '.join(els[0].text_content().split());m=re.search(r'([A-Z][a-z]{2} \d{1,2}, \d{4})',text)
 if not m:return None
 return dt.datetime.strptime(m.group(1),'%b %d, %Y').date().isoformat()
def release_date(url):
 return parse_release_date(get(url))
def main():
 scores=json.loads((ROOT/'data/scores.json').read_text())['scores'];names={}
 for name in scores:names.setdefault(norm(name),[]).append(name)
 today=dt.datetime.now(dt.timezone.utc).date()
 weeks=week_urls(today)
 if not weeks:raise ValueError('No completed weekends in scoring period')
 weekend_cache_path=ROOT/'data/weekend_cache.json'
 weekend_cache=json.loads(weekend_cache_path.read_text()) if weekend_cache_path.exists() else {}
 cutoff=today-dt.timedelta(days=21)
 def load_week(item):
  sunday,url=item
  code=weekend_code(sunday)
  if sunday<cutoff and code in weekend_cache and len(weekend_cache[code])>=5:
   return weekend_cache[code]
  rows=chart(item)
  if sunday<cutoff:weekend_cache[code]=rows
  return rows
 try:
  latest_chart=chart(weeks[-1])
 except (ValueError,urllib.error.HTTPError) as exc:
  if isinstance(exc,urllib.error.HTTPError) and exc.code not in (400,404):raise
  if len(weeks)<2:raise
  print('Latest weekend chart not yet available; using prior weekend:',weeks[-1][0].isoformat(),str(exc),file=sys.stderr)
  weeks=weeks[:-1];latest_chart=None
 prior_weeks=weeks[:-1] if latest_chart is not None else weeks
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:charts=list(ex.map(load_week,prior_weeks))
 if latest_chart is not None:charts.append(latest_chart)
 observed={}
 for rows in charts:
  for row in rows:
   key=norm(row['title'])
   match=names.get(key,[])
   if not match and key in ALIASES and ALIASES[key] in scores:
    match=[ALIASES[key]]
   if len(match)!=1:continue
   observed.setdefault(match[0],[]).append(row)
 cache_path=ROOT/'data/release_cache.json';cache=json.loads(cache_path.read_text()) if cache_path.exists() else {}
 urls=sorted({rows[0]['url'] for rows in observed.values() if rows[0]['url'] not in cache})
 # Fetch a bounded batch each run, and cache validated dates. Never guess eligibility.
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
  futures={ex.submit(release_date,url):url for url in urls[:35]}
  for f,url in futures.items():
   try:
    day=f.result()
    if day:cache[url]=day
   except Exception as e:print('Release date unavailable',url,str(e),file=sys.stderr)
 films={}
 for name,rows in observed.items():
  url=rows[0]['url'];opened=cache.get(url)
  if not opened:continue
  if dt.date.fromisoformat(opened)<START:continue
  ranks=[r for r in rows if r['rank']==1];last=rows[-1];gross=last['gross'];bonuses=[(million,points) for million,points in LIMITS if gross>million*1_000_000]
  score=box_score(gross,len(ranks))
  events=[];previous=0;seen=set()
  for r in rows:
   current=r['gross']//1_000_000;delta=current-previous
   if delta>0:events.append({'date':r['week'],'label':f'Domestic gross reached ${r["gross"]/1_000_000:.1f}m','points':delta,'kind':'gross','url':r['chart']})
   for million,points in LIMITS:
    if million not in seen and r['gross']>million*1_000_000:events.append({'date':r['week'],'label':f'Passed ${million}m domestic','points':points,'kind':'milestone','url':r['chart']});seen.add(million)
   if r['rank']==1:events.append({'date':r['week'],'label':'No. 1 domestic weekend','points':20,'kind':'number-one','url':r['chart']})
   previous=current
  films[name]={'score':score,'gross':gross,'releaseDate':opened,'asOf':last['week'],'weeksAtNumberOne':len(ranks),'url':url,'events':events}
 out={'checkedAt':dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'),'latestWeekend':weeks[-1][0].isoformat(),'source':'Box Office Mojo domestic weekend charts','films':films,'awaitingReleaseDate':len(urls[:35])-sum(1 for u in urls[:35] if u in cache)}
 (ROOT/'data/boxoffice.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');cache_path.write_text(json.dumps(cache,sort_keys=True,indent=2)+'\n')
 new_wc=json.dumps(weekend_cache,sort_keys=True,separators=(',',':'))
 if not weekend_cache_path.exists() or weekend_cache_path.read_text()!=new_wc:weekend_cache_path.write_text(new_wc+'\n')
 print('Box office calculated for',len(films),'films through',out['latestWeekend'],'; release dates cached:',len(cache),'; weekends cached:',len(weekend_cache))
if __name__=='__main__':
 try:main()
 except Exception as e:print('Box office update failed; retaining prior data:',e,file=sys.stderr);sys.exit(1)
