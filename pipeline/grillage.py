"""Grillage de protection : panneaux de treillis entre des poteaux, sur un muret bas ou sur le couronnement d'un mur.
Ecrit app/data/terrasses.json : terre-pleins (contours, hauteurs) et lignes de grillage, que le jeu utilise comme sol et comme obstacle."""
import json, collections, numpy as np
from common import *
HAUT=1.25; MURET=.22      # hauteur du treillis, du muret qui le porte
def muret(strip,a,b,up,m,u,sd):
    strip('concrete',a+up*MURET,a-up*.2,m,(u(MURET),u(0)),flip=(sd<0)); strip('concrete',b+up*MURET,b-up*.9,m,(u(MURET),u(0)),flip=(sd>0)); strip('kerbtop',b+up*MURET,a+up*MURET,m,(u(.3),u(0)),flip=(sd<0))
def suite(G,c,m):
    k=np.flatnonzero(m[:-1]&m[1:])
    if len(k): G.append((np.stack([c[k,:2],c[k+1,:2]],1),np.stack([c[k,2],c[k+1,2]],1)+MURET))
def chaines(F,z):
    """segments (n,2,2) remis bout a bout : listes de points et de hauteurs"""
    f=lambda p:(round(float(p[0]),2),round(float(p[1]),2)); dep=collections.defaultdict(list); arr=collections.Counter(); vu=np.zeros(len(F),bool)
    for i,(a,b) in enumerate(F): dep[f(a)].append(i); arr[f(b)]+=1
    for i0 in sorted(range(len(F)),key=lambda i:arr[f(F[i][0])]):
        if vu[i0]: continue
        ch=[]; i=i0
        while i is not None and not vu[i]: vu[i]=True; ch.append(i); i=next((j for j in dep[f(F[i][1])] if not vu[j]),None)
        yield np.r_[F[ch][:,0],F[ch][-1:,1]],np.r_[z[ch][:,0],z[ch][-1:,1]]
def plein(fort,faible,pas=1.,trou=16.,mini=5.):
    """longueurs a proteger : partent d'un vide franc, se prolongent tant qu'il en reste un, sans trou court ni morceau isole"""
    from scipy.ndimage import binary_propagation,binary_closing
    m=binary_propagation(fort,mask=faible|fort); n=max(1,int(trou/pas)); m=binary_closing(np.pad(m,n+1),np.ones(n+1))[n+1:-n-1]; l=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0]))
    for a,b in zip(l[::2],l[1::2]):
        if (b-a)*pas<mini and b-a<len(m): m[a:b]=False
    return m
def continu(F,dh):
    """segments (n,2,2) du mur entre deux rues et ecart de niveau : lesquels portent le grillage"""
    k=np.zeros(len(F),bool); f=lambda p:(round(float(p[0]),2),round(float(p[1]),2)); dep=collections.defaultdict(list); arr=collections.Counter(f(b) for a,b in F); vu=k.copy(); l=np.hypot(*(F[:,1]-F[:,0]).T); h=dh.max(1)
    for i,(a,b) in enumerate(F): dep[f(a)].append(i)
    for i0 in sorted(range(len(F)),key=lambda i:arr[f(F[i][0])]):
        ch=[]; i=i0
        while i is not None and not vu[i]: vu[i]=True; ch.append(i); i=next((j for j in dep[f(F[i][1])] if not vu[j]),None)
        if not ch: continue
        s=np.cumsum(l[ch])-l[ch]/2; L=l[ch].sum(); t=np.arange(.25,max(L,.3),.5); y=h[ch][np.searchsorted(np.cumsum(l[ch]),t).clip(0,len(ch)-1)]; m=plein(y>.5,y>.25,.5); k[ch]=m[(s/.5).astype(int).clip(0,len(m)-1)]
    return k
def relie(L,libre,maxi=12.):
    """deux lignes de grillage qui se suivent sont reunies si rien ne passe entre elles"""
    from scipy.spatial import cKDTree
    L=[(p,h) for p,h in L if len(p)>1]; n=0; bout=lambda c,e:(c[0][e],c[1][e],(c[0][e]-c[0][1 if e==0 else -2]))
    B=[(i,e,*bout(c,e)) for i,c in enumerate(L) for e in(0,-1)]; P=np.array([b[2] for b in B]); Z=np.array([b[3] for b in B]); T=np.array([b[4] for b in B]); T=T/np.maximum(np.hypot(*T.T),1e-9)[:,None]; C=[]
    for a,b in cKDTree(P).query_pairs(maxi):
        v=P[b]-P[a]; d=float(np.hypot(*v))
        if abs(Z[a]-Z[b])>.5+.2*d: continue
        if d>.35:
            u=v/d
            if d>1.5 and not(u@T[a]>.6 and -(u@T[b])>.6): continue
            if d<=1.5 and T[a]@T[b]>.5: continue
            if not libre(P[a]+v*np.linspace(.08,.92,max(3,int(d/.4)))[:,None],Z[a]+(Z[b]-Z[a])*np.linspace(.08,.92,max(3,int(d/.4)))-MURET,P[a],P[b]): continue
        C.append((d,a,b))
    pris=set(); pont={}
    for d,a,b in sorted(C):
        if a in pris or b in pris: continue
        pris|={a,b}; pont[a]=b; pont[b]=a; n+=d
    O=[]; vu=set()
    for dep in [k for k in range(len(B)) if k not in pont]+list(range(len(B))):
        if B[dep][0] in vu: continue
        p,h=[],[]; k=dep
        while k is not None and B[k][0] not in vu: i,e=B[k][:2]; vu.add(i); q,y=L[i]; p.append(q if e==0 else q[::-1]); h.append(y if e==0 else y[::-1]); k=pont.get(k^1)
        O.append((np.concatenate(p),np.concatenate(h)))
    print('grillage : trous fermes',len(pont)//2,'soit',round(n),'m'); return O
def bords(M,G,F,z,g,bdist,trot,route):
    """bord exterieur des trottoirs (trottoir a gauche) : muret et grillage partout ou le sol tombe"""
    from scipy.ndimage import binary_closing,binary_opening
    n=0
    for p,h in chaines(F,z):
        s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; L=s[-1]
        if L<4: continue
        t=np.linspace(0,L,int(L)+1); x=np.c_[np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1])]; y=np.interp(t,s,h); d=np.gradient(x,axis=0); d/=np.maximum(np.hypot(*d.T),1e-6)[:,None]; o=np.c_[d[:,1],-d[:,0]]; q=lambda e:x+o*e
        bas=y; ouvert=np.ones(len(y),bool)
        for e in(.9,1.6,2.4): ouvert&=sample(bdist,*q(e).T)>.15; bas=np.where(ouvert,np.minimum(bas,sample(g,*q(e).T)),bas)      # un immeuble ferme deja le vide
        lib=(sample(bdist,*q(.5).T)>.3)&~trot(q(.7),y)&~route(q(1.2),y); m=plein((y-bas>1.4)&lib,(y-bas>.7)&lib,1.,12.,0.)&lib; m=binary_opening(np.pad(m,6,mode='edge'),np.ones(6))[6:-6]; lim=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0]))
        for a,b in zip(lim[::2],lim[1::2]):
            if b-a<6: continue
            k=slice(a,b); e,i=x[k]-o[k]*.02,x[k]-o[k]*.24; Y=y[k]; u=t[k]; z3=lambda P,dz:np.c_[P,Y+dz]; c=lambda P:(P[:-1],P[1:]); n+=b-a
            for A,B,mt,ua,ub in((z3(e,-.5),z3(e,MURET),'concrete',0,1),(z3(i,MURET),z3(i,-.03),'concrete',1,0),(z3(e,MURET),z3(i,MURET),'kerbtop',0,.3)): M.quads(mt,A[:-1],A[1:],B[1:],B[:-1],np.c_[u[:-1],0*u[1:]+ua],np.c_[u[1:],0*u[1:]+ua],np.c_[u[1:],0*u[1:]+ub],np.c_[u[:-1],0*u[1:]+ub])
            mi=(e+i)/2; G.append((np.stack([mi[:-1],mi[1:]],1),np.stack([Y[:-1],Y[1:]],1)+MURET))
    print('grillage au bord des trottoirs (m)',n)
def pose(M,G,T,libre=None):
    n=0.; lig=[]; C=[c for F,z in G for c in chaines(F,z)]; C=relie(C,libre) if libre else C
    for p,h in C:
        if 1:
            s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; L=s[-1]
            if L<1.2: continue
            n+=L; k=max(1,int(round(L/2.))); t=np.linspace(0,L,k+1); P=np.c_[np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1])]; H_=np.interp(t,s,h)
            t2=np.unique(np.r_[t,s]); t2=t2[np.r_[True,np.diff(t2)>.02]]; q=np.c_[np.interp(t2,s,p[:,0]),np.interp(t2,s,p[:,1])]; y=np.interp(t2,s,h); a,b=q[:-1],q[1:]; u=t2/(L/k)
            M.quads('grillage',np.c_[a,y[:-1]],np.c_[b,y[1:]],np.c_[b,y[1:]+HAUT],np.c_[a,y[:-1]+HAUT],np.c_[u[:-1],0*u[1:]],np.c_[u[1:],0*u[1:]],np.c_[u[1:],0*u[1:]+1],np.c_[u[:-1],0*u[1:]+1])
            d=np.gradient(P,axis=0); d/=np.maximum(np.hypot(*d.T),1e-6)[:,None]; M.box('poteau',P,d,None,.03,.03,H_-.05,H_+HAUT+.05)
            i=np.arange(len(P)); lig.append([[round(float(x-OX),2),round(float(OY-y_),2),round(float(z_),2)] for (x,y_),z_ in zip(P,H_)])
    json.dump(dict(t=T,g=lig),open(f'{OUT}/terrasses.json','w'),separators=(',',':')); print('grillage (m)',round(n),'lignes',len(lig),'| terrasses',len(T))
