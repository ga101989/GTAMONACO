"""Raccords de largeur : la ou une chaussee large se prolonge par une plus etroite (fourche, voie supprimee), son bord rejoint l'autre en biais.
La voie etroite est elargie au depart ; si une facade ou une autre rue l'empeche, la voie large se resserre avant le noeud."""
import collections, numpy as np
from scipy.spatial import cKDTree
BIAIS=.05      # m par metre et par bord : 1 m tous les 20 m
def noeuds(V):
    N=collections.defaultdict(list)
    for w in V:
        for e in(0,-1): N[w['idx'][e]].append((w,e))
    return N
sort=lambda w,e:w['tg'][0] if e==0 else -w['tg'][-1]      # direction qui s'eloigne du noeud
def suites(N,seuil=-.85):
    """couples (u,e,v,f) : v prolonge u ; rond-points exclus"""
    for L in N.values():
        L=[x for x in L if not x[0]['t'].get('junction')]
        for u,e in L:
            for v,f in L:
                if v is not u and float(sort(u,e)@sort(v,f))<seuil: yield u,e,v,f
def sauts(V):
    """ecart entre le bord de la voie large et celui de la plus large de ses suites"""
    B=collections.defaultdict(float); U={}
    for u,e,v,f in suites(noeuds(V)): k=(u['k'],e); U[k]=u['h'][e]; B[k]=max(B[k],v['h'][f])
    return np.array([U[k]-B[k] for k in U])
def raccorde(V,bdist,sample):
    N=noeuds(V); p=np.concatenate([w['q'] for w in V]); K=np.concatenate([np.full(len(w['q']),w['k']) for w in V]); T=cKDTree(p[:,:2]); s0=sauts(V)
    h0={w['k']:w['h'].copy() for w in V}; HH=np.concatenate([w['h'] for w in V]); bouts=[{w['idx'][0],w['idx'][-1]}|set(w['nodes']) for w in V]
    def place(w):
        """demi-largeur possible sans toucher facade ni chaussee qui ne touche pas celle-ci"""
        b_=sample(bdist,*w['q'][:,:2].T); L=np.maximum(b_-1.1,0) if not w['tun'] else np.where((b_<.5)|(b_>w['h0']+1.5),np.where(b_<.5,99,b_-1.1),0); d,j=T.query(w['q'][:,:2],k=64,distance_upper_bound=12)
        if w['bri'] and w['hc'].endswith('_link'): L[:]=0      # bretelle en pont : pas d'elargissement
        for a in range(len(L)):
            for dd,b in zip(d[a],j[a]):
                if np.isfinite(dd) and K[b]!=w['k'] and abs(p[b,2]-w['q'][a,2])<(3.8 if w['tun'] else 6.5) and(abs(p[b,2]-w['q'][a,2])>.6 or not bouts[K[b]]&bouts[w['k']]): L[a]=min(L[a],dd-HH[b]-.6)
        return L
    lim={}
    for w in V: w['h0']=w['h'].copy()      # largeur avant raccord
    for _ in range(6):
        ch=0
        for u,e,v,f in suites(N):
            hu=u['h'][e]
            if hu<=v['h'][f]+.02: continue
            if v['k'] not in lim: lim[v['k']]=np.maximum(place(v),h0[v['k']])
            s=v['s'] if f==0 else v['L']-v['s']; o=v['q'][:,:2]-u['q'][e][:2]; t=sort(u,e); d=np.abs(o[:,0]*t[1]-o[:,1]*t[0])
            c=np.minimum(hu-d-BIAIS*s,lim[v['k']]); c=np.where(s<=(s[c<=v['h']].min() if (c<=v['h']).any() else 1e9),c,0); n=np.maximum(v['h'],c); ch+=int((n>v['h']+.02).sum()); v['h']=n
        if not ch: break
    # ce qui n'a pas pu s'elargir : la voie large se resserre
    for _ in range(8):
        B={}
        for u,e,v,f in suites(N): B[u['k'],e]=max(B.get((u['k'],e),0),v['h'][f])
        for (k,e),b in B.items():
            w=V[k]; s=w['s'] if e==0 else w['L']-w['s']; w['h']=np.minimum(w['h'],np.maximum(b,min(2.2,float(w['h'].min())) if w['tun'] else 1.3)+BIAIS*s)      # une galerie garde toujours la place d'une voiture
        for w in V:
            if w['t'].get('junction'): continue
            a=2*BIAIS*w['s']; h=np.minimum.accumulate(w['h']-a)+a; w['h']=(np.minimum.accumulate((h+a)[::-1])[::-1])-a
    s1=sauts(V); print('raccords de largeur : sauts >0,4 m %d -> %d, >1 m %d -> %d, plus grand %.2f -> %.2f'%((s0>.4).sum(),(s1>.4).sum(),(s0>1).sum(),(s1>1).sum(),s0.max(),s1.max()),'| largeur moyenne x%.3f'%(sum(w['h'].sum() for w in V)/sum(h.sum() for h in h0.values())))
