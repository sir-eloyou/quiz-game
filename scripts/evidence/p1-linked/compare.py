"""Summarize matched production-mode trials, no private request bodies."""
from pathlib import Path
from statistics import median
import json
here = Path(__file__).parent
data = {}
for build in ('786c507','candidate'):
    for pair in (1,2):
        rows = json.loads((here/f'{pair}-{build}.json').read_text())['results']
        assert len(rows)==12
        for row in rows:
            key=(row['pair'], row['trial'], row['group'],row['path'],row['i'])
            assert row['pair']==pair and key not in data.setdefault(build,{})
            data[build][key]=row
a,b=data.values()
assert a.keys()==b.keys()
fields=['nav','form','admit','total','resumeClick','resumeTotal','checkSpan','overlap']
for group in (1,4):
    for path in ('linked','manual'):
        print(group,path,'main / candidate medians, pair 1 and 2 median changes (ms)')
        keys=[k for k in a if k[2:4]==(group,path)]
        for field in fields:
            if field not in a[keys[0]]: continue
            def med(build,pair=None):
                return median(build[k][field] for k in keys if pair is None or k[0]==pair)
            print(field,med(a),med(b),*[med(b,p)-med(a,p) for p in (1,2)])
