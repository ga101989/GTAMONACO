"""Surface de roulement unique : en tout point, l'altitude est la moyenne des chaussees qui passent la (meme niveau),
ponderee par la proximite de leur axe. Continue partout : aucune marche aux carrefours. Meme formule dans app/traffic.js (ground)."""
import numpy as np, numba as nb
from config import *
C=8.; NX=int((X1-X0)/C)+1; NY=int((Y1-Y0)/C)+1; PAD=1.2
@nb.njit(cache=True)
def _grid(x0,x1,y0,y1):
    c=np.zeros(NX*NY+1,np.int64)
    for i in range(len(x0)):
        for a in range(x0[i],x1[i]+1):
            for b in range(y0[i],y1[i]+1): c[a*NY+b+1]+=1
    c=np.cumsum(c); o=np.empty(c[-1],np.int32); f=c.copy()
    for i in range(len(x0)):
        for a in range(x0[i],x1[i]+1):
            for b in range(y0[i],y1[i]+1): o[f[a*NY+b]]=i; f[a*NY+b]+=1
    return c,o
@nb.njit(parallel=True,cache=True)
def _q(P,A,B,TA,TB,E,h,w,c,o):
    """projection sur chaque voie : abscisse interpolee entre les normales des deux sommets, donc continue dans les courbes"""
    R=np.empty(len(P))
    for i in nb.prange(len(P)):
        x,y,z=P[i,0],P[i,1],P[i,2]; a=min(max(int((x-X0)/C),0),NX-1); b=min(max(int((y-Y0)/C),0),NY-1); n=0; id_=np.empty(40,np.int32); f_=np.empty(40); d_=np.empty(40); z_=np.empty(40); h_=np.empty(40)
        for m in range(c[a*NY+b],c[a*NY+b+1]):
            j=o[m]; p=(x-A[j,0])*TA[j,0]+(y-A[j,1])*TA[j,1]; q=(x-B[j,0])*TB[j,0]+(y-B[j,1])*TB[j,1]
            if p<0 and not E[j]&1: continue
            if q>0 and not E[j]&2: continue
            t=0. if p<=0 else 1. if q>=0 else p/(p-q); d=np.hypot(x-A[j,0]-(B[j,0]-A[j,0])*t,y-A[j,1]-(B[j,1]-A[j,1])*t); hh=h[j,0]+(h[j,1]-h[j,0])*t
            if d>hh+PAD: continue
            ov=-p if p<0 else q if q>0 else 0.; sl=(B[j,2]-A[j,2])/max(.3,np.hypot(B[j,0]-A[j,0],B[j,1]-A[j,1])); zz=A[j,2]+(B[j,2]-A[j,2])*t+(-sl*ov if p<0 else sl*ov); ov=max(.02,1-ov/(hh+PAD))      # au-dela du bout : pente prolongee, poids decroissant
            if abs(zz-z)>2.2: continue
            k=-1
            for q_ in range(n):
                if id_[q_]==w[j]: k=q_
            if k<0:
                if n>=40: continue
                k=n; n+=1; id_[k]=w[j]; d_[k]=1e9
            if d<d_[k]: d_[k]=d; z_[k]=zz; h_[k]=hh; f_[k]=ov*ov
        s=0.; v=0.
        for k in range(n):
            u=1-d_[k]/(h_[k]+PAD); g=min(1.,max(0.,(2.2-abs(z_[k]-z))/1.2)); u=u*u*g*g*(3-2*g)*f_[k]; s+=u; v+=u*z_[k]
        R[i]=v/s if s>1e-12 else z
    return R
class Surface:
    def __init__(s,V):
        s.A=np.concatenate([w['q'][:-1] for w in V]); s.B=np.concatenate([w['q'][1:] for w in V]); s.h=np.concatenate([np.c_[w['h'][:-1],w['h'][1:]] for w in V]); s.TA=np.concatenate([w['tg'][:-1] for w in V]); s.TB=np.concatenate([w['tg'][1:] for w in V])
        s.E=np.concatenate([(np.arange(len(w['q'])-1)==0)*1+(np.arange(len(w['q'])-1)==len(w['q'])-2)*2 for w in V]); s.w=np.concatenate([np.full(len(w['q'])-1,i) for i,w in enumerate(V)]).astype('i4')
        r=s.h.max(1)+PAD+1; f=lambda v,o,n:np.clip(((v-o)/C).astype(int),0,n-1); s.c,s.o=_grid(f(np.minimum(s.A[:,0],s.B[:,0])-r,X0,NX),f(np.maximum(s.A[:,0],s.B[:,0])+r,X0,NX),f(np.minimum(s.A[:,1],s.B[:,1])-r,Y0,NY),f(np.maximum(s.A[:,1],s.B[:,1])+r,Y0,NY))
    def z(s,P): return _q(np.ascontiguousarray(P,'f8'),s.A,s.B,s.TA,s.TB,s.E,s.h,s.w,s.c,s.o) if len(P) else np.zeros(0)
