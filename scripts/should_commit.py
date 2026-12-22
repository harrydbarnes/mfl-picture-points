#!/usr/bin/env python3
"""Decide whether refreshed data files merit a git commit and Pages deploy.

Always commits when substantive scores, awards, box office, forecasts, history,
or source health statuses change. When only timestamps moved, skips the commit
until a heartbeat interval elapses so monitor.py stays fresh without churn.
"""
import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HEARTBEAT_HOURS = 4
IGNORE_KEYS = {
    'data/scores.json': {'checkedAt'},
    'data/boxoffice.json': {'checkedAt'},
    'data/ledger.json': {'generatedAt'},
    'data/future_awards.json': {'checkedAt'},
    'data/mystic-ball-predictions.json': {'lastUpdated'},
}


def strip_timestamps(path, payload):
    if path == 'data/source_health.json' and isinstance(payload, dict):
        return {
            'sources': [
                {k: v for k, v in s.items() if k not in ('lastAttempt', 'lastSuccess', 'lastFetched')}
                for s in payload.get('sources', [])
            ]
        }
    if path == 'data/ledger.json' and isinstance(payload, dict):
        cleaned = {k: v for k, v in payload.items() if k != 'generatedAt'}
        cleaned['sourceHealth'] = [
            {k: v for k, v in s.items() if k not in ('lastAttempt', 'lastSuccess', 'lastFetched')}
            for s in payload.get('sourceHealth', [])
        ]
        return cleaned
    if path == 'data/future_awards.json' and isinstance(payload, dict):
        return {k: v for k, v in payload.items() if k != 'eventChecked'}
    ignore = IGNORE_KEYS.get(path)
    if ignore and isinstance(payload, dict):
        return {k: v for k, v in payload.items() if k not in ignore}
    return payload


def parse_json(raw):
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return None


def has_substantive_change(rel_path, old_raw, new_raw):
    if old_raw == new_raw:
        return False
    if old_raw is None:
        return True
    if not rel_path.endswith('.json'):
        return True
    old_data = parse_json(old_raw)
    new_data = parse_json(new_raw)
    if old_data is None or new_data is None:
        return True
    return strip_timestamps(rel_path, old_data) != strip_timestamps(rel_path, new_data)


def heartbeat_due(old_scores_raw, now, hours=HEARTBEAT_HOURS):
    old_scores = parse_json(old_scores_raw) if old_scores_raw is not None else None
    try:
        stamp = dt.datetime.fromisoformat(old_scores['checkedAt'].replace('Z', '+00:00'))
    except (TypeError, KeyError, ValueError):
        return True
    return now - stamp >= dt.timedelta(hours=hours)


def git_show_head(rel_path):
    proc = subprocess.run(['git', 'show', 'HEAD:' + rel_path], cwd=ROOT, capture_output=True)
    return proc.stdout if proc.returncode == 0 else None


def should_commit(files, now=None, loader=git_show_head):
    now = now or dt.datetime.now(dt.timezone.utc)
    for rel_path in files:
        target = ROOT / rel_path
        if not target.exists():
            continue
        new_raw = target.read_bytes()
        old_raw = loader(rel_path)
        if has_substantive_change(rel_path, old_raw, new_raw):
            return True, f'Substantive change in {rel_path}'
    old_scores = loader('data/scores.json')
    if heartbeat_due(old_scores, now):
        return True, f'Heartbeat due (>= {HEARTBEAT_HOURS}h since last commit)'
    return False, 'No substantive changes and heartbeat is still fresh'


if __name__ == '__main__':
    targets = sys.argv[1:]
    if not targets:
        print('Usage: should_commit.py <file>...', file=sys.stderr)
        sys.exit(2)
    commit, reason = should_commit(targets)
    print(reason, file=sys.stderr)
    sys.exit(0 if commit else 1)
