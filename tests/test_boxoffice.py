import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from boxoffice import box_score, week_urls
from datetime import date
assert box_score(24_999_999, 0) == 24
assert box_score(25_000_000, 0) == 25
assert box_score(25_000_001, 0) == 35
assert box_score(231_195_915, 2) == 401
assert week_urls(date(2026,12,5))[-1][0] == date(2026,11,29)
print('Box-office thresholds, million points, number-one bonuses and weekend dates passed.')
