"""Maillages par materiau et par dalle de 400 m -> un .bin + index json. Repere scene : x=E-OX, y=alt, z=OY-N."""
import json, os, numpy as np
from config import *
CH=400
class Meshes:
    def __init__(s): s.d={}
    def quads(s,mat,a,b,c,d,uva=None,uvb=None,uvc=None,uvd=None,n=None,extra=None):
        """a,b,c,d : (k,3) en (E,N,alt), sens trigo vu de l'exterieur"""
        a,b,c,d=[np.asarray(v,'f8').reshape(-1,3) for v in(a,b,c,d)]
        if not len(a): return
        if n is None: n=np.cross(c-a,d-b)
        n=np.broadcast_to(np.asarray(n,'f8'),a.shape); n=n/np.maximum(1e-9,np.linalg.norm(n,axis=1,keepdims=True))
        P=np.stack([a,b,c,d],1); 
        U=np.stack([a[:,:2]-[OX,OY],b[:,:2]-[OX,OY],c[:,:2]-[OX,OY],d[:,:2]-[OX,OY]],1) if uva is None else np.stack([np.asarray(u,'f8').reshape(-1,2) for u in(uva,uvb,uvc,uvd)],1)
        N=np.repeat(n[:,None],4,1); I=np.arange(len(a))[:,None]*4+np.array([0,1,2,0,2,3])
        s.d.setdefault(mat,[]).append((P.reshape(-1,3),U.reshape(-1,2),N.reshape(-1,3),I,P.mean(1),4))
    def tris(s,mat,p,uv=None,n=None):
        p=np.asarray(p,'f8').reshape(-1,3,3)
        if not len(p): return
        if n is None: n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        n=np.broadcast_to(np.asarray(n,'f8'),(len(p),3)); n=n/np.maximum(1e-9,np.linalg.norm(n,axis=1,keepdims=True))
        uv=(p[:,:,:2]-[OX,OY]) if uv is None else np.asarray(uv,'f8')
        s.d.setdefault(mat,[]).append((p.reshape(-1,3),uv.reshape(-1,2),np.repeat(n[:,None],3,1).reshape(-1,3),np.arange(len(p)*3).reshape(-1,3),p.mean(1),3))
    def box(s,mat,c,ax,ay,hx,hy,z0,z1,uvs=1.):
        """boites orientees : c (k,2), ax axe unitaire (k,2)"""
        c=np.asarray(c,'f8').reshape(-1,2); ax=np.broadcast_to(np.asarray(ax,'f8'),c.shape); ay=np.stack([-ax[:,1],ax[:,0]],1)
        k=len(c); hx,hy,z0,z1=[np.broadcast_to(np.asarray(v,'f8'),(k,)) for v in(hx,hy,z0,z1)]
        q=lambda i,j,z:np.column_stack([c+ax*(i*hx)[:,None]+ay*(j*hy)[:,None],z])
        for (i,j),(k2,l) in(((-1,-1),(1,-1)),((1,-1),(1,1)),((1,1),(-1,1)),((-1,1),(-1,-1))):
            L=np.where(np.asarray(i!=k2),2*hx,2*hy); o=np.zeros(k)
            s.quads(mat,q(i,j,z0),q(k2,l,z0),q(k2,l,z1),q(i,j,z1),np.c_[o,z0],np.c_[L,z0],np.c_[L,z1],np.c_[o,z1])
        s.quads(mat,q(-1,-1,z1),q(1,-1,z1),q(1,1,z1),q(-1,1,z1)); s.quads(mat,q(-1,1,z0),q(1,1,z0),q(1,-1,z0),q(-1,-1,z0))
    def write(s,name):
        os.makedirs(OUT,exist_ok=True); buf=[]; off=0; idx=[]; tot=0
        def put(a):
            nonlocal off
            b=a.tobytes(); b+=b'\0'*(-len(b)%4); buf.append(b); o=off; off+=len(b); return o
        for mat,L in s.d.items():
            keys={}
            for P,U,N,I,C,k in L:
                key=((C[:,0]-X0)//CH).astype(int)*100+((C[:,1]-Y0)//CH).astype(int)
                for u in np.unique(key): keys.setdefault(u,[]).append((P,U,N,I,key==u,k))
            for key,parts in keys.items():
                pp,uu,nn,ii=[],[],[],[]; base=0
                for P,U,N,I,m,k in parts:
                    v=np.repeat(m,k); pp.append(P[v]); uu.append(U[v]); nn.append(N[v]); c=m.sum(); 
                    loc=np.array([0,1,2,0,2,3]) if k==4 else np.arange(3)
                    ii.append((np.arange(c)[:,None]*k+loc+base).ravel()); base+=c*k
                p=np.concatenate(pp); u=np.concatenate(uu); n=np.concatenate(nn); i=np.concatenate(ii).astype('u4')
                q=np.stack([p[:,0]-OX,p[:,2],OY-p[:,1]],1).astype('f4'); nq=np.zeros((len(n),4),'i1'); nq[:,:3]=np.round(np.stack([n[:,0],n[:,2],-n[:,1]],1)*127)
                idx.append(dict(m=mat,n=len(q),i=len(i),p=put(q),u=put(u.astype('f4')),nr=put(nq),ix=put(i))); tot+=len(i)//3
        open(f'{OUT}/{name}.bin','wb').write(b''.join(buf)); json.dump(idx,open(f'{OUT}/{name}.json','w'),separators=(',',':'))
        print(name,'triangles',tot,'lots',len(idx),'Mo',round(off/1e6,1),{m:sum(len(x[3])*(2 if x[5]==4 else 1) for x in L) for m,L in s.d.items()})
