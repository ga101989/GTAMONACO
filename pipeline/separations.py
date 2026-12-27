"""Terre-pleins entre deux rues voisines a des hauteurs differentes (fourches, contre-allees, lacets).
Le terrain entre les deux n'est plus une rampe : terrasse plate au niveau de la rue haute, petit trottoir le long de la rue basse, mur droit
continu entre les deux, grillage au-dessus. La hauteur du mur est l'ecart des deux rues : elle s'annule d'elle-meme a la pointe de la fourche."""
import collections, numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from common import *
GMAX=7.5      # ecart maximal entre les deux chaussees
def reperes(V,KT,aP,aH,aT,aK,aS,aB,bat,TB,W2):
    """bandes comprises entre le bord d'une rue et celui d'une rue voisine plus haute"""
    Z=[]
    for w in V:
        if w['tun'] or len(w['q'])<4: continue
        n=len(w['q'])
        for sd in(1,-1):
            nr=w['nl']*sd; e=w['q'][:,:2]+nr*w['h'][:,None]; z=w['q'][:,2]; d,j=KT.query(e,k=110,distance_upper_bound=GMAX+9.); ok=np.isfinite(d); j=np.where(ok,j,0); T,NJ=aT[j],np.stack([-aT[j][...,1],aT[j][...,0]],-1); v=e[:,None]-aP[j,:2]
            la=(v*NJ).sum(-1); al=(v*T).sum(-1); dn=(nr[:,None]*NJ).sum(-1); s=np.sign(la); t=np.where(np.abs(dn)>.3,(s*aH[j]-la)/np.where(np.abs(dn)>.3,dn,1),-1); dz=aP[j,2]-z[:,None]
            autre=(aK[j]!=w['k'])|(np.abs(aS[j]-w['s'][:,None])>25); ici=ok&autre&(np.abs(dz)<6.5)&~aB[j]; dedans=(ici&(np.abs(la)<aH[j]-.02)&(np.abs(al)<1.)&(np.abs(dz)<2.4)).any(1)
            xl=al+(nr[:,None]*T).sum(-1)*t; c=ici&(np.abs((w['tg'][:,None]*T).sum(-1))>.55)&(np.abs(la)>=aH[j]-.02)&(t>=0)&(t<=GMAX)&(np.abs(xl)<.95); t=np.where(c,t,1e9); i=t.argmin(1); g_=t.min(1); r=np.arange(n); jj=j[r,i]; dz=np.where(g_<1e8,dz[r,i],0)
            val=(g_<GMAX)&(g_>.22)&~dedans&(dz>-.03)&~w['brg_']
            if not val.any(): continue
            hit=e+nr*np.where(g_<1e8,g_,0)[:,None]; m=np.where(val)[0]; b_=shapely.linestrings(np.stack([e[m]+nr[m]*.1,hit[m]-nr[m]*.1],1)); q=TB.query(b_,predicate='intersects')[0]; val[m[np.unique(q)]]=False
            # petites lacunes comblees, puis suites d'au moins trois points dont l'ecart depasse 45 cm
            lim=np.flatnonzero(np.diff(np.r_[0,val.astype(int),0]))
            for a,b in zip(lim[::2],lim[1::2]):
                if b-a<3 or dz[a:b].max()<.45: continue
                x=slice(a,b); zh=aP[jj[x],2]; W_=W2[w['k'],sd][x]; g=g_[x]; wl=np.clip(g-2.4,np.minimum(.5,g*.5),np.maximum(W_,.5)); wl=np.minimum(gaussian_filter1d(wl,1.5,mode='nearest'),g*.6)
                Z.append(dict(w=w,sd=sd,e=e[x],hit=hit[x],bas=e[x]+nr[x]*wl[:,None],zb=z[x],zh=zh,kb={w['k']},kh=set(aK[jj[x]].tolist()),meme=bool((aK[jj[x]]==w['k']).any()),mat=w['mat']))
    return Z
def grouper(Z):
    """les suites qui se touchent (rue decoupee en plusieurs voies) ne font qu'un terre-plein"""
    quads=lambda A,B:[p if p.is_valid else p.buffer(0) for p in(shapely.Polygon([A[i],A[i+1],B[i+1],B[i]]) for i in range(len(A)-1))]
    for d in Z: d['Z']=shapely.union_all(quads(d['e'],d['hit'])); d['L']=shapely.union_all(quads(d['e'],d['bas']))
    P=[d['Z'].buffer(2.) for d in Z]; T=shapely.STRtree(P); u=list(range(len(Z)))
    def f(i):
        while u[i]!=i: u[i]=u[u[i]]; i=u[i]
        return i
    G={i:(set(d['kb']),set(d['kh'])) for i,d in enumerate(Z)}
    for i,j in zip(*T.query(P,predicate='intersects')):
        if i>=j: continue
        a,b=f(i),f(j)
        if a==b or Z[i]['meme'] or Z[j]['meme']: continue
        d=cKDTree(Z[i]['e']).query(Z[j]['e'])[0]; m,k=d.argmin(),cKDTree(Z[i]['e']).query(Z[j]['e'])[1][d.argmin()]
        if d[m]>4 or abs(Z[i]['zb'][k]-Z[j]['zb'][m])>.8: continue
        kb,kh=G[a][0]|G[b][0],G[a][1]|G[b][1]
        if kb&kh: continue
        u[b]=a; G[a]=(kb,kh)
    O=collections.defaultdict(list)
    for i in range(len(Z)): O[f(i)].append(Z[i])
    for v in O.values():      # raccord entre deux suites separees par un noeud
        for i,a in enumerate(v):
            for b in v[i+1:]:
                x,y=min(((x,y) for x in(0,-1) for y in(0,-1)),key=lambda c:np.hypot(*(a['e'][c[0]]-b['e'][c[1]]))); l=np.hypot(*(a['e'][x]-b['e'][y]))
                if .05<l<4 and np.hypot(*(a['hit'][x]-b['hit'][y]))<6: h=lambda c:shapely.MultiPoint([a['e'][x],a[c][x],b[c][y],b['e'][y]]).convex_hull; a['Z']=a['Z'].union(h('hit')); a['L']=a['L'].union(h('bas'))
    return [dict(L=v,kb=G[k][0],kh=G[k][1],meme=v[0]['meme'],mat=v[0]['mat']) for k,v in O.items()]
def formes(V,route,zr,tun,KT,aP,aH,aT,aK,aS,aB,bat,TB,W2,ot):
    """polygones : U terrasse haute, L trottoir bas, F pointe de fourche rendue a la chaussee"""
    uni,dif,inter,polys,pur=ot; TR=shapely.STRtree(route); O=[]
    for G in grouper(reperes(V,KT,aP,aH,aT,aK,aS,aB,bat,TB,W2)):
        L_=G['L']; ref=np.concatenate([np.r_[d['e'],d['hit'],(d['e']+d['hit'])/2] for d in L_]); zb=np.concatenate([np.r_[d['zb'],d['zb'],d['zb']] for d in L_]); zh=np.concatenate([np.r_[d['zh'],d['zh'],d['zh']] for d in L_]); K=cKDTree(ref)
        S=uni([d['Z'] for d in L_]); S=pur(S.buffer(.4,join_style='mitre',mitre_limit=2.).buffer(-.4,join_style='mitre',mitre_limit=2.)); q=TR.query(S.buffer(.5),predicate='intersects'); q=q[~tun[q]]
        if not len(q): continue
        k=K.query(shapely.get_coordinates(shapely.centroid(route[q])))[1]; q=q[(np.abs(zr[q]-zb[k])<2.)|(np.abs(zr[q]-zh[k])<2.)]; RR=uni(route[q]); k=K.query(shapely.get_coordinates(shapely.centroid(route[q])))[1]; hh=np.abs(zr[q]-zh[k])<np.abs(zr[q]-zb[k]); RH=uni(route[q[hh]]); RB=dif(uni(route[q[~hh]]),RH.buffer(.02)); b_=TB.query(S.buffer(1.)); S=dif(S,uni([RR]+([bat[b_[0]].buffer(.05)] if len(b_)==1 else [bat[x].buffer(.05) for x in b_])))
        if S.is_empty: continue
        # la pointe : arrondie ; ce qui est trop etroit et sans denivele redevient chaussee
        Op=pur(S.buffer(-.42).buffer(.42,quad_segs=6)); reste=dif(S,Op.buffer(.01)); garde=[]; F=[]; ouvert=shapely.difference(S.boundary,RR.buffer(.05)).buffer(.01)
        for p in polys(reste):
            if p.area<.01: continue
            c=p.representative_point(); i=K.query([c.x,c.y])[1]; coin=p.area<.4 and p.intersection(ouvert).area>.0008; (garde if coin or zh[i]-zb[i]>=.4 else F).append(p)      # coin : bout ouvert sur un trottoir, garde carre
        S=uni([Op]+[p.buffer(.012) for p in garde]) if garde else Op; S=dif(S,RR); S=pur(uni([p for p in polys(S) if p.area>.6]))
        if S.is_empty: continue
        S=pur(shapely.segmentize(S.simplify(.01),1.))      # memes sommets des deux cotes du raccord avec le trottoir voisin
        B=uni([d['L'] for d in L_]); B=pur(B.buffer(.4,join_style='mitre',mitre_limit=2.).buffer(-.4,join_style='mitre',mitre_limit=2.)); U=pur(dif(S,B.buffer(.03))); U=pur(uni([p for p in polys(U.buffer(-.04).buffer(.04,join_style='mitre')) if p.area>.12])); U=inter(U,S) if not U.is_empty else U
        if U.is_empty: continue
        O.append(dict(S=S,U=U,B=dif(S,U),F=[p for p in F if p.distance(RR)<.05],RR=RR,RH=RH,RB=RB,K=K,ref=ref,zb=zb,zh=zh,kb=G['kb'],kh=G['kh'],meme=G['meme'],mat=G['mat'],suites=L_))
    return O
