"""Tunnel Louis II : la galerie est ouverte sur la mer. Le mur du cote du large garde un muret et un linteau, le terrain et les
murs de l'hotel sont retires devant l'ouverture, et une dalle portee par des poteaux ferme le dessous de l'immeuble."""
import numpy as np
from common import *
from scipy.ndimage import binary_closing, binary_opening, label
from scipy.spatial import cKDTree
PORTEE=45.; BAS=1.3      # profondeur degagee vers le large ; niveau du sol laisse sous la route
def cote(w): return -w['nl']      # vers la mer
def ouvertes(V): return [w for w in V if w.get('mer') is not None]
def reperer(V,mnt):
    """w['mer'] : la ou le sol releve tombe sous la route, cote mer"""
    for w in V:
        if not(w['tun'] and (w['t'].get('name') or '')=='Boulevard Louis II' and w['L']>30): continue
        h=np.median([sample(mnt,*(w['q'][:,:2]+cote(w)*(w['he']+e)[:,None]).T) for e in(10,15,20,30)],0); m=w['q'][:,2]-h>4.; m=binary_closing(np.pad(m,8),np.ones(9))[8:-8]; m[:3]=False; m[-3:]=False
        l,n=label(m)
        if n: k=1+np.argmax(np.bincount(l.ravel())[1:]); w['mer']=l==k; print('Louis II ouvert sur la mer :',round(w['mer'].mean()*w['L']),'m sur',round(w['L']))
def _fin(w,pas):
    s=np.arange(0,w['L'],pas); s=s[np.interp(s,w['s'],w['mer'].astype(float))>.5]; f=lambda a:np.interp(s,w['s'],a); t=np.c_[f(w['tg'][:,0]),f(w['tg'][:,1])]; t/=np.hypot(*t.T)[:,None]
    return np.c_[f(w['q'][:,0]),f(w['q'][:,1]),f(w['q'][:,2])],t,np.c_[t[:,1],-t[:,0]],f(w['he']),f(w['hcl'])
def creuser(V,g,rue,sous=None,toit=None):
    """g (H,W) : le sol descend sous la route entre l'ouverture et la mer"""
    n=0
    for w in ouvertes(V):
        q,t,nr,he,hc=_fin(w,.25)
        for e in np.arange(.4,PORTEE,.25):
            r,c=rc(*(q[:,:2]+nr*(he+e)[:,None]).T); r=np.round(r).astype(int).clip(0,H-1); c=np.round(c).astype(int).clip(0,W-1); m=~rue[r,c]
            if sous is not None: m&=~sous[r,c]
            r,c,z=r[m],c[m],q[m,2]-BAS; n+=int((g[r,c]>z).sum()); np.minimum.at(g,(r,c),z)
            if toit is not None: toit[r,c]=-1e9
    print('vue sur la mer : cellules de terrain abaissees',n)
def volumes(V):
    """volume a vider, en bandes de 8 m de large : q, demi-largeur, direction, hauteur"""
    O=[]
    for w in ouvertes(V):
        q,t,nr,he,hc=_fin(w,.25)
        for a in np.arange(0,PORTEE,8.): b=min(PORTEE,a+8.); p=q.copy(); p[:,:2]+=nr*(he+(a+b)/2)[:,None]; O.append((p,np.full(len(q),(b-a)/2+.05),t,hc+.05))
    return O
def paroi(M,A,B,za,zb,ha,hb,n,ua,ub,V3):
    """muret, linteau et leurs epaisseurs (n : vers l'exterieur)"""
    A2,B2=A+n*.32,B+n*.32; c=lambda u,v:np.c_[u,np.broadcast_to(v,u.shape)]
    for P,Q,sg in((A,B,1),(A2,B2,-1)):
        for z0,z1,v0,v1 in((-.3,.95,-.3,.95),(3.9,None,3.9,4.95)):
            a0,b0=za+z0,zb+z0; a1,b1=(za+z1,zb+z1) if z1 is not None else (ha+(.75 if sg<0 else 0),hb+(.75 if sg<0 else 0)); X=(V3(P,a0),V3(Q,b0),V3(Q,b1),V3(P,a1)); U=(c(ua,v0),c(ub,v0),c(ub,v1),c(ua,v1)); M.quads('tunnelcreme',*(X if sg>0 else X[::-1]),*(U if sg>0 else U[::-1]))
    for z,k in((.95,1),(3.9,-1)): X=(V3(A,za+z),V3(B,zb+z),V3(B2,zb+z),V3(A2,za+z)); M.quads('concrete',*X,n=(0,0,k))
def dalle(M,V,g,mns):
    """dessous de l'immeuble : dalle, rive et poteaux"""
    for w in ouvertes(V):
        q,he=w['q'],w['he']; nr=cote(w); zc=q[:,2]+w['hcl']; n=int(PORTEE/1.5); E=np.arange(n+1)*1.5; at_=lambda e:q[:,:2]+nr*(he+e)[:,None]
        c=np.stack([sample(mns,*at_(e+.75).T)>q[:,2]+4.6 for e in E[:-1]],1)&w['mer'][:,None]; k=np.where(c.all(1),n,np.argmin(c,1)); k=np.where((k>0)|w['mer'],np.minimum(n,k+1),0); k=np.where(w['mer'],k,0)
        k=np.array([int(np.median(k[max(0,i-2):i+3][w['mer'][max(0,i-2):i+3]])) if w['mer'][i] else 0 for i in range(len(k))]); P=lambda i,e,z:np.r_[q[i,:2]+nr[i]*(he[i]+e),z]
        ks=np.minimum(k[:-1],k[1:]); ks=np.where((k[:-1]>0)&(k[1:]>0),np.maximum(k[:-1],k[1:]),0)
        for i in np.flatnonzero(ks):
            e=1.5*ks[i]; z0,z1=zc[i],zc[i+1]; M.quads('concrete',[P(i,-.05,z0)],[P(i,e,z0)],[P(i+1,e,z1)],[P(i+1,-.05,z1)],n=(0,0,-1))
            for o in((0,1,2,3),(3,2,1,0)): X=[P(i,e,z0-.4),P(i+1,e,z1-.4),P(i+1,e,z1+.4),P(i,e,z0+.4)]; M.quads('concrete',*[[X[j]] for j in o])
            for j,f in((i-1,i),(i+1,i+1)):      # retours de la rive
                if 0<=j<len(ks) and ks[j]<ks[i]: a=1.5*ks[j]; X=[P(f,a,zc[f]-.4),P(f,e,zc[f]-.4),P(f,e,zc[f]+.4),P(f,a,zc[f]+.4)]; [M.quads('concrete',*[[X[y]] for y in o]) for o in((0,1,2,3),(3,2,1,0))]
        u=np.linspace(0,2*np.pi,15); np_=0
        for i in range(3,len(q)-3,6):
            if k[i]<3 or not w['mer'][i]: continue
            for e in {1.5*k[i]-1.4,1.5*k[i]-9.} if k[i]>9 else {1.5*k[i]-1.4}:
                p=q[i,:2]+nr[i]*(he[i]+e); zb=float(sample(g,p[:1],p[1:])[0])-.6; a=np.c_[np.cos(u),np.sin(u)]*.42+p; o=np.ones(len(u)-1); M.quads('colonne',np.c_[a[:-1],o*zb],np.c_[a[1:],o*zb],np.c_[a[1:],o*zc[i]],np.c_[a[:-1],o*zc[i]]); np_+=1
        print('dalle sous l\'hotel :',round(1.5*(ks>0).sum()),'m, poteaux',np_)
def murs(B,V):
    """les facades devant l'ouverture sont coupees net entre le sol et la dalle"""
    L=[_fin(w,.5) for w in ouvertes(V)]
    if not L: return 0
    q,t,nr,he,hc=[np.concatenate(x) for x in zip(*L)]; T=cKDTree(q[:,:2]); nb=0
    def dans(p):
        d,j=T.query(p,k=min(400,len(q)),distance_upper_bound=PORTEE+12); ok=np.isfinite(d); j=np.where(ok,j,0); v=p[:,None]-q[j,:2]; al=np.abs((v*t[j]).sum(-1)); la=(v*nr[j]).sum(-1); m=ok&(al<.6)&(la>he[j]-.3)&(la<PORTEE); k=np.where(m,al,9.).argmin(1); return m.any(1),j[np.arange(len(p)),k]
    for b in B:
        P=b['P']
        if not len(P) or T.query(P[:,0,:2].mean(0))[0]>140: continue
        m=(np.abs(b['N'][:,2])<.01)&(T.query(P.mean(1)[:,:2])[0]<PORTEE+12+.5*np.hypot(*(P[:,1,:2]-P[:,0,:2]).T))
        if not m.any(): continue
        O={k:[] for k in 'PNUAC'}; enl=np.zeros(len(P),bool)
        for l in np.flatnonzero(m):
            p,u=P[l],b['U'][l]; n=max(1,int(np.ceil(np.hypot(*(p[1,:2]-p[0,:2]))/1.2))); f=np.linspace(0,1,n+1); mi=p[0,:2]+(p[1,:2]-p[0,:2])*((f[:-1]+f[1:])/2)[:,None]; de,j=dans(mi); z0,z1=q[j,2]-BAS+.1,q[j,2]+hc[j]; g_=lambda X,a:(X[0]*(1-a)+X[1]*a,X[3]*(1-a)+X[2]*a)
            de&=(p[2:,2].max()>z0)&(p[:2,2].min()<z1)
            if not de.any(): continue
            enl[l]=True; nb+=int(de.sum())
            for x in range(n):
                (a0,a3),(a1,a2)=g_(p,f[x]),g_(p,f[x+1]); (u0,u3),(u1,u2)=g_(u,f[x]),g_(u,f[x+1])
                def morceau(lo,hi):
                    fa=np.clip((np.array([lo,hi])-a0[2])/max(1e-6,a3[2]-a0[2]),0,1); fb=np.clip((np.array([lo,hi])-a1[2])/max(1e-6,a2[2]-a1[2]),0,1)
                    if max(fa[1]-fa[0],fb[1]-fb[0])<1e-4: return
                    O['P'].append(np.array([a0+(a3-a0)*fa[0],a1+(a2-a1)*fb[0],a1+(a2-a1)*fb[1],a0+(a3-a0)*fa[1]])); O['U'].append(np.array([u0+(u3-u0)*fa[0],u1+(u2-u1)*fb[0],u1+(u2-u1)*fb[1],u0+(u3-u0)*fa[1]]))
                    for k in 'NAC': O[k].append(b[k][l])
                if de[x]: morceau(-1e3,z0[x]); morceau(z1[x],1e4)
                else: morceau(-1e3,1e4)
        if enl.any():
            for k in 'PNUAC': b[k]=np.concatenate([b[k][~enl],np.array(O[k]).reshape((-1,)+b[k].shape[1:]).astype(b[k].dtype)])
    return nb
