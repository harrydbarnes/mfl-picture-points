#!/usr/bin/env python3
"""Read the Critics Choice Association's public film nomination list.
Estimates follow Vulture's published schedule, and are never added to official totals.
"""
import html, json, re, sys, urllib.request
from html.parser import HTMLParser
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
URL='https://www.criticschoice.com/nominations-announced-for-the-32nd-annual-critics-choice-awards-hosted-by-janelle-james/'
HIGH={'BEST PICTURE','BEST ACTOR','BEST ACTRESS','BEST SUPPORTING ACTOR','BEST SUPPORTING ACTRESS','BEST DIRECTOR','BEST ORIGINAL SCREENPLAY','BEST ADAPTED SCREENPLAY'}
LOW={'BEST YOUNG ACTOR / ACTRESS','BEST CASTING AND ENSEMBLE','BEST CINEMATOGRAPHY','BEST PRODUCTION DESIGN','BEST EDITING','BEST COSTUME DESIGN','BEST HAIR AND MAKEUP','BEST VISUAL EFFECTS','BEST STUNT DESIGN','BEST ANIMATED FEATURE','BEST COMEDY','BEST FOREIGN LANGUAGE FILM','BEST SONG','BEST SCORE','BEST SOUND'}
class Parser(HTMLParser):
 def __init__(self): super().__init__(); self.in_p=False; self.parts=[];self.lines=[]
 def handle_starttag(self,tag,attrs):
  if tag=='p': self.in_p=True; self.parts=[]
 def handle_endtag(self,tag):
  if tag=='p' and self.in_p:
   self.lines.append(' '.join(''.join(self.parts).split()));self.in_p=False
 def handle_data(self,data):
  if self.in_p:self.parts.append(data)
def normalize(text):return re.sub(r'[^a-z0-9]','',text.casefold())
def build(source,films):
 p=Parser();p.feed(source);lines=p.lines
 try: start=lines.index('BEST PICTURE'); end=next(i for i in range(start,len(lines)) if 'FILM NOMINATIONS BY FILM' in lines[i])
 except (ValueError,StopIteration):raise ValueError('Nomination list markers missing')
 categories={};events=[];current=None
 for line in lines[start:end]:
  if line in HIGH|LOW:current=line;categories[line]=0;continue
  if not line or not current:continue
  # Nominees end in the film title followed by its distributor in brackets.
  raw=re.sub(r'\s*\([^()]*\)\s*$','',line).strip()
  final=re.split(r'\s+[–-]\s+',raw)[-1]
  matches=[f for f in films if normalize(raw)==normalize(f) or normalize(final)==normalize(f)]
  if not matches:continue
  film=max(matches,key=len);categories[current]+=1
  events.append({'film':film,'date':'2026-12-04','category':current.title().replace(' / ','/'),'title':'Critics Choice nomination','points':15 if current in HIGH else 5,'provisional':True,'source':'Critics Choice Association','url':URL})
 if set(categories)!=HIGH|LOW or len(events)<90 or categories['BEST PICTURE']<8:raise ValueError(f'Incomplete nomination list: {len(events)} matched, {len(categories)} categories')
 return events
if __name__=='__main__':
 try:
  request=urllib.request.Request(URL,headers={'User-Agent':'PicturePoints/1.0 (public awards data)'})
  with urllib.request.urlopen(request,timeout=45) as r:source=r.read().decode('utf-8')
  films=json.loads((ROOT/'data/scores.json').read_text())['scores'];events=build(source,films)
  (ROOT/'data/critics.json').write_text(json.dumps(events,ensure_ascii=False,indent=2)+'\n')
  print('Matched',len(events),'nominations across',len({e['film'] for e in events}),'films')
 except Exception as e:print('Critics Choice refresh failed; previous data preserved:',e,file=sys.stderr);sys.exit(1)
