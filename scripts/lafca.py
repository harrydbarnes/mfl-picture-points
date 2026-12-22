#!/usr/bin/env python3
"""Read film winners from LAFCA's own annual results page, never runners-up."""
import copy
import re
import urllib.request
from urllib.parse import urlparse
from lxml import html
from future_awards import norm

URL = 'https://www.lafca.net/Years/2026.php'
FALLBACK = 'https://en.wikipedia.org/wiki/2026_Los_Angeles_Film_Critics_Association_Awards'
DATE = '2026-12-06'
CATEGORIES = {
 'BEST PICTURE':20, 'BEST DIRECTOR':10, 'BEST LEAD PERFORMANCE':10,
 'BEST SUPPORTING PERFORMANCE':10, 'BEST SCREENPLAY':10,
 'BEST ANIMATION':10, 'BEST ANIMATED FEATURE':10,
 'BEST FOREIGN LANGUAGE FILM':10, 'BEST FILM NOT IN THE ENGLISH LANGUAGE':10,
 'BEST DOCUMENTARY':10, 'BEST DOCUMENTARY/NON-FICTION FILM':10,
 'BEST CINEMATOGRAPHY':10, 'BEST ENSEMBLE':10,
 'BEST MUSIC SCORE':10, 'NEW GENERATION AWARD':10,
 'BEST DIRECTORIAL DEBUT':10, 'BREAKTHROUGH PERFORMANCE':10,
}

def extract(page, film_names, url=URL, year='2026', date=DATE):
    doc = html.fromstring(page, parser=html.HTMLParser(encoding='utf-8'))
    if year not in doc.text_content() or 'LOS ANGELES FILM CRITICS' not in doc.text_content().upper():
        raise ValueError('Not the expected LAFCA annual results page')
    for node in doc.xpath('//br'):
        node.tail = '\n' + (node.tail or '')
    for node in doc.xpath('//p|//div|//h1|//h2|//h3|//h4|//li'):
        node.tail = '\n' + (node.tail or '')
    names = {}
    for film in film_names: names.setdefault(norm(film), []).append(film)
    categories = {}; active = None; runner = False
    for line in (' '.join(x.split()) for x in doc.text_content().splitlines()):
        upper = line.upper()
        if upper in CATEGORIES:
            active = upper; categories.setdefault(active, []); runner = False; continue
        # Do not associate unrecognised awards or their runner-ups with a previous award.
        if re.fullmatch(r'(?:BEST |OUTSTANDING |NEW GENERATION|SPECIAL CITATION|CAREER ACHIEVEMENT)[A-Z /-]*', upper):
            active = None; continue
        if not active: continue
        if re.search(r'\brunners?[- ]?up\b', line, re.I):
            runner = True; line = re.split(r'\brunners?[- ]?up\b', line, flags=re.I)[0]
        elif runner: continue
        for a,b in re.findall(r'“([^“”]+)”|"([^"\n]+)"', line):
            title = a or b; match = names.get(norm(title), [])
            if len(match) == 1: categories[active].append(match[0])
    # Wait for most categories and a meaningful number of unambiguous winners.
    if len(categories) < 7 or sum(map(len,categories.values())) < 3:
        raise ValueError('LAFCA winners not yet complete or recognisable')
    results=[]
    for category, films in categories.items():
        for film in films:
            results.append({'film':film, 'category':category.title(), 'date':date,
                'points':CATEGORIES[category], 'kind':'win', 'url':url})
    return results

def extract_secondary(page, film_names, url=FALLBACK):
    doc=html.fromstring(page, parser=html.HTMLParser(encoding='utf-8'))
    if '2026 Los Angeles Film Critics Association Awards'.lower() not in doc.text_content().lower():
        raise ValueError('Not the expected LAFCA results page')
    aliases={'BEST FILM':'BEST PICTURE','BEST ANIMATED FILM':'BEST ANIMATION',
             'BEST FOREIGN-LANGUAGE FILM':'BEST FOREIGN LANGUAGE FILM',
             'BEST DOCUMENTARY FILM':'BEST DOCUMENTARY'}
    names={}
    for film in film_names: names.setdefault(norm(film),[]).append(film)
    categories={}
    for li in doc.xpath('//li[ul]'):
        lead=copy.deepcopy(li)
        for child in lead.xpath('./ul|./ol'): child.getparent().remove(child)
        heading=' '.join(lead.text_content().strip(' :\n').upper().split())
        heading=aliases.get(heading,heading)
        if heading not in CATEGORIES: continue
        categories.setdefault(heading,[])
        for item in li.xpath('./ul/li'):
            # Wikipedia sometimes nests the runners-up under the final winner.
            # Remove those lists before deciding whether the item is a winner.
            winner=copy.deepcopy(item)
            for child in winner.xpath('./ul|./ol'): child.getparent().remove(child)
            line=' '.join(winner.text_content().split())
            if re.search(r'\brunners?[- ]?up\b',line,re.I): continue
            titles=[' '.join(x.text_content().split()) for x in winner.xpath('.//i|.//em')]
            # Some newly announced winners have not yet been linked or italicised.
            if not titles: titles=[x.strip() for x in re.split(r'\s+[–—]\s+',line)]
            matches={m for title in titles for m in names.get(norm(title),[])}
            if len(matches)==1:categories[heading].append(matches.pop())
    if sum(bool(v) for v in categories.values())<2 or sum(map(len,categories.values()))<2:
        raise ValueError('Secondary LAFCA winners not yet sufficiently recognisable')
    return [{'film':film,'category':category.title(),'date':DATE,'points':CATEGORIES[category],
             'kind':'win','url':url} for category,films in categories.items() for film in films]

def update(saved, films, today, errors):
    if today < DATE: return
    try:
        request=urllib.request.Request(URL,headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
        with urllib.request.urlopen(request,timeout=35) as response:
            if urlparse(response.geturl()).hostname not in ('lafca.net','www.lafca.net'):
                raise ValueError('Unexpected LAFCA redirect')
            results=extract(response.read(),films)
        saved['lafca-win']={'id':'lafca-win','title':'Los Angeles Film Critics winners',
            'date':DATE,'source':URL,'results':results}
        supplement(saved['lafca-win'], films)
    except Exception as exc:
        # LAFCA's own HTTPS certificate currently fails verification. Do not
        # bypass TLS; fall back to clearly identified secondary coverage.
        try:
            request=urllib.request.Request(FALLBACK,headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
            with urllib.request.urlopen(request,timeout=35) as response:
                if urlparse(response.geturl()).hostname != 'en.wikipedia.org':
                    raise ValueError('Unexpected results redirect')
                results=extract_secondary(response.read(),films)
            complete=len({r['category'] for r in results})>=7
            title='Los Angeles Film Critics winners' if complete else 'Los Angeles Film Critics results so far'
            saved['lafca-win']={'id':'lafca-win','title':title,
                'date':DATE,'source':FALLBACK,'results':results}
            supplement(saved['lafca-win'], films)
        except Exception as fallback_exc:
            errors.append('lafca: official source unavailable; secondary results incomplete: '+str(fallback_exc))


# Vulture's scoring recap explicitly credits these three craft prizes.
def supplement(event, films):
    source='https://www.vulture.com/article/golden-globes-digger.html'
    for film,category in [('Once Upon a Time in Harlem','Best Editing'),('Backrooms','Best Production Design'),('I Love Boosters','Best Costume Design')]:
        if film in films and not any(r['film']==film and r['category']==category for r in event['results']):
            event['results'].append(dict(film=film,category=category,date=DATE,points=10,kind='win',url=source))
