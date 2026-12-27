import json, numpy as np, shapely
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, shape
from shapely.ops import polygonize, unary_union
from skimage.draw import polygon as _skp
from scipy.ndimage import map_coordinates
from config import *
R=.5; H=int((Y1-Y0)/R); W=int((X1-X0)/R)
_T=Transformer.from_crs(4326,2154,always_xy=True)
def ll2xy(lon,lat): return _T.transform(lon,lat)
def xyg(g):
    a=np.array([(p['lon'],p['lat']) for p in g if p]); return np.column_stack(_T.transform(a[:,0],a[:,1]))
def osm(n): return json.load(open(f"{RAW}/osm/{n}.json"))['elements']
def bd(n): return json.load(open(f"{RAW}/bdtopo/{n}.json"))['features']
def rc(x,y): return (Y1-np.asarray(y))/R-.5,(np.asarray(x)-X0)/R-.5
def raster(polys,vals=None,dtype=bool):
    M=np.zeros((H,W),dtype)
    for i,p in enumerate(polys):
        v=True if vals is None else vals[i]
        for g in getattr(p,'geoms',[p]):
            if g.geom_type!='Polygon' or g.is_empty: continue
            if not g.interiors:
                r,c=_skp(*rc(*np.array(g.exterior.coords)[:,:2].T),M.shape); M[r,c]=v
            else:
                a,b,cc,d=g.bounds; r0=max(0,int((Y1-d)/R)-2); c0=max(0,int((a-X0)/R)-2)
                h=int((d-b)/R)+5; w=int((cc-a)/R)+5; m=np.zeros((h,w),bool)
                f=lambda q:(lambda rr,ccc:_skp(rr-r0,ccc-c0,m.shape))(*rc(*np.array(q.coords)[:,:2].T))
                m[f(g.exterior)]=True
                for q in g.interiors: m[f(q)]=False
                m=m[:H-r0,:W-c0]; M[r0:r0+m.shape[0],c0:c0+m.shape[1]][m]=v
    return M
def sample(A,x,y,order=1):
    r,c=rc(x,y); return map_coordinates(A,[np.clip(r,0,H-1),np.clip(c,0,W-1)],order=order,mode='nearest')
def osm_polys(els,test):
    for e in els:
        t=e.get('tags',{})
        if not test(t): continue
        if e['type']=='way' and len(e['geometry'])>3:
            p=Polygon(xyg(e['geometry']))
            if e['geometry'][0]==e['geometry'][-1]: yield e,(p if p.is_valid else p.buffer(0))
        elif e['type']=='relation':
            f=lambda ro:list(polygonize(unary_union([LineString(xyg(w['geometry'])) for w in e['members'] if (w.get('role') or 'outer')==ro and len(w.get('geometry') or [])>1])))
            o=f('outer')
            if o:
                p=unary_union(o); i=f('inner'); yield e,(p.difference(unary_union(i)) if i else p)
