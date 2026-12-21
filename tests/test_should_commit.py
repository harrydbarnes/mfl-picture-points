import datetime as dt
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import should_commit as sc
import dashboard as dash

now = dt.datetime(2026, 12, 21, 18, 0, tzinfo=dt.timezone.utc)
old_scores = json.dumps({'checkedAt': '2026-12-21T17:00:00+00:00', 'scores': {'A': 10}}).encode()
new_scores = json.dumps({'checkedAt': '2026-12-21T18:00:00+00:00', 'scores': {'A': 10}}).encode()
changed_scores = json.dumps({'checkedAt': '2026-12-21T18:00:00+00:00', 'scores': {'A': 15}}).encode()
assert not sc.has_substantive_change('data/scores.json', old_scores, new_scores)
assert sc.has_substantive_change('data/scores.json', old_scores, changed_scores)

old_health = json.dumps({'checkedAt': 't1', 'sources': [{'id': 'boxoffice', 'status': 'ok', 'lastAttempt': 't1', 'lastSuccess': 't1', 'problems': []}]}).encode()
same_health = json.dumps({'checkedAt': 't2', 'sources': [{'id': 'boxoffice', 'status': 'ok', 'lastAttempt': 't2', 'lastSuccess': 't2', 'problems': []}]}).encode()
bad_health = json.dumps({'checkedAt': 't2', 'sources': [{'id': 'boxoffice', 'status': 'attention', 'lastAttempt': 't2', 'lastSuccess': 't1', 'problems': ['boom']}]}).encode()
assert not sc.has_substantive_change('data/source_health.json', old_health, same_health)
assert sc.has_substantive_change('data/source_health.json', old_health, bad_health)

assert not sc.heartbeat_due(old_scores, now, hours=4)
assert sc.heartbeat_due(json.dumps({'checkedAt': '2026-12-21T13:00:00+00:00'}).encode(), now, hours=4)

with tempfile.TemporaryDirectory() as d:
    root = Path(d)
    (root / 'data').mkdir()
    (root / 'data/scores.json').write_bytes(new_scores)
    orig_root = sc.ROOT
    sc.ROOT = root
    try:
        commit, _ = sc.should_commit(['data/scores.json'], now=now, loader=lambda p: old_scores)
        assert not commit
        commit, _ = sc.should_commit(['data/scores.json'], now=now + dt.timedelta(hours=5), loader=lambda p: old_scores)
        assert commit
        (root / 'data/scores.json').write_bytes(changed_scores)
        commit, _ = sc.should_commit(['data/scores.json'], now=now, loader=lambda p: old_scores)
        assert commit
    finally:
        sc.ROOT = orig_root

# Verify dashboard history compaction eliminates stale date rollbacks & duplicate scores.
raw_h = [
    {'date': 'December 3, 2026', 'time': 't1', 'scores': {'A': 1}, 'forecast': {'A': 10}},
    {'date': 'December 7, 2026', 'time': 't2', 'scores': {'A': 5}, 'forecast': {'A': 12}},
    {'date': 'December 15, 2026', 'time': 't3', 'scores': {'A': 5}, 'forecast': {'A': 12}},
    {'date': 'December 7, 2026', 'time': 't4', 'scores': {'A': 5}, 'forecast': {'A': 14}},
]
comp = dash.compact_score_history(raw_h, {'leaderboardUpdated': 'December 15, 2026', 'checkedAt': 't5', 'scores': {'A': 5}})
assert len(comp) == 2
assert comp[1]['date'] == 'December 15, 2026' and comp[1]['time'] == 't2'
assert 'forecast' not in comp[0]
fcomp = dash.compact_forecast_history([], raw_h, {'leaderboardUpdated': 'December 15, 2026', 'checkedAt': 't5'}, {'A': 14})
assert len(fcomp) == 3 and fcomp[-1]['forecast'] == {'A': 14}
print('Commit gating, heartbeat, and history compaction passed.')
