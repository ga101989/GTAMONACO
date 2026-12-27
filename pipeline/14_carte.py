"""Plan 2D du jeu (mini-carte et carte du menu Pause) et grille d'occultation.
carte.json : cote, espaces verts, plages, piscines, voies ferrees et emprises des batiments tels qu'ils sont affiches en 3D (decimetres, origine de la scene).
occ.bin    : pour chaque maille de 2 m, hauteur en dessous de laquelle rien ne se voit au travers (sol, ou egout du toit si la maille est
             entierement batie et sans voie dessous) ; le jeu s'en sert pour ne pas dessiner ce que les immeubles et les collines cachent."""
from common import *
import pickle
from shapely.geometry import box
from shapely import make_valid
cadre=box(X0,Y0,X1,Y1)
def anneaux(p,tol,amin):
    o=[]
    for g in getattr(p,'geoms',[p]):
        if g.geom_type!='Polygon' or g.area<amin: continue
        g=g.simplify(tol)
        for g in getattr(g,'geoms',[g]):
            if g.is_empty: continue
            o.append([np.round(np.c_[np.array(q.coords)[:-1,0]-OX,OY-np.array(q.coords)[:-1,1]]*10).astype(int).ravel().tolist() for q in [g.exterior,*[i for i in g.interiors if Polygon(i).area>amin]]])
    return o
def fusion(L): return make_valid(unary_union([make_valid(p) for p in L])).intersection(cadre)
bld=pickle.load(open(f'{RAW}/bld.pkl','rb')); emp=[]; bas=[]
for b in bld:
    T=np.asarray(b['RP'])[:,:,:2]; T=shapely.polygons(T); T=T[shapely.is_valid(T)&(shapely.area(T)>1e-3)]
    p=shapely.union_all(shapely.buffer(T,.03)).buffer(-.03) if len(T) else Polygon(); emp.append(p); bas.append(float(b['g'])+float(b['hb']))
print('emprises',len(emp),'surface (ha)',round(sum(p.area for p in emp)/1e4,1))
el=osm('misc'); poly=lambda t: [p for e,p in osm_polys(el,t)]
P=lambda n:[make_valid(shape(f['geometry'])) for f in bd(n)]
land=fusion(pickle.load(open(f'{RAW}/land.pkl','rb')))
vert=fusion(P('zone_de_vegetation')+poly(lambda t:t.get('natural') in('wood','scrub','heath') or t.get('landuse') in('grass','flowerbed','forest','cemetery') or t.get('leisure') in('garden','park','golf_course'))).buffer(1.2).buffer(-1.2)
C=dict(terre=anneaux(land,.6,20),vert=anneaux(vert.intersection(land),1.2,60),sable=anneaux(fusion(poly(lambda t:t.get('natural')=='beach')),.8,30),
 sport=anneaux(fusion(poly(lambda t:t.get('leisure') in('pitch','track'))),.5,60),eau=anneaux(fusion(poly(lambda t:t.get('leisure')=='swimming_pool')),.3,20),
 bati=[a for p in emp for a in anneaux(p,.35,8)])
rail=[]
for f in bd('troncon_de_voie_ferree'):
    g=shapely.force_2d(shape(f['geometry'])).intersection(cadre)
    for l in getattr(g,'geoms',[g]):
        if l.geom_type=='LineString' and len(l.coords)>1: q=np.array(l.simplify(.8).coords); rail.append(np.round(np.c_[q[:,0]-OX,OY-q[:,1]]*10).astype(int).ravel().tolist())
C['rail']=rail; json.dump(C,open(f'{OUT}/carte.json','w'),separators=(',',':')); print({k:len(v) for k,v in C.items()},'Mo',round(os.path.getsize(f'{OUT}/carte.json')/1e6,2))
# ---------- occultation
g=np.load(f'{RAW}/g_ter.npy').astype('f4'); road=np.load(f'{RAW}/g_road.npy').astype(bool); hole=np.load(f'{RAW}/g_hole.npy'); from scipy.ndimage import binary_dilation
g[hole]=-50; toit=np.full((H,W),-50,'f4')
for p,h in sorted(zip(emp,bas),key=lambda a:a[1]):
    p=p.buffer(-.5)
    if not p.is_empty: r0=max(0,int((Y1-p.bounds[3])/R)-1); r1=min(H,int((Y1-p.bounds[1])/R)+2); c0=max(0,int((p.bounds[0]-X0)/R)-1); c1=min(W,int((p.bounds[2]-X0)/R)+2)
    else: continue
    if r1<=r0 or c1<=c0: continue
    y=Y1-(np.arange(r0,r1)+.5)*R; x=X0+(np.arange(c0,c1)+.5)*R; m=shapely.contains_xy(p,*np.meshgrid(x,y)); toit[r0:r1,c0:c1][m]=h
toit[binary_dilation(road,iterations=3)]=-50; s=np.maximum(g,toit); q=4; m=s[:H//q*q,:W//q*q].reshape(H//q,q,W//q,q).min((1,3))-.4
np.clip(np.round((m+50)*50),0,65535).astype('<u2').tofile(f'{OUT}/occ.bin'); print('occultation',m.shape,'mailles baties %.1f %%'%(100*(m>g[:H//q*q,:W//q*q].reshape(H//q,q,W//q,q).min((1,3))+1).mean()))
