"""Relief : MNT/MNS LiDAR HD 0,5 m -> grilles nettoyees, masque terre/mer, fond lointain."""
import glob, os, tifffile, numpy as np
from scipy import ndimage as nd
from common import *
def mos(n,step,res,b=(X0,Y0,X1,Y1)):
    h=round((b[3]-b[1])/res); w=round((b[2]-b[0])/res); A=np.full((h,w),np.nan,'f4'); k=round(step/res)
    for f in glob.glob(f'{RAW}/{n}/*.tif'):
        x,y=map(int,os.path.basename(f)[:-4].split('_')); a=tifffile.imread(f).astype('f4'); a[a<-50]=np.nan
        r=round((b[3]-y-step)/res); c=round((x-b[0])/res); r0=max(r,0)
        a=a[max(0,-r):,:w-c][:h-r0]; A[r0:r0+a.shape[0],c:c+a.shape[1]]=a
    return A
mnt,mns=mos('mnt',800,.5),mos('mns',800,.5)
rge=np.kron(mos('rge',800,1),np.ones((2,2),'f4'))
m=np.isnan(mnt); mnt[m]=rge[m]; m=np.isnan(mns); mns[m]=mnt[m]
# --- terre / mer : trait de cote OSM (a jour de Mareterra)
coast=[LineString(xyg(e['geometry'])) for e in osm('misc') if e.get('tags',{}).get('natural')=='coastline']
frame=shapely.box(X0-3e3,Y0-3e3,X1+3e3,Y1+3e3)
# le trait depasse l'emprise : polygonisation avec le cadre de telechargement
B=shapely.box(X0+5,Y0+5,X1-5,Y1-5)
u=unary_union([c.intersection(B) for c in coast]+[B.exterior])
faces=list(polygonize(u)); land=[]
z=np.nan_to_num(mnt,nan=-9)
for f in faces:
    # cote terre = a gauche du trait
    v=0
    for c in coast:
        for i in np.linspace(.1,.9,9):
            p=c.interpolate(i,True); q=c.interpolate(min(1,i+.002),True)
            d=np.array([q.x-p.x,q.y-p.y]); n=np.hypot(*d)
            if n==0: continue
            d/=n
            if f.contains(shapely.Point(p.x-d[1],p.y+d[0])): v+=1
            if f.contains(shapely.Point(p.x+d[1],p.y-d[0])): v-=1
    print('face',round(f.area),'vote',v)
    if v>0: land.append(f)
L=raster(land)
b10=round(5/R)+1; L[:b10]=L[b10]; L[-b10:]=L[-b10-1]; L[:,:b10]=L[:,b10:b10+1]; L[:,-b10:]=L[:,-b10-1:-b10]
print('terre %',L.mean())
# combler le MNT terrestre
bad=L&np.isnan(mnt); print('trous terre',bad.sum())
i=nd.distance_transform_edt(np.isnan(mnt),return_distances=False,return_indices=True); mnt=mnt[tuple(i)]; m=np.isnan(mns); mns[m]=mnt[m]
# quai : pas de terrain emerge sous 0.7 m, bord franc
g=mnt.copy(); g[~L]=np.nan
near=L&(nd.distance_transform_edt(L)<5)
mx=nd.maximum_filter(np.where(L,mnt,-9),7)
hard=near&(mx<6); g[hard]=np.maximum(mnt[hard],nd.median_filter(np.where(L,mnt,0),9)[hard])
g[L]=np.maximum(g[L],.35)
# fonds marins : talus doux
dw=nd.distance_transform_edt(~L)*R
g[~L]=-(2.2+np.minimum(dw[~L]*.16,28))

# --- Mareterra : le LiDAR a vu un chantier ; sol lisse
mare=shapely.Polygon(np.column_stack(ll2xy([7.4298,7.4318,7.4352,7.4362,7.4345,7.4312,7.4303,7.4300],[43.7438,43.7443,43.7432,43.7415,43.7393,43.7385,43.7397,43.7418])))
def smooth_mare(g,L):
    m=raster([mare])&L; r,c=np.where(m); a=slice(r.min()-60,r.max()+60),slice(c.min()-60,c.max()+60); q,k=g[a].copy(),m[a]; v=np.clip(q,2.,9.); w=k.astype('f4')
    for s in(9,9): v=nd.gaussian_filter(np.where(k,v,0),s)/np.maximum(nd.gaussian_filter(w,s),1e-3); v=np.where(k,v,0)
    f=np.clip(nd.distance_transform_edt(np.pad(k,1))[1:-1,1:-1]/8,0,1); f=np.where(nd.distance_transform_edt(L[a])<24,1,f); q[k]=(v*f+q*(1-f))[k]; g[a]=q; return g
g=smooth_mare(g,L)
np.save(f'{RAW}/g_mnt.npy',g.astype('f4')); np.save(f'{RAW}/g_mns.npy',mns.astype('f4')); np.save(f'{RAW}/g_land.npy',L)
import pickle; pickle.dump(land,open(f'{RAW}/land.pkl','wb'))
far=mos('far',4000,10,(FX0,FY0,FX1,FY1)); print('far',far.shape,np.nanmin(far),np.nanmax(far)); np.save(f'{RAW}/g_far.npy',np.nan_to_num(far,nan=-30))
from PIL import Image
def shade(a):
    y,x=np.gradient(a,R); s=np.clip(.5+.5*(-x+ y)/np.sqrt(1+x*x+y*y),0,1); return (s*255).astype('u1')
s=(slice(2300,4300),slice(4200,6200)); im=np.stack([shade(g)[s]]*3,-1); im[~L[s]]=(im[~L[s]]*[.3,.5,.9]).astype('u1'); Image.fromarray(im).save(f'{RAW}/../v3.png')
