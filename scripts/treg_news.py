#!/usr/bin/env python3
"""Fetch optional film news once a day. Never affects the scoring pipeline."""
import datetime as dt
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'data' / 'treg-news.json'
ENDPOINT = 'https://treg.to/call/treg.web.search.news:free'
QUERY = 'film awards nominations winners box office 2026 2027'

def safe_articles(payload):
    data = payload.get('data', payload) if isinstance(payload, dict) else {}
    rows = data.get('results', []) if isinstance(data, dict) else []
    if not isinstance(rows, list):
        raise ValueError('Unrecognised news response')
    articles, seen = [], set()
    for row in rows[:40]:
        if not isinstance(row, dict):
            continue
        title = row.get('title')
        url = row.get('url') or row.get('link')
        if not isinstance(title, str) or not isinstance(url, str):
            continue
        title, url = ' '.join(title.split())[:200], url.strip()
        try:
            parsed = urlsplit(url)
            if parsed.scheme != 'https' or not parsed.hostname or parsed.username or parsed.password or len(url) > 2048:
                continue
        except ValueError:
            continue
        if not title or url in seen:
            continue
        seen.add(url)
        articles.append({'title': title, 'url': url})
        if len(articles) == 8:
            break
    if rows and not articles:
        raise ValueError('No usable news links')
    return articles

def refresh(token, now=None):
    if not token:
        return 'Not configured'
    now = now or dt.datetime.now(dt.timezone.utc)
    old = {'articles': []}
    try:
        old = json.loads(TARGET.read_text())
        if not isinstance(old, dict):
            old = {'articles': []}
        stamp = dt.datetime.fromisoformat((old.get('attemptedAt') or old.get('checkedAt', '')).replace('Z', '+00:00'))
        interval = 6 if old.get('status') == 'unavailable' else 24
        if dt.timedelta(0) <= now - stamp < dt.timedelta(hours=interval):
            return 'Recent snapshot retained'
    except (OSError, ValueError, TypeError):
        pass
    request = Request(ENDPOINT, data=json.dumps({'q': QUERY}).encode(), method='POST',
                      headers={'X-Treg-Token': token, 'X-Treg-Route-Waterfall': '0',
                               'Content-Type': 'application/json'})
    # Do not follow redirects: the credential must only be sent to Treg.
    from urllib.request import build_opener, HTTPRedirectHandler
    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None
    try:
        with build_opener(NoRedirect).open(request, timeout=12) as response:
            if response.status != 200:
                raise ValueError('News service unavailable')
            payload = json.loads(response.read(300_001))
        articles = safe_articles(payload)
        TARGET.write_text(json.dumps({'checkedAt': now.isoformat(), 'attemptedAt': now.isoformat(), 'status': 'ok', 'articles': articles}, ensure_ascii=False, indent=2) + '\n')
        return 'Optional news refreshed'
    except (OSError, ValueError, TypeError):
        # Do not print upstream errors, which may contain sensitive request details.
        old['attemptedAt'] = now.isoformat()
        old['status'] = 'unavailable'
        TARGET.write_text(json.dumps(old, ensure_ascii=False, indent=2) + '\n')
        return 'Optional news unavailable; retained previous snapshot'

if __name__ == '__main__':
    try:
        print(refresh(os.environ.get('TREG_TOKEN', '')))
    except Exception:
        # Optional news must never stop official score updates or print request details.
        print('Optional news unavailable; continuing with scoring updates')
