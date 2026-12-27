"""Lancer de rayons sur les triangles affiches (grille au sol + numba)."""
import json, numpy as np, numba as nb
from config import *
@nb.njit(cache=True)
def grid(x0,x1,y0,y1,near,NX,NY):
    c=np.zeros(NX*NY+1,np.int64)
    for i in range(len(x0)):
        for a in range(x0[i],x1[i]+1):
            for b in range(y0[i],y1[i]+1):
                if near[a,b]: c[a*NY+b+1]+=1
    c=np.cumsum(c); o=np.empty(c[-1],np.int32); f=c.copy()
    for i in range(len(x0)):
        for a in range(x0[i],x1[i]+1):
            for b in range(y0[i],y1[i]+1):
                if near[a,b]: o[f[a*NY+b]]=i; f[a*NY+b]+=1
    return c,o
@nb.njit(parallel=True,cache=True)
def cast(A,B,T,c,o,ax,ay,bx,by,NY):
    R=np.full(len(A),-1,np.int32)
    for i in nb.prange(len(A)):
        p=A[i];d=B[i]-A[i]
        for a in range(min(ax[i],bx[i]),max(ax[i],bx[i])+1):
            for b in range(min(ay[i],by[i]),max(ay[i],by[i])+1):
                for m in range(c[a*NY+b],c[a*NY+b+1]):
                    j=o[m]; v=T[j]; e1x,e1y,e1z=v[1,0]-v[0,0],v[1,1]-v[0,1],v[1,2]-v[0,2]; e2x,e2y,e2z=v[2,0]-v[0,0],v[2,1]-v[0,1],v[2,2]-v[0,2]
                    hx=d[1]*e2z-d[2]*e2y;hy=d[2]*e2x-d[0]*e2z;hz=d[0]*e2y-d[1]*e2x; det=e1x*hx+e1y*hy+e1z*hz
                    if abs(det)<1e-9: continue
                    f=1/det; sx,sy,sz=p[0]-v[0,0],p[1]-v[0,1],p[2]-v[0,2]; u=f*(sx*hx+sy*hy+sz*hz)
                    if u<0 or u>1: continue
                    qx=sy*e1z-sz*e1y;qy=sz*e1x-sx*e1z;qz=sx*e1y-sy*e1x; w=f*(d[0]*qx+d[1]*qy+d[2]*qz)
                    if w<0 or u+w>1: continue
                    t=f*(e2x*qx+e2y*qy+e2z*qz)
                    if 0<=t<=1: R[i]=j; break
                if R[i]>=0: break
            if R[i]>=0: break
    return R
def tri(b,o,big=True):
    p=np.frombuffer(b,'f4',o['n']*3,o['p']).reshape(-1,3)
    return p[np.frombuffer(b,'u4' if big else 'u2',o['i'],o['ix'])].reshape(-1,3,3) if 'ix' in o else p.reshape(-1,3,3)
rd=lambda n:(json.load(open(f'{OUT}/{n}.json')),open(f'{OUT}/{n}.bin','rb').read())
