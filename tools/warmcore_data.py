"""Build the inline warm-core reference table; no network and no runtime dependencies.
Usage: python3 tools/warmcore_data.py MOTIS_dataset_260212.csv ibtracs.since1980.list.v04r01.csv
Sources, matching rules and field units: docs/warm-core.md. Stream IBTrACS (ignore unneeded columns).
"""
import bisect, calendar, csv, json, math, sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path


def norm(s): return ''.join(c for c in s.upper() if c.isalnum())
def hour(s): return calendar.timegm(datetime.fromisoformat(s).timetuple()) / 3600

def distance(lon, lat, x, y):
    k = math.pi / 180
    a = math.sin((lat-y)*k/2)**2 + math.cos(lat*k)*math.cos(y*k)*math.sin((lon-x)*k/2)**2
    return 12742 * math.asin(math.sqrt(min(a, 1)))


def build(motis, ib):
    with open(motis, encoding='utf-8-sig', newline='') as f:
        passes = list(csv.DictReader(f))
    names = {norm(p['Name']) for p in passes}
    series = defaultdict(list)
    with open(ib, encoding='utf-8-sig', newline='') as f:
        reader = csv.reader(f); hdr = next(reader)
        cols = [hdr.index(k) for k in ('SID','NAME','ISO_TIME','NATURE','TRACK_TYPE','USA_LON','USA_LAT','LON','LAT','USA_WIND','USA_R34_NE','USA_R34_SE','USA_R34_SW','USA_R34_NW')]
        for line in reader:
            if not line or not line[0][:4].isdigit() or not 2001 <= int(line[0][:4]) <= 2025: continue
            sid, name, time, nat, typ, ulo, ula, lo, la, w, *r = (line[i].strip() for i in cols)
            if nat != 'TS' or typ.lower() != 'main' or not w or norm(name) not in names: continue
            radii = [float(v or 0) for v in r]
            size = round(sum(radii)/4 * 1.852) if min(radii) > 0 else 0
            series[norm(name)].append((hour(time), float(ulo or lo), float(ula or la), float(w), size, sid))
    for pts in series.values(): pts.sort()
    fields = ('B24 dT','B36 dT','Upper dif','Mid dif','B27 dT','Eye size','B31-B32','B33 dT tr.','Aqua Bias','Terra Bias')
    groups = {}; storms = []; data = []
    for p in passes:
        if p['Eye clarity'] not in ('Good', 'Fair'): continue
        date = p['Year']+p['Date'].zfill(4)+p['Time'].zfill(4)
        t = calendar.timegm(datetime.strptime(date,'%Y%m%d%H%M').timetuple())/3600
        lon,lat = float(p['Lon']),float(p['Lat']); pts=series[norm(p['Name'])]
        a=bisect.bisect_left(pts,(t-3,)); candidates=[]
        for i in range(a,len(pts)):
            tt,x,y,w,sz,sid=pts[i]
            if tt > t+3: break
            d=distance(lon,lat,x,y)
            if d<=150: candidates.append((abs(tt-t), d, w, sz, sid))
        if not candidates: continue
        _,_,w,sz,sid=min(candidates)
        if sid not in groups:
            groups[sid]=len(storms); storms.append([p['Name'],sid])
        data.append([groups[sid],int(date),w,sz,float(p['POCI']),float(p['T CDO']),*[round(float(p[k]),8) for k in fields]])
    return storms,data

if __name__ == '__main__':
    storms,rows=build(*sys.argv[1:]); assert len(rows)>2000 and len(storms)>400
    root=Path(__file__).resolve().parents[1]; f=root/'index.html'; s=f.read_text(); a=s.index('/* WC:DATA START */'); b=s.index('/* WC:DATA END */',a)
    js=lambda v: json.dumps(v,ensure_ascii=True,separators=(',',':')).replace('<','\\u003c')
    payload='/* WC:DATA START */\nconst WC_STORMS='+js(storms)+';\nconst WC_PASSES=[\n'+',\n'.join(js(r) for r in rows)+'\n];\n'; f.write_text(s[:a]+payload+s[b:]); print(len(rows),'passes;',len(storms),'storm ids')
