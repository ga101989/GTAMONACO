"""Decoupe les ouvertures residuelles : tout mur coupant une voie recoit une baie au gabarit."""
import pickle, numpy as np
from common import *
V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; B=pickle.load(open(f'{RAW}/bld.pkl','rb')); tot=0
for it in range(4):
    Q=np.concatenate([b['P'] for b in B]); own=np.concatenate([np.full(len(b['P']),i) for i,b in enumerate(B)]); loc=np.concatenate([np.arange(len(b['P'])) for b in B]); nz=np.concatenate([b['N'][:,2] for b in B])
    T=shapely.STRtree(shapely.linestrings(np.stack([Q[:,0,:2],Q[:,1,:2]],1))); cut={}
    for w in V:
        cl=3.2 if w['hc']=='service' else 4.7
        for u in(-.85,-.45,0,.45,.85):
            p=w['q'][:,:2]+w['nl']*(w['h']*u)[:,None]; a,b=T.query(shapely.linestrings(np.stack([p[:-1],p[1:]],1)),predicate='intersects')
            for i,j in zip(a,b):
                if nz[j]!=0: continue
                z=w['q'][i,2]; lo=(Q[j,0,2]+Q[j,1,2])/2; hi=(Q[j,2,2]+Q[j,3,2])/2
                if not lo<z+1.2<hi: continue
                d=Q[j,1,:2]-Q[j,0,:2]; L=np.hypot(*d); 
                if L<1e-3: continue
                d/=L; t=w['tg'][i]; s=abs(d[0]*t[1]-d[1]*t[0]); hw=(w['h'][i]+.3)/max(s,.3); c=(w['q'][i,:2]-Q[j,0,:2])@d; k=cut.setdefault((own[j],loc[j]),[1e9,-1e9,-1e9]); k[0]=min(k[0],c-hw); k[1]=max(k[1],c+hw); k[2]=max(k[2],z+cl)
    if not cut: break
    by={}
    for (o,l),v in cut.items(): by.setdefault(o,{})[l]=v
    for o,D in by.items():
        b=B[o]; P,N,U,A,C=[list(b[k]) for k in 'PNUAC']; drop=set()
        for l,(s0,s1,zt) in D.items():
            q,u=b['P'][l],b['U'][l]; L=np.hypot(*(q[1,:2]-q[0,:2])); f0,f1=np.clip([s0/L,s1/L],0,1); mix=lambda X,f:(X[0]*(1-f)+X[1]*f,X[3]*(1-f)+X[2]*f); drop.add(l)
            for a,c,up in((0,f0,0),(f0,f1,1),(f1,1,0)):
                if c-a<1e-4: continue
                (p0,p3),(p1,p2)=mix(q,a),mix(q,c); (u0,u3),(u1,u2)=mix(u,a),mix(u,c)
                if up:
                    if max(p3[2],p2[2])<=zt+.05: continue
                    ra=np.clip((zt-p0[2])/max(1e-6,p3[2]-p0[2]),0,1); rb=np.clip((zt-p1[2])/max(1e-6,p2[2]-p1[2]),0,1); p0=p0+(p3-p0)*ra; p1=p1+(p2-p1)*rb; u0=u0+(u3-u0)*ra; u1=u1+(u2-u1)*rb
                P.append(np.array([p0,p1,p2,p3])); U.append(np.array([u0,u1,u2,u3])); N.append(b['N'][l]); A.append(b['A'][l]); C.append(b['C'][l])
        K=[i for i in range(len(P)) if i not in drop]
        for k,X in zip('PNUAC',(P,N,U,A,C)): b[k]=np.array([X[i] for i in K])
    tot+=len(cut)
from degage import decoupe
def tous(ks):
    n=[len(b[ks[0]]) for b in B]; own=np.repeat(np.arange(len(B)),n); X=[np.concatenate([b[k] for b in B]) for k in ks]
    P,A,t=decoupe(X[0],X[1:]+[own]); o=np.argsort(A[-1],kind='stable'); c=np.r_[0,np.cumsum(np.bincount(A[-1],minlength=len(B)))]
    for k,x in zip(ks,[P]+A[:-1]):
        x=x[o]
        for i,b in enumerate(B): b[k]=x[c[i]:c[i+1]]
    return t
nm=tous(['P','N','U','A','C']); nt=tous(['RP','RN','RU','RT','RC'])
import degage,merlouis; print('facades ouvertes sur la mer :',merlouis.murs(B,V)); degage.tunnels(); print('faces retirees des tunnels',tous(['P','N','U','A','C']),tous(['RP','RN','RU','RT','RC']))
B=[b for b in B if len(b['P']) and len(b['RP'])]
print('murs ouverts',tot,'| faces decoupees : murs',nm,'toits',nt); pickle.dump(B,open(f'{RAW}/bld.pkl','wb'),protocol=4)
