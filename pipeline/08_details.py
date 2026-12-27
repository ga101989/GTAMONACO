"""Arbres, bateaux, piscines, pontons, photos aeriennes, batiments empaquetes, index des lieux."""
import json, os, pickle, glob, collections, re
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import mapbox_earcut as ec
from skimage.measure import regionprops, label
from common import *; from meshio import Meshes
mnt,mns,g=[np.load(f'{RAW}/{k}.npy') for k in('g_mnt','g_mns','g_flat')]; land=np.load(f'{RAW}/g_land.npy'); road=np.load(f'{RAW}/g_road.npy'); O=np.load(f'{RAW}/ortho04.npy')
bs=pickle.load(open(f'{RAW}/bld.pkl','rb'))
import place; bp=[shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]+place.neufs(); bm=raster(bp)|raster([p for e,p in osm_polys(osm('bld'),lambda t:'building' in t)])
mare=shapely.Polygon(np.column_stack(ll2xy([7.4298,7.4318,7.4352,7.4362,7.4345,7.4312,7.4303,7.4300],[43.7438,43.7443,43.7432,43.7415,43.7393,43.7385,43.7397,43.7418]))); mm=raster([mare])
# ---------- arbres
chm=np.where(land&~nd.binary_dilation(bm,iterations=2)&~mm,mns-mnt,0); chm[chm>32]=0
r04=np.clip((np.arange(H)*R/.4).astype(int),0,O.shape[0]-1); c04=np.clip((np.arange(W)*R/.4).astype(int),0,O.shape[1]-1); C=nd.uniform_filter(O.astype('f4'),(3,3,1))[r04][:,c04]
veg=(C[...,1]>C[...,0]*.97)&(C[...,1]>C[...,2]*1.0)&(C.sum(2)<470); chm[~nd.binary_dilation(veg,iterations=1)]=0
s=nd.gaussian_filter(chm,1.1); pk=np.zeros_like(land)
for lo,hi_,k in((2.2,5,7),(5,10,11),(10,33,15)): pk|=(s==nd.maximum_filter(s,k))&(chm>lo)&(chm<=hi_)
r,c=np.where(pk); h=chm[r,c]; o=np.argsort(-h); r,c,h=r[o],c[o],h[o]
T=cKDTree(np.c_[r,c]); ok=np.ones(len(r),bool)
for i,j in sorted(T.query_pairs(3.4)): ok[j]=False
r,c,h=r[ok],c[ok],h[ok]; d,_=cKDTree(np.c_[r,c]).query(np.c_[r,c],k=4); rad=np.clip(d[:,1:].mean(1)*R*.62,.22*h,.55*h).clip(.9,7.5)
x=X0+(c+.5)*R; y=Y1-(r+.5)*R; col=C[r,c]; base=mnt[r,c]
ot=[e for e in osm('nodes') if e['tags'].get('natural')=='tree']; print('arbres OSM',collections.Counter((e['tags'].get('genus') or e['tags'].get('species') or e['tags'].get('taxon') or e['tags'].get('leaf_type') or '?') for e in ot).most_common(8))
oxy=np.column_stack(ll2xy([e['lon'] for e in ot],[e['lat'] for e in ot])); palm=np.array([any(k in json.dumps(e['tags']).lower() for k in('palm','phoenix','washingtonia','arecaceae')) for e in ot]); TT=cKDTree(np.c_[x,y])
kind=np.where(h>9,1,0); rng=np.random.default_rng(4); kind=np.where((kind==1)&(rng.random(len(h))<.5),2,kind)     # 0 boule,1 pin parasol,2 feuillu haut,3 palmier
dd,j=TT.query(oxy); hit=dd<3; kind[j[hit&palm]]=3
add=~hit&(oxy[:,0]>X0+5)&(oxy[:,0]<X1-5)&(oxy[:,1]>Y0+5)&(oxy[:,1]<Y1-5); add&=~sample(mm.astype('f4'),oxy[:,0],oxy[:,1]).astype(bool)|True
A=oxy[add]; pa=palm[add]; x=np.r_[x,A[:,0]]; y=np.r_[y,A[:,1]]; base=np.r_[base,sample(g,A[:,0],A[:,1])]; h=np.r_[h,np.where(pa,7,5.)]; rad=np.r_[rad,np.full(len(A),2.)]; kind=np.r_[kind,np.where(pa,3,2)]; col=np.r_[col,np.tile([70,88,55],(len(A),1))]
_V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; _q=np.concatenate([w['q'] for w in _V if not w['deep'].all()]); _h=np.concatenate([w['h'] for w in _V if not w['deep'].all()]); _d,_j=cKDTree(_q[:,:2]).query(np.c_[x,y],k=40); cl=np.where(np.abs(_q[_j,2]-base[:,None])<3,_d-_h[_j],9.).min(1)      # distance au bord de chaussee
rad=np.minimum(rad,np.maximum(.5,cl+.3+np.clip(.32*h-2.2,0,9)))      # la couronne basse ne deborde pas sur la voie
import place; dep=place.dedans(x,y,2.)|place.degage(x-OX,OY-y,1.5)|place.dans_mont(x-OX,OY-y,1.) # palmiers de la place du Casino : app/casino.js
onroad=dep|(sample(road.astype('f4'),x,y)>.5)|(cl<.35); big=~onroad; x,y,base,h,rad,kind,col=[q[big] for q in(x,y,base,h,rad,kind,col)]
_a=place.arbres_mont(); x,y,base,h,rad,kind=[np.r_[a,b] for a,b in zip((x,y,base,h,rad,kind),_a)]; col=np.r_[col,_a[6]]
_a=place.arbres_jardins(np.load(f'{RAW}/g_ter.npy')); x,y,base,h,rad,kind=[np.r_[a,b] for a,b in zip((x,y,base,h,rad,kind),_a)]; col=np.r_[col,_a[6]]
q=np.c_[x-OX,base-.15,OY-y,h,rad,kind,(np.clip(col,0,255).astype(int)*[65536,256,1]).sum(1)].astype('f4'); key=((x-X0)//200).astype(int)*100+((y-Y0)//200).astype(int); o=np.argsort(key,kind='stable'); q=q[o]; key=key[o]; u,st,ct=np.unique(key,return_index=True,return_counts=True)
q.tofile(f'{OUT}/trees.bin'); q.tofile(f'{RAW}/arbres_brut.f4'); json.dump([[int(a),int(b),int(c_)] for a,b,c_ in zip(u,st,ct)],open(f'{OUT}/trees.json','w')); print('arbres',len(q),collections.Counter(kind.tolist()))
# ---------- pontons + bateaux
M=Meshes(); pier=[]
for e in osm('misc'):
    t=e.get('tags',{}); 
    if t.get('man_made') in('pier','breakwater') and e['type']=='way':
        l=xyg(e['geometry']); p=Polygon(l) if e['geometry'][0]==e['geometry'][-1] and len(l)>3 else LineString(l).buffer((float(re.findall(r'[\d.]+',t.get('width','2.4'))[0]))/2,cap_style='flat'); p=p.buffer(0); 
        if p.is_valid and not p.is_empty: pier.append(p)
def prism(mat,p,z0,z1,zf=None):
    for a in getattr(p,'geoms',[p]):
        if a.geom_type!='Polygon' or a.area<.5: continue
        a=shapely.geometry.polygon.orient(a.simplify(.1)); rs=[np.array(k.coords)[:-1,:2] for k in [a.exterior]+list(a.interiors)]; v=np.concatenate(rs); T=ec.triangulate_float64(v,np.cumsum([len(k) for k in rs]).astype('u4')).reshape(-1,3); t=v[T]; s_=(t[:,1,0]-t[:,0,0])*(t[:,2,1]-t[:,0,1])-(t[:,2,0]-t[:,0,0])*(t[:,1,1]-t[:,0,1]); t[s_<0]=t[s_<0][:,::-1]
        f=(lambda q:np.full(len(q),z1)) if zf is None else zf; M.tris(mat,np.dstack([t,f(t.reshape(-1,2)).reshape(t.shape[:2])]),n=(0,0,1))
        if z0 is None: continue
        for k in rs:
            b=np.roll(k,-1,0); L=np.hypot(*(b-k).T); o=np.zeros(len(k)); M.quads('concrete',np.c_[k,o+z0],np.c_[b,o+z0],np.c_[b,o+z1],np.c_[k,o+z1],np.c_[o,o],np.c_[L,o],np.c_[L,o+1],np.c_[o,o+1])
pu=unary_union(pier); prism('deck',pu.difference(unary_union(pickle.load(open(f'{RAW}/land.pkl','rb')))),-.6,1.0)
fpm=nd.binary_dilation(raster([pu]),iterations=1); w=~land&~nd.binary_dilation(bm,iterations=1)&~fpm&(mns>1.15)&(mns<45)&(nd.distance_transform_edt(~land)<700); w=nd.binary_opening(w,np.ones((2,2)))
B=[]
def boat(xs,ys,z):
    p=np.c_[xs,ys]; c=p.mean(0); u,s_,v=np.linalg.svd(p-c,full_matrices=False); a=(p-c)@v.T; lo,hi_=np.percentile(a,1,0),np.percentile(a,99,0); L,Wd=hi_-lo+.4; c=c+((lo+hi_)/2)@v; return c,L,Wd,v[0],np.percentile(z,75)
lb=label(w,connectivity=1)
for rp in regionprops(lb,intensity_image=mns):
    if rp.area<22: continue
    rr,cc=rp.coords.T; xs,ys=X0+(cc+.5)*R,Y1-(rr+.5)*R; c_,L,Wd,ax,z=boat(xs,ys,mns[rr,cc])
    n=1
    if Wd>max(3.2,L*.42): n=max(1,int(round(L/max(3.6,Wd*.26))))      # rangee de bateaux accoles : decoupe suivant la rangee
    if n<=1: B.append((c_,L,Wd,ax,z)); continue
    t=(np.c_[xs,ys]-c_)@ax; ed=np.linspace(t.min(),t.max()+.01,n+1); nx=np.array([-ax[1],ax[0]])
    for a,b in zip(ed,ed[1:]):
        m=(t>=a)&(t<b)
        if m.sum()<16: continue
        s_=(np.c_[xs,ys][m]-c_)@nx; B.append((c_+ax*(a+b)/2+nx*(s_.max()+s_.min())/2,s_.max()-s_.min(),(b-a)*.86,nx,np.percentile(mns[rr,cc][m],75)))
B=[b for b in B if 4<b[1]<150 and b[2]>1.3]; json.dump([[round(float(v),2) for v in(c_[0]-OX,OY-c_[1],L,min(Wd,L*.36),np.arctan2(a[1],a[0]),z)] for c_,L,Wd,a,z in B],open(f'{OUT}/boats.json','w')); print('bateaux',len(B),'longueurs',np.percentile([b[1] for b in B],[10,50,90,100]))
# ---------- piscines, terrains
n=0
for e,p in osm_polys(osm('misc'),lambda t:t.get('leisure')=='swimming_pool'):
    p=p.intersection(shapely.box(X0+5,Y0+5,X1-5,Y1-5))
    if p.is_empty: continue
    c=p.representative_point(); zg,zs=sample(mnt,[c.x],[c.y])[0],sample(mns,[c.x],[c.y])[0]; ex=shapely.get_coordinates(getattr(p,'exterior',p.convex_hull.exterior)); z=float(np.median(sample(mns,*ex.T))) if zs-zg>2.5 else float(np.median(sample(g,*ex.T)))
    prism('pool',p,None,z+.1); n+=1
# ---------- murs de quai
import pickle as pk
nq_=0
for lp in pk.load(open(f'{RAW}/land.pkl','rb')):
    fr=shapely.box(X0+8,Y0+8,X1-8,Y1-8); lp=shapely.geometry.polygon.orient(lp)
    for rg in [lp.exterior]+list(lp.interiors):
        s=np.arange(0,rg.length,1.5); a=shapely.get_coordinates(shapely.line_interpolate_point(rg,s)); b=np.roll(a,-1,0); t=b-a; L_=np.maximum(np.hypot(*t.T),1e-6); t/=L_[:,None]; n_=np.c_[t[:,1],-t[:,0]]    # vers la mer
        zi=np.array([sample(g,*(a-n_*d).T) for d in(1.3,2.2,3.4)]); tp=np.median(zi,0); ok=(tp>.75)&(tp<9)&(np.ptp(zi,axis=0)<.55)&shapely.contains_xy(fr,a[:,0],a[:,1]); ok=nd.binary_opening(ok,np.ones(5)); tp=nd.median_filter(tp,9,mode='wrap'); k=ok&np.roll(ok,-1)&(L_<2.2)
        if not k.any(): continue
        o=a+n_*.55; i_=a-n_*1.25; f=lambda p,z:np.c_[p,np.broadcast_to(z,(len(p),))]; z0,z1=tp+.05,np.roll(tp,-1)+.05; o2,i2=np.roll(o,-1,0),np.roll(i_,-1,0); u=s
        M.quads('stone',f(o,-3.)[k],f(o2,-3.)[k],f(o2,z1)[k],f(o,z0)[k],np.c_[u,u*0-3][k],np.c_[u+1.5,u*0-3][k],np.c_[u+1.5,z1][k],np.c_[u,z0][k]); M.quads('kerb',f(i_,z0)[k],f(o,z0)[k],f(o2,z1)[k],f(i2,z1)[k],n=(0,0,1)); nq_+=int(k.sum()*1.5)
print('quais m',nq_); print('piscines',n); __import__('degage').deux(M); M.write('props')
# ---------- batiments : empaquetage
buf=[];off=0
def put(a):
    global off
    b=a.tobytes(); b+=b'\0'*(-len(b)%4); buf.append(b); o=off; off+=len(b); return o
sc=lambda p:np.stack([p[...,0]-OX,p[...,2],OY-p[...,1]],-1).astype('f4')
def nq(n,k): q=np.zeros((len(n),4),'i1'); q[:,:3]=np.round(np.stack([n[:,0],n[:,2],-n[:,1]],1)*127); return np.repeat(q,k,0)
W_=collections.defaultdict(list); RR=collections.defaultdict(list); BB=collections.defaultdict(list); meta=[]
for i,b in enumerate(bs):
    p=b['P'].mean((0,1)); W_[int((p[0]-X0)//400)*100+int((p[1]-Y0)//400)].append((i,b)); meta.append({**b['meta'],'x':round(float(p[0]-OX),1),'y':round(float(OY-p[1]),1)})
    for t in np.unique(b['RT']): RR[int(t)].append((i,b,b['RT']==t))
idx=dict(walls=[],roofs=[],balc=[])
for k,L in W_.items():
    P=np.concatenate([b['P'] for _,b in L]); n=len(P); N=np.concatenate([b['N'] for _,b in L]); at=np.concatenate([b['A'] for _,b in L]); co=np.concatenate([np.c_[b['C'],np.full(len(b['C']),255)] for _,b in L]); ids=np.concatenate([np.full(len(b['P'])*4,i) for i,b in L])
    I=(np.arange(n)[:,None]*4+np.array([0,1,2,0,2,3])).astype('u4')
    idx['walls'].append(dict(n=n*4,i=I.size,p=put(sc(P).reshape(-1,3)),nr=put(nq(N,4)),u=put(np.concatenate([b['U'] for _,b in L]).reshape(-1,2).astype('f4')),a=put(np.repeat(at,4,0).astype('u1')),c=put(np.repeat(co,4,0).astype('u1')),d=put(ids.astype('f4')),ix=put(I)))
for k,L in RR.items():
    P=np.concatenate([b['RP'][m] for _,b,m in L]); idx['roofs'].append(dict(t=k,n=len(P)*3,p=put(sc(P).reshape(-1,3)),nr=put(nq(np.concatenate([b['RN'][m] for _,b,m in L]),3)),u=put(np.concatenate([b['RU'][m] for _,b,m in L]).reshape(-1,2).astype('f4')),c=put(np.repeat(np.concatenate([b['RC'][m] for _,b,m in L]),3,0).astype('u1')),d=put(np.concatenate([np.full(int(m.sum())*3,i) for i,b,m in L]).astype('f4'))))
MB=Meshes()
for i,b in enumerate(bs):
    if not b['balc']: continue
    gl=i%3; dp=1.25+.15*(i%3)
    for xa,ya,xb,yb,nx,ny,z0,z1,L,op in b['balc']:
        t=np.array([xb-xa,yb-ya])/L; f=np.arange(1,int((z1-b['g']-1.8)/b['fh'])+1); z=b['g']+f*b['fh']; z=z[(z>max(z0,op)+1.5)]
        if not len(z): continue
        c=np.array([(xa+xb)/2+nx*dp/2,(ya+yb)/2+ny*dp/2]); k=len(z); hx=L/2-.25; C_=np.tile(c,(k,1)); MB.box('balcony',C_,t,None,hx,dp/2,z-.2,z)
        m='balglass' if gl else 'balcony'; MB.box(m,C_+np.array([nx,ny])*(dp/2-.04),t,None,hx,.03,z,z+1.02)
        for s_ in(1,-1): MB.box(m,C_+t*s_*(hx-.03),t,None,.03,dp/2,z,z+1.02)
__import__('degage').deux(MB); MB.write('balconies')
open(f'{OUT}/buildings.bin','wb').write(b''.join(buf)); json.dump(idx,open(f'{OUT}/buildings.json','w'),separators=(',',':')); json.dump(meta,open(f'{OUT}/bmeta.json','w'),separators=(',',':'),ensure_ascii=False); print('batiments Mo',off/1e6)
