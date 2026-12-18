import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from boxoffice import box_score, week_urls, parse_release_date, weekend_code
from datetime import date
assert box_score(24_999_999, 0) == 24
assert box_score(25_000_000, 0) == 25
assert box_score(25_000_001, 0) == 35
assert box_score(231_195_915, 2) == 401
assert week_urls(date(2026,12,5))[-1][0] == date(2026,11,29)
assert weekend_code(date(2026,10,4)) == '2026W40'
assert weekend_code(date(2026,12,27)) == '2026W52'
assert weekend_code(date(2027,1,3)) == '2027W01'
assert weekend_code(date(2027,1,10)) == '2027W02'
assert weekend_code(date(2027,3,14)) == '2027W11'
assert week_urls(date(2027,1,4))[-1][1].endswith('/2027W01/')
assert week_urls(date(2027,1,11))[-1][1].endswith('/2027W02/')
assert parse_release_date('<div><span>Release Date (Wide)</span><span><a>Fri Nov 20, 2026</a> (<a>Fri Dec 4, 2026</a>)</span></div>')=='2026-11-20'
assert parse_release_date('<div><span>Release Date</span><span>Oct 3, 2026</span></div>')=='2026-10-03'
assert parse_release_date('<div><span>Release Date</span><span>Unknown</span></div>') is None
print('Box-office thresholds, million points, number-one bonuses and weekend dates passed.')
