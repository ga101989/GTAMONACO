"""Deux controles de conduite. 1) Roulement : on suit chaque file, une roue de chaque cote, sur la surface commune et on mesure
les cassures de pente et l'acceleration verticale. 2) Etancheite : depuis l'interieur des tunnels, aucun rayon ne doit
sortir ailleurs que par une tete de tunnel."""
import pickle, collections, sys, numpy as np
from common import *; from surface import Surface; from scipy.spatial import cKDTree
V=pickle.load(open(sys.argv[1] if len(sys.argv)>1 else f'{RAW}/veh.pkl','rb'))['V']
S=Surface(V)
def suite():
    r=[]
    for k,w in enumerate(V):
        if w['L']<8: continue
        s=np.arange(0,w['L'],.5); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); nl=np.c_[-t[:,1],t[:,0]]; h=np.interp(s,w['s'],w['h'])
        for u in((-.5,.5) if not w['oneway'] else (0,)): p=q.copy(); p[:,:2]+=nl*(u*h)[:,None]; r.append((k,s,p))
    return r
R=suite(); Z=S.z(np.concatenate([p for *_,p in R])); o=0; out=[]
for k,s,p in R:
    z=Z[o:o+len(s)]; o+=len(s); w=V[k]
    marche=np.abs(np.diff(z)-np.interp(s[1:],s,np.gradient(z))*.5).max()
    # vehicule d'empattement 2,6 m : hauteur moyenne des essieux, acceleration verticale a la vitesse limite (50 km/h au plus)
    f=np.ones(5)/5; m=np.convolve(np.pad(z,2,mode='edge'),f,'valid'); v=min(w['speed'] or 50,50)/3.6; a=np.abs((m[8:]-2*m[4:-4]+m[:-8])/4)*v*v if len(m)>10 else np.zeros(1); i=int(a.argmax())+4 if len(m)>10 else 0
    out.append((float(a.max()),float(marche),w['t'].get('name') or '-',w['hc'],w['tun'],round(p[i,0]-OX),round(OY-p[i,1])))
a=np.array([x[0] for x in out]); m=np.array([x[1] for x in out])
print('files',len(out),'| acceleration verticale (m/s2) p50 %.2f p90 %.2f p99 %.2f max %.2f | >3 : %d | ressaut max sur 50 cm %.3f m, >4 cm : %d'%(*np.percentile(a,[50,90,99]),a.max(),(a>3).sum(),m.max(),(m>.04).sum()))
for x in sorted(out,key=lambda x:-x[0])[:14]: print('  ',[round(y,2) if isinstance(y,float) else y for y in x])
if len(sys.argv)>1: sys.exit()
# ---------- etancheite
from rayons import *
CS=2.; NX,NY=int((X1-X0)/CS),int((Y1-Y0)/CS)
j,b=rd('roads'); T=np.concatenate([tri(b,o) for o in j if o['m'] in('tunnelwall','tunnelcreme','baie','tunnelceil','asphalt','sidewalk','brique','parvis','kerb')]); 
W_=[w for w in V if w['tun']]; P=[];N_=[]
for w in W_: s=np.arange(2,w['L'],7.); P.append(np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)])); N_+=[w['t'].get('name') or '-']*len(s)
P=np.concatenate(P); N_=np.array(N_); op=np.concatenate([w['q'] for w in V if not w['tun']]); tq=np.concatenate([w['q'] for w in W_]); th=np.concatenate([w['h'] for w in W_]); KO=cKDTree(op); KQ=cKDTree(tq)
A=[];B=[];I=[];K=[]; nr=0
for az in np.linspace(0,2*np.pi,24,endpoint=False)+.07:
    for el in(-.12,0,.18,.6):
        d=np.array([np.cos(az)*np.cos(el),np.sin(az)*np.cos(el),np.sin(el)]); 
        for i in range(12): A.append(P+[0,0,1.5]+d*i*3.);B.append(P+[0,0,1.5]+d*(i+1)*3.);I.append(np.arange(len(P))+nr*len(P));K.append(np.full(len(P),i))
        nr+=1
A,B,I,K=map(np.concatenate,(A,B,I,K)); sc=lambda p:np.column_stack([p[:,0]-OX,p[:,2],OY-p[:,1]]); sa,sb=sc(A),sc(B)
cx=lambda x:np.clip(((x+OX-X0)/CS).astype(int),0,NX-1); cy=lambda z:np.clip(((OY-z-Y0)/CS).astype(int),0,NY-1)
near=np.zeros((NX,NY),bool); near[cx(sa[:,0]),cy(sa[:,2])]=True; near[cx(sb[:,0]),cy(sb[:,2])]=True
from scipy.ndimage import binary_dilation; near=binary_dilation(near)
x,z=cx(T[...,0].ravel()).reshape(-1,3),cy(T[...,2].ravel()).reshape(-1,3); c,o=grid(x.min(1),x.max(1),z.min(1),z.max(1),near,NX,NY)
hit=cast(sa,sb,T.astype('f8'),c,o,cx(sa[:,0]),cy(sa[:,2]),cx(sb[:,0]),cy(sb[:,2]),NY)>=0
first=np.full(nr*len(P),99); np.minimum.at(first,I[hit],K[hit]); vu=K<=first[I]      # portions parcourues avant l'impact
air=np.zeros(nr*len(P),bool); do,_=KO.query(B,distance_upper_bound=12,workers=4); np.logical_or.at(air,I[vu&np.isfinite(do)],True)     # passe pres d'une voie a l'air libre : sortie normale
fin=first==99; e=np.zeros(nr*len(P),bool); l=K==11; dq,jq=KQ.query(B[l],workers=4); e[I[l]]=dq<th[jq]+4          # toujours dans un tunnel au bout de 36 m
f=fin&~air&~e; q=np.unique(np.where(f)[0]%len(P)); print('etancheite : points',len(P),'rayons',nr*len(P),'| fuites',int(f.sum()),'depuis',len(q),'points',collections.Counter(N_[q].tolist()).most_common(8))
for i in q[:12]: print('  ',N_[i],round(P[i,0]-OX,1),round(P[i,2],1),round(OY-P[i,1],1),int((np.where(f)[0]%len(P)==i).sum()))
