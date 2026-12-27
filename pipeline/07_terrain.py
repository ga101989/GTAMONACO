"""Terrain : maillage adaptatif RTIN (erreur bornee) par dalle de 200 m + fond lointain."""
import json, numba as nb
from scipy.ndimage import map_coordinates, binary_erosion, binary_dilation, maximum_filter
from common import *
g=np.load(f'{RAW}/g_flat.npy'); hole=np.load(f'{RAW}/g_hole.npy'); land=np.load(f'{RAW}/g_land.npy'); mod=np.load(f'{RAW}/g_mod.npy')
bm=binary_erosion(raster([shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]),iterations=3)
N=256
# Sous un immeuble encastre dans la pente, le sol LiDAR interpole remonte et percerait la facade : on le ramene au niveau du pied de facade le plus proche.
from scipy import ndimage as nd
fp=raster([shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]); lb,nl=nd.label(fp)
haut=nd.mean((np.load(f'{RAW}/g_mns.npy')-g>2).astype('f4'),lb,np.arange(nl+1)); haut[0]=0; fp&=haut[lb]>.5
_i=nd.distance_transform_edt(fp,return_distances=False,return_indices=True); pied=g[_i[0],_i[1]]; from scipy.spatial import cKDTree
import pickle
_tq=np.concatenate([w['q'][w['deep']][::2] for w in pickle.load(open(f'{RAW}/veh.pkl','rb'))['V'] if w['tun']]); tunl=np.zeros((H,W),bool); _r,_c=rc(*_tq[:,:2].T); tunl[np.round(_r).astype(int).clip(0,H-1),np.round(_c).astype(int).clip(0,W-1)]=True; tunl=nd.distance_transform_edt(~tunl)*R<9
bas=fp&~hole&~tunl&(g>pied)

print('sol abaisse sous les immeubles (ha)',round(float((bas&(g-pied>.3)).sum())*R*R/1e4,1)); g=np.where(bas,pied,g).astype(g.dtype); del lb,_i,pied,bas,fp; import place; place.nettoie(); place.montagne(g); LAV_=place.lavages(g); place.jardins(g); bm&=~place.mont(2.); np.save(f'{RAW}/g_ter.npy',g)
@nb.njit(cache=True)
def errs(t,wt):
    n=N+1; E=np.zeros((n,n),np.float32); T=N*N*2-2; P=T-N*N
    for i in range(T-1,-1,-1):
        d=i+2;ax=ay=bx=by=cx=cy=0
        if d&1: bx=by=cx=N
        else: ax=ay=cy=N
        while (d>>1)>1:
            d>>=1; mx=(ax+bx)>>1;my=(ay+by)>>1
            if d&1: bx,by=ax,ay;ax,ay=cx,cy
            else: ax,ay=bx,by;bx,by=cx,cy
            cx,cy=mx,my
        mx=(ax+bx)>>1;my=(ay+by)>>1; e=abs((t[ay,ax]+t[by,bx])/2-t[my,mx])*wt[my,mx]
        if e>E[my,mx]:E[my,mx]=e
        if i<P:
            lx=(ax+cx)>>1;ly=(ay+cy)>>1;rx=(bx+cx)>>1;ry=(by+cy)>>1; E[my,mx]=max(E[my,mx],E[ly,lx],E[ry,rx])
    return E
@nb.njit(cache=True)
def tris(E,mx_):
    out=np.empty((N*N*2,6),np.int32); k=0; st=np.empty((80,6),np.int32); st[0]=np.array([0,0,N,N,N,0]); st[1]=np.array([N,N,0,0,0,N]); s=2
    while s>0:
        s-=1; ax,ay,bx,by,cx,cy=st[s]; mx=(ax+bx)>>1;my=(ay+by)>>1
        if abs(ax-cx)+abs(ay-cy)>1 and E[my,mx]>mx_:
            st[s]=np.array([cx,cy,ax,ay,mx,my]); st[s+1]=np.array([bx,by,cx,cy,mx,my]); s+=2
        else: out[k]=np.array([ax,ay,bx,by,cx,cy]); k+=1
    return out[:k]
import degage; degage.tunnels(dz=.28); KQ_=degage._G['k']
def mesh(t,wt,thr,sk,drop=None):
    T=tris(errs(t.astype('f4'),wt.astype('f4')),thr); v=T.reshape(-1,3,2)
    if drop is not None: v=v[~drop[v[...,1],v[...,0]].any(1)]
    if not len(v): return None
    k=v[...,1]*(N+1)+v[...,0]; u,inv=np.unique(k,return_inverse=True); I=inv.reshape(-1,3); gx,gy=u%(N+1),u//(N+1); z=t[gy,gx]
    # jupes
    X=[gx],[gy],[z]; J=[I]; base=len(u)
    for e in(gx==0,gx==N,gy==0,gy==N):
        q=np.where(e)[0]; q=q[np.argsort((gx+gy)[q])]
        if len(q)<2: continue
        X[0].append(gx[q]);X[1].append(gy[q]);X[2].append(z[q]-sk); n=len(q); a,b=q[:-1],q[1:]; c,d=base+np.arange(n-1),base+np.arange(1,n); J+=[np.c_[a,c,b],np.c_[b,c,d],np.c_[a,b,c],np.c_[b,d,c]]; base+=n
    return np.concatenate(X[0]),np.concatenate(X[1]),np.concatenate(X[2]),np.concatenate(J)
import collections; cnt=collections.Counter()
buf=[];idx=[];off=0
def put(a):
    global off
    b=a.tobytes(); b+=b'\0'*(-len(b)%4); buf.append(b); o=off; off+=len(b); return o
gyx=np.gradient(g,R); nrm=np.dstack([-gyx[1],np.ones_like(g),-gyx[0]]); del gyx
from scipy.ndimage import minimum_filter,distance_transform_edt
c4=g[::4,::4]; rel=np.kron(maximum_filter(c4,15)-minimum_filter(c4,15),np.ones((4,4),'f4')); man=((distance_transform_edt(~(bm|np.load(f'{RAW}/g_road.npy')))*R<9)&(rel<24)).astype('u1')*255; del rel; man[(np.load(f'{RAW}/g_abord.npy')==1)|place.mont(1.5)]=0      # jardins : pas de parement de pierre sur les pentes
nearhole=binary_dilation(hole,iterations=3); tot=0
wt=np.where(mod,3.2,np.where(land,1.,.05)).astype('f4'); wt[bm]=.04; 
hi=maximum_filter(np.load(f'{RAW}/g_road.npy')[::4,::4],25); wt=np.where(np.kron(hi,np.ones((4,4),bool))|~land,wt,wt*.42).astype('f4'); wt[nearhole]=1e5
u=np.linspace(0,200,N+1); DAL_=shapely.union_all([shapely.Polygon([(a+OX,OY-b) for a,b in q]).buffer(0) for q in json.load(open(f'{OUT}/place.json'))['contours']]); DAL_=shapely.union_all([DAL_,LAV_,place.station()]); shapely.prepare(DAL_)
for ix in range((X1-X0)//200):
    for iy in range((Y1-Y0)//200):
        ax,ay=X0+ix*200,Y0+iy*200; gx,gy=np.meshgrid(ax+u,ay+200-u); t=sample(g,gx,gy); r,c=rc(gx,gy); rr=np.clip(np.round(r).astype(int),0,H-1); cc=np.clip(np.round(c).astype(int),0,W-1)
        if t.max()<-8 : # pleine mer
            pass
        w_=wt[rr,cc]; w_=np.where(w_>1e4,np.where(np.ones_like(t)>0,w_,0),w_); tt=t+np.where(w_>1e4,np.random.default_rng(1).random(t.shape)*1e-3,0)
        rec=dict(x=ix,y=iy,land=int(land[rr,cc].any())); idx.append(rec)
        for lod,thr,sk in(('h',.17,2.5),('lo',1.1,5)):
          m=mesh(tt,w_ if lod=='h' else np.minimum(w_,2.),thr,sk)
          x,y,z,I=m; nn=nrm[rr[y,x],cc[y,x]]; nn=nn/np.linalg.norm(nn,axis=1,keepdims=True); nq=np.zeros((len(x),4),'i1'); ma=man[rr[y,x],cc[y,x]]
          E_=np.c_[ax+u[x],ay+200-u[y],z]; _d=shapely.contains_xy(DAL_,E_[:,0],E_[:,1])      # sous les dalles du Casino, le terrain passe plus bas pour ne pas les percer
          if _d.any(): E_[_d,2]-=np.minimum(.35,shapely.distance(shapely.points(E_[_d,:2]),DAL_.boundary)*.5)
          if KQ_.query([ax+100,ay+100])[0]<160:      # terrain decoupe au volume exact des tunnels
              Tt=E_[I]; c_=Tt.mean(1); r_=np.hypot(*(Tt[...,:2]-c_[:,None,:2]).transpose(2,0,1)).max(1); ca=np.where(KQ_.query(c_[:,:2])[0]<r_+10)[0]; to=ca[degage._touche(Tt[ca],.25)] if len(ca) else ca
              if len(to):
                  P_,(N_,M_),_=degage.decoupe(Tt[to],[nn[I[to]],ma[I[to]][...,None].astype(float)],.25); I=np.delete(I,to,0); b_=len(E_); E_=np.concatenate([E_,P_.reshape(-1,3)]); nn=np.concatenate([nn,N_.reshape(-1,3)]); ma=np.r_[ma,M_.reshape(-1).astype('u1')]; I=np.concatenate([I,b_+np.arange(len(P_)*3).reshape(-1,3)]); cnt['decoupe '+lod]+=len(to)
          x=E_[:,0]; nq=np.zeros((len(x),4),'i1'); nq[:,:3]=np.round(nn*127)
          p=np.c_[E_[:,0]-OX,E_[:,2],OY-E_[:,1]].astype('f4'); big=len(x)>65535; I=I.astype('u4' if big else 'u2')
          rec[lod]=dict(n=len(x),i=I.size,b=int(big),p=put(p),nr=put(nq),mn=put(np.repeat(ma[:,None],4,1)),ix=put(I)); cnt[lod]+=len(I); tot+=len(I)
print(cnt); print('dalles',len(idx),'triangles',tot)
far=np.load(f'{RAW}/g_far.npy'); F=[]
gf=np.gradient(far,10.); 
for ix in range(4):
    for iy in range(4):
        ax,ay=FX0+ix*4000,FY0+iy*4000; v=np.linspace(0,4000,N+1); gx,gy=np.meshgrid(ax+v,ay+4000-v); rr=(FY1-gy)/10-.5; cc=(gx-FX0)/10-.5; f=lambda A:map_coordinates(A,[rr,cc],order=1,mode='nearest')
        t=f(far); ins=(gx>X0+10)&(gx<X1-10)&(gy>Y0+10)&(gy<Y1-10); t=np.where(t<.3,-25,t); t=t-np.where((gx>X0-60)&(gx<X1+60)&(gy>Y0-60)&(gy<Y1+60),1.5,0)
        wf=np.where((np.abs(gx-X0)<40)|(np.abs(gx-X1)<40)|(np.abs(gy-Y0)<40)|(np.abs(gy-Y1)<40),50.,1.); m=mesh(t,wf,2.2,30,ins)
        if m is None: continue
        x,y,z,I=m; nn=np.c_[-f(gf[1])[y,x],np.ones(len(x)),-f(gf[0])[y,x]]; nn/=np.linalg.norm(nn,axis=1,keepdims=True); nq=np.zeros((len(x),4),'i1'); nq[:,:3]=np.round(nn*127)
        F.append(dict(n=len(x),i=I.size,b=1,p=put(np.c_[ax+v[x]-OX,z,OY-(ay+4000-v[y])].astype('f4')),nr=put(nq),ix=put(I.astype('u4')))); tot+=len(I)
open(f'{OUT}/terrain.bin','wb').write(b''.join(buf)); json.dump(dict(tiles=idx,far=F),open(f'{OUT}/terrain.json','w'),separators=(',',':')); print('Mo',off/1e6,'total tri',tot)

q=g[::2,::2]; q=np.minimum(np.minimum(g[::2,::2],g[1::2,::2]),np.minimum(g[::2,1::2],g[1::2,1::2])) if 0 else (g[::2,::2]+g[1::2,::2]+g[::2,1::2]+g[1::2,1::2])/4
np.clip((q+40)*50,0,65535).astype('u2').tofile(f'{OUT}/height1m.bin')
bb=raster([shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]+place.neufs())[1::2,1::2]&~np.load(f'{RAW}/g_road.npy')[1::2,1::2]; bb&=~(place.mont(12.)&~place.mont(-1.))[1::2,1::2]; np.packbits(bb.ravel()).tofile(f'{OUT}/bmask.bin')
