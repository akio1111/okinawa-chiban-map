import json,sys,os,glob
# reduce properties, write geojsonseq for tippecanoe, and build search index per city
src=sys.argv[1]; out=sys.argv[2]; idxdir=sys.argv[3]
os.makedirs(idxdir,exist_ok=True)
def centroid(g):
    # label point: area-weighted centroid of largest ring; fallback avg
    polys=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    best=None;ba=-1
    for p in polys:
        r=p[0];a=0;cx=0;cy=0
        for i in range(len(r)-1):
            x0,y0=r[i];x1,y1=r[i+1];c=x0*y1-x1*y0;a+=c;cx+=(x0+x1)*c;cy+=(y0+y1)*c
        if abs(a)>ba and a!=0: ba=abs(a);best=(cx/(3*a),cy/(3*a))
    if best is None: r=polys[0][0];best=(sum(p[0] for p in r)/len(r),sum(p[1] for p in r)/len(r))
    return best
with open(out,'w') as fo:
  for f in sorted(glob.glob(os.path.join(src,'*.geojson'))):
    d=json.load(open(f)); city=None; rows=[]
    for ft in d['features']:
        p=ft['properties']; g=ft['geometry']
        if not g: continue
        city=p['市区町村名']; code=p['市区町村コード']
        oaza=p['大字名'] or ''; cho=p['丁目名'] or ''; koaza=p['小字名'] or ''
        ch=p['地番'] or ''
        np={'c':city,'o':oaza,'t':cho,'k':koaza,'n':ch}
        fo.write(json.dumps({'type':'Feature','properties':np,'geometry':g},ensure_ascii=False,separators=(',',':'))+'\n')
        x,y=centroid(g); rows.append([oaza,cho,koaza,ch,round(x,6),round(y,6)])
    json.dump({'city':city,'code':code,'rows':rows},open(os.path.join(idxdir,code+'.json'),'w'),ensure_ascii=False,separators=(',',':'))
    print(city,len(rows),flush=True)
