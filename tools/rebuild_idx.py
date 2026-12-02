import json,sys,os,collections
from shapely.geometry import shape
# build label points + search index from all.geojsonl using point-on-surface
rows=collections.defaultdict(list); names={}
with open('pts.geojsonl','w') as fo:
  for l in open('all.geojsonl'):
    f=json.loads(l); p=f['properties']; g=shape(f['geometry'])
    pt=g.representative_point() if g.is_valid else g.buffer(0).representative_point()
    x,y=round(pt.x,6),round(pt.y,6)
    fo.write(json.dumps({'type':'Feature','properties':{'n':p['n']},'geometry':{'type':'Point','coordinates':[x,y]}},ensure_ascii=False,separators=(',',':'))+'\n')
    rows[p['c']].append([p['o'],p['t'],p['k'],p['n'],x,y])
codes={json.load(open('idx/'+f))['city']:f[:-5] for f in os.listdir('idx')}
cities=[]
for c,rs in rows.items():
  g=collections.defaultdict(list)
  for o,t,k,n,x,y in rs: g[o+'|'+t+'|'+k].append([n,round(x*1e5),round(y*1e5)])
  out={'c':c,'g':{k:sorted(v,key=lambda r:r[0]) for k,v in sorted(g.items())}}
  open('site/data/idx/'+codes[c]+'.json','w').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
  cities.append({'code':codes[c],'name':c.split('郡')[-1],'n':len(rs)})
cities.sort(key=lambda c:c['code'])
json.dump(cities,open('site/data/cities.json','w'),ensure_ascii=False)
print(len(cities),sum(c['n'] for c in cities))
