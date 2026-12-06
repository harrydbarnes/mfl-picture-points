#!/usr/bin/env python3
"""Read film winners from LAFCA's own annual results page, never runners-up."""
import re
import urllib.request
from urllib.parse import urlparse
from lxml import html
from future_awards import norm

URL = 'https://www.lafca.net/Years/2026.php'
DATE = '2026-12-06'
CATEGORIES = {
 'BEST PICTURE':20, 'BEST DIRECTOR':10, 'BEST LEAD PERFORMANCE':10,
 'BEST SUPPORTING PERFORMANCE':10, 'BEST SCREENPLAY':10,
 'BEST ANIMATION':10, 'BEST ANIMATED FEATURE':10,
 'BEST FOREIGN LANGUAGE FILM':10, 'BEST FILM NOT IN THE ENGLISH LANGUAGE':10,
 'BEST DOCUMENTARY':10, 'BEST DOCUMENTARY/NON-FICTION FILM':10,
 'BEST CINEMATOGRAPHY':10, 'BEST ENSEMBLE':10,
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
    except Exception as exc:
        errors.append('lafca: '+str(exc))
