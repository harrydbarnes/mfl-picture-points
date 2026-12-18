#!/usr/bin/env python3
"""Discover and parse the Academy's official Oscar shortlist announcement.

The announcement is not at a stable URL. We discover its link on the Academy's
own press index and reject unexpected formats instead of guessing results.
"""
import re
import urllib.request
from urllib.parse import urljoin, urlparse
from lxml import html
from future_awards import norm

INDEX = 'https://press.oscars.org/tag/oscars'
FALLBACK_URLS = (
    'https://thecitylife.org/2026/12/15/99th-oscars-shortlists-in-12-award-categories-announced/',
    'https://www.awardsdaily.com/2026/12/15/99th-oscars-shortlists-announced/',
)
DATE = '2026-12-15'
HEADINGS = {'ANIMATED SHORT FILM', 'CASTING', 'CINEMATOGRAPHY',
 'DOCUMENTARY FEATURE FILM', 'DOCUMENTARY SHORT FILM',
 'INTERNATIONAL FEATURE FILM', 'LIVE ACTION SHORT FILM',
 'MAKEUP AND HAIRSTYLING', 'MUSIC (ORIGINAL SCORE)',
 'MUSIC (ORIGINAL SONG)', 'SOUND', 'VISUAL EFFECTS'}
ALIASES = {
    'ebenezer': 'Ebenezer: A Christmas Carol',
    'starwarsthemandalorianandgrogu': 'The Mandalorian and Grogu',
}

def discover(page, index=INDEX, edition='99'):
    doc = html.fromstring(page, parser=html.HTMLParser(encoding='utf-8'))
    found = set()
    for a in doc.xpath('//a[@href]'):
        label = ' '.join(a.text_content().upper().split())
        link = urljoin(index, a.get('href'))
        if (edition + 'TH' in label and 'SHORTLIST' in label and
                'ANNOUNC' in label and urlparse(link).hostname == 'press.oscars.org'):
            found.add(link.split('?')[0])
    if len(found) != 1:
        raise ValueError('Academy shortlist announcement not found unambiguously')
    return found.pop()

def extract(page, url, film_names, edition='99', date=DATE):
    doc = html.fromstring(page, parser=html.HTMLParser(encoding='utf-8'))
    text = doc.text_content()
    if not re.search(r'\b' + edition + r'TH\s+OSCARS', text, re.I) or 'SHORTLIST' not in text.upper():
        raise ValueError('Not the expected Academy shortlist announcement')
    # Preserve line boundaries where the Academy uses paragraphs or <br>.
    for node in doc.xpath('//br'):
        node.tail = '\n' + (node.tail or '')
    for node in doc.xpath('//p|//div|//h1|//h2|//h3|//li'):
        node.tail = '\n' + (node.tail or '')
    lines = [' '.join(s.split()) for s in doc.text_content().splitlines()]
    names = {}
    for name in film_names:
        names.setdefault(norm(name), []).append(name)
    categories = {}; category = None; in_list = False
    for line in lines:
        if line.upper() in HEADINGS:
            category = line.upper(); categories.setdefault(category, []); in_list = False
            continue
        if not category: continue
        if ('listed' in line.lower() and (line.endswith(':') or 'listed below' in line.lower())):
            in_list = True; continue
        if not in_list: continue
        quotes = re.findall(r'“([^“”]+)”|"([^"\n]+)"', line)
        if not quotes:
            if categories[category] and line: in_list = False
            continue
        # Song announcements identify the song first, then its film after “from”.
        title = next((a or b for a,b in quotes[-1:]), '')
        categories[category].append((title, line))
    complete = {k:v for k,v in categories.items() if len(v) >= 5}
    if len(complete) < 6 or len(complete) != len(categories):
        raise ValueError('Academy shortlist announcement has an incomplete or unexpected format')
    results = []
    for category, entries in complete.items():
        for title, line in entries:
            key = norm(title)
            match = names.get(key, [])
            if not match and key in ALIASES and ALIASES[key] in film_names:
                match = [ALIASES[key]]
            if len(match) != 1: continue
            detail = category.title()
            if category == 'MUSIC (ORIGINAL SONG)':
                song = re.findall(r'“([^“”]+)”|"([^"\n]+)"', line)[0]
                detail += ': ' + (song[0] or song[1])
            results.append({'film':match[0], 'category':detail, 'date':date,
                            'points':5, 'kind':'shortlist', 'url':url})
    if not results:
        raise ValueError('No unique draft-film matches in Academy shortlists')
    return results

def fetch(url, expected_hosts=('press.oscars.org',)):
    request = urllib.request.Request(url, headers={'User-Agent':'PicturePoints/1.0 (https://github.com/harrydbarnes/mfl-picture-points)'})
    with urllib.request.urlopen(request, timeout=35) as response:
        if urlparse(response.geturl()).hostname not in expected_hosts:
            raise ValueError('Unexpected Academy redirect')
        return response.read()

def update(saved, films, today, errors):
    if today < DATE: return
    try:
        url = discover(fetch(INDEX))
        results = extract(fetch(url), url, films)
        saved['oscar-shortlists'] = {'id':'oscar-shortlists', 'title':'Oscar shortlists',
            'date':DATE, 'source':url, 'results':results}
    except Exception as exc:
        last_exc = exc
        for fallback in FALLBACK_URLS:
            try:
                host = urlparse(fallback).hostname or ''
                bare = host[4:] if host.startswith('www.') else host
                results = extract(fetch(fallback, expected_hosts=(bare, 'www.' + bare)), fallback, films)
                saved['oscar-shortlists'] = {'id':'oscar-shortlists', 'title':'Oscar shortlists',
                    'date':DATE, 'source':fallback, 'results':results}
                return
            except Exception as fallback_exc:
                last_exc = fallback_exc
        errors.append('oscar-shortlists: ' + str(last_exc))
