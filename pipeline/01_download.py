"""Telecharge les donnees sources : IGN Geoplateforme (licence ouverte) et OpenStreetMap (ODbL)."""
import os, sys, json, time, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from config import *
WMS="https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:2154"
WFS="https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&OUTPUTFORMAT=application/json&SRSNAME=EPSG:2154"
def get(url,path):
    if os.path.exists(path) and os.path.getsize(path)>500: return
    for k in range(4):
        try:
            with urllib.request.urlopen(url,timeout=60) as r: d=r.read()
            if b"ServiceException" in d[:600]: raise RuntimeError(d[:300])
            open(path,"wb").write(d); return
        except Exception as e:
            err=e; time.sleep(1.5*(k+1))
    print("ECHEC",os.path.basename(path),err)
def tiles(layer,name,step,res,fmt,ext,b=(X0,Y0,X1,Y1)):
    os.makedirs(f"{RAW}/{name}",exist_ok=True)
    for x in range(b[0],b[2],step):
        for y in range(b[1],b[3],step):
            n=int(step/res)
            yield (f"{WMS}&LAYERS={layer}&BBOX={x},{y},{x+step},{y+step}&WIDTH={n}&HEIGHT={n}&FORMAT={fmt}",f"{RAW}/{name}/{x}_{y}.{ext}")
E="ELEVATION.ELEVATIONGRIDCOVERAGE"
J=[]
J+=tiles(f"IGNF_LIDAR-HD_MNT_{E}.LAMB93","mnt",800,.5,"image/geotiff","tif")
J+=tiles(f"IGNF_LIDAR-HD_MNS_{E}.LAMB93","mns",800,.5,"image/geotiff","tif")
J+=tiles(f"{E}.HIGHRES","rge",800,1,"image/geotiff","tif")
J+=tiles(f"{E}.HIGHRES","far",4000,10,"image/geotiff","tif",(FX0,FY0,FX1,FY1))
J+=tiles("ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO","farortho",4000,4,"image/jpeg","jpg",(FX0,FY0,FX1,FY1))
J+=tiles("HR.ORTHOIMAGERY.ORTHOPHOTOS","ortho",400,.2,"image/jpeg","jpg")
def wfs(l):
    os.makedirs(f"{RAW}/bdtopo",exist_ok=True); p=f"{RAW}/bdtopo/{l}.json"
    if os.path.exists(p): return
    feats=[];s=0
    while True:
        u=f"{WFS}&TYPENAMES=BDTOPO_V3:{l}&BBOX={','.join(map(str,LONLAT_BBOX))},CRS:84&COUNT=5000&STARTINDEX={s}"
        t=p+f".{s}"; get(u,t); f=json.load(open(t))["features"]; os.remove(t); feats+=f; s+=5000
        if len(f)<5000: break
    json.dump({"features":feats},open(p,"w")); print(l,len(feats))
OSM_BB="43.716,7.396,43.762,7.452"
OSM={"roads":["way[highway]"],
 "bld":["way[building]","relation[building]",'way["building:part"]','relation["building:part"]'],
 "nodes":["node[highway]","node[traffic_sign]","node[natural=tree]","node[barrier]","node[amenity]"],
 "misc":["way[natural]","way[landuse]","way[leisure]","way[man_made]","way[railway]","way[barrier]","relation[type=restriction]","relation[natural]","way[amenity=fountain]","way[waterway]"]}
def osm():
    os.makedirs(f"{RAW}/osm",exist_ok=True)
    for n,sel in OSM.items():          # l'une apres l'autre : Overpass limite les requetes simultanees
        p=f"{RAW}/osm/{n}.json"
        if os.path.exists(p): continue
        q="[out:json][timeout:90];("+"".join(f"{x}({OSM_BB});" for x in sel)+");out body geom;"
        for k in range(6):
            try:
                r=urllib.request.Request("https://overpass-api.de/api/interpreter",urllib.parse.urlencode({"data":q}).encode(),{"User-Agent":"map-build/1.0"})
                with urllib.request.urlopen(r,timeout=100) as f: d=f.read()
                e=json.loads(d)
                if e.get("remark") or not e["elements"]: raise RuntimeError(e.get("remark","reponse vide"))
                open(p,"wb").write(d); print("osm",n,len(e["elements"])); break
            except Exception as x: err=x; time.sleep(8*(k+1))
        else: print("ECHEC osm",n,err)
L="batiment troncon_de_route construction_surfacique construction_lineaire construction_ponctuelle troncon_de_voie_ferree limite_terre_mer zone_de_vegetation terrain_de_sport non_communication equipement_de_transport reservoir commune cimetiere pylone".split()
with ThreadPoolExecutor(10) as ex:
    a=[ex.submit(osm)]+[ex.submit(wfs,l) for l in L]+[ex.submit(get,*j) for j in J]
    for f in a: f.result()
print("jobs",len(J))
