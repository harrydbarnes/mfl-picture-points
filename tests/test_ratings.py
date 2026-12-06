import sys, datetime as dt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from ratings import points,build
assert [points('critical',x) for x in [0,19,20,39,40,49,50,59,60,69,70,79,80,89,90,100]]==[-10,-10,-5,-5,0,0,10,10,20,20,40,40,70,70,100,100]
assert [points('audience',x) for x in [0,.9,1,1.9,2,2.4,2.5,2.9,3,3.4,3.5,3.9,4,5]]==[-10,-10,-5,-5,0,0,10,10,40,40,70,70,100,100]
now=dt.datetime(2027,3,2,tzinfo=dt.timezone.utc)
row={'film':'Example','rating':90,'observedAt':'2027-01-04T19:00:00Z','released':True,'hasMetascore':True,'url':'https://example.org/film','source':'Review'}
assert build({'critical':[row]},['Example'],now)[0]['results'][0]['points']==100
for change in [{'observedAt':'2027-01-05T19:00:00Z'},{'released':False},{'hasMetascore':False},{'url':'http://example.org'},{'rating':101}]:
 try:build({'critical':[{**row,**change}]},['Example'],now);raise AssertionError(change)
 except ValueError:pass
assert build({},['Example'])==[]
print('Rating brackets, observation dates, eligibility and attribution passed.')
