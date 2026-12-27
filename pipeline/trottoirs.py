"""Trottoirs, bordures, ilots et ronds-points.
Les bandes de trottoir de toutes les rues d'un meme niveau sont reunies en une seule surface, privee de la chaussee et des immeubles : ni trou,
ni manque aux carrefours, ni recouvrement. Travail par carreaux de 20 m, decoupes exactement ; un carreau est separe en niveaux (pont, lacets)."""
import multiprocessing as mp, collections, numpy as np, numba as nb, mapbox_earcut as ec
from scipy.spatial import cKDTree
from common import *
import grillage
from surface import NX,NY,C,_grid
import separations, raccords, place
TU=20.; HB=.15; LB=.17; CANI=.3      # carreau, hauteur et largeur de bordure, caniveau
mitre=dict(join_style='mitre',mitre_limit=2.)
def polys(g_):
    if g_ is None or g_.is_empty: return []
    if g_.geom_type=='Polygon': return [g_]
    return [p for q in getattr(g_,'geoms',[]) for p in polys(q)]
def pur(g_):
    """ne garde que les surfaces (les contacts laissent parfois des points ou des lignes)"""
    return g_ if g_.geom_type in('Polygon','MultiPolygon') else shapely.MultiPolygon(polys(g_))
def purs(a): return np.array([pur(g_) for g_ in np.atleast_1d(a)],dtype=object)
def _op(f):
    def g_(a,b):
        for gr in(.001,.002,None):      # decoupe sur une grille d'un millimetre ; autre grille en cas de refus
            try: return purs(f(a,b,grid_size=gr)) if isinstance(a,np.ndarray) else pur(f(a,b,grid_size=gr))
            except shapely.GEOSException: a,b=(purs(shapely.make_valid(a)) if isinstance(a,np.ndarray) else pur(shapely.make_valid(a))),pur(shapely.make_valid(b))
        raise ValueError('decoupe impossible')
    return g_
dif,inter=_op(shapely.difference),_op(shapely.intersection)
def uni(L):
    L=[q for g_ in L for q in polys(g_)]
    try: return pur(shapely.union_all(L,grid_size=.001))
    except shapely.GEOSException: return pur(shapely.union_all([shapely.make_valid(q).buffer(0) for q in L]))
def lignes(g_):
    if g_.is_empty: return []
    if g_.geom_type in('LineString','LinearRing'): return [np.array(g_.coords)]
    return [p for q in getattr(g_,'geoms',[]) for p in lignes(q)]
def triangule(g_):
    """triangles (n,3,2), sens trigo"""
    O=[]
    for p in polys(g_):
        if p.area<2e-4: continue
        a=[np.array(r_.coords)[:-1,:2] for r_ in(p.exterior,*p.interiors)]; a=[x for x in a if len(x)>2]
        if not a: continue
        v=np.concatenate(a); i=ec.triangulate_float64(v,np.cumsum([len(x) for x in a]).astype('u4')); t=v[i].reshape(-1,3,2)
        s=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); t[s<0]=t[s<0][:,::-1]; O.append(t[np.abs(s)>2e-5])
    return np.concatenate(O) if O else np.zeros((0,3,2))
# ---------- altitude hors chaussee : celle des bords de chaussee voisins, ponderee par la distance (continue autour des carrefours)
K=8
@nb.njit(parallel=True,cache=True)
def _bords(P,A,B,TA,TB,E,h,w,S0,S1,c,o,rm,ex,zo):
    n_=len(P); F=np.zeros((n_,K,3)); D=np.full((n_,K),1e9); S=np.zeros((n_,K)); I=np.full((n_,K),-1,np.int64)
    for i in nb.prange(n_):
        x,y,z=P[i,0],P[i,1],P[i,2]; a=min(max(int((x-X0)/C),0),NX-1); b=min(max(int((y-Y0)/C),0),NY-1)
        for m in range(c[a*NY+b],c[a*NY+b+1]):
            j=o[m]; p=(x-A[j,0])*TA[j,0]+(y-A[j,1])*TA[j,1]; q=(x-B[j,0])*TB[j,0]+(y-B[j,1])*TB[j,1]
            if p<0 and not E[j]&1: continue
            if q>0 and not E[j]&2: continue
            t=0. if p<=0 else 1. if q>=0 else p/(p-q); fx=A[j,0]+(B[j,0]-A[j,0])*t; fy=A[j,1]+(B[j,1]-A[j,1])*t; zz=A[j,2]+(B[j,2]-A[j,2])*t; hh=h[j,0]+(h[j,1]-h[j,0])*t
            if abs(zz-z)>2.3 or abs(zz-zo[i])<abs(zz-z): continue
            if ex[w[j]]: continue
            d=np.hypot(x-fx,y-fy); e=max(0.,d-hh)
            if e>rm: continue
            r=1. if d<=hh else hh/d; k=-1; pire=0
            for u in range(K):
                if I[i,u]==w[j]: k=u; break
                if D[i,u]>D[i,pire]: pire=u
            if k<0:
                if e>=D[i,pire]: continue
                k=pire; D[i,k]=1e9; I[i,k]=w[j]
            if e<D[i,k] or (e==D[i,k] and d<S[i,k]*0): D[i,k]=e; F[i,k,0]=fx+(x-fx)*r; F[i,k,1]=fy+(y-fy)*r; F[i,k,2]=zz; S[i,k]=S0[j]+(S1[j]-S0[j])*t
    return F,D,S
class Bords:
    def __init__(s,SF,V,rm=9.):
        s.SF,s.rm=SF,rm; s.S0=np.concatenate([w['s'][:-1] for w in V]); s.S1=np.concatenate([w['s'][1:] for w in V]); r=SF.h.max(1)+rm+1; f=lambda v,o,n:np.clip(((v-o)/C).astype(int),0,n-1)
        s.c,s.o=_grid(f(np.minimum(SF.A[:,0],SF.B[:,0])-r,X0,NX),f(np.maximum(SF.A[:,0],SF.B[:,0])+r,X0,NX),f(np.minimum(SF.A[:,1],SF.B[:,1])-r,Y0,NY),f(np.maximum(SF.A[:,1],SF.B[:,1])+r,Y0,NY))
    def __call__(s,P,zr,sauf=(),autre=None):
        """altitude de la chaussee prolongee en P (n,2), pres du niveau zr (sauf : voies a ignorer ; autre : niveau a ne pas confondre) ; abscisse le long de la voie la plus proche"""
        if not len(P): return np.zeros(0),np.zeros(0)
        SF=s.SF; ex=np.zeros(int(SF.w.max())+1,bool); ex[[k for k in sauf]]=True; F,D,S=_bords(np.ascontiguousarray(np.c_[P,zr],'f8'),SF.A,SF.B,SF.TA,SF.TB,SF.E,SF.h,SF.w,s.S0,s.S1,s.c,s.o,s.rm,ex,np.full(len(P),1e9) if autre is None else np.ascontiguousarray(autre,'f8')); ok=D<1e8; Z=np.zeros(D.shape); Z[ok]=SF.z(F[ok]); W_=np.where(ok,(D+.03)**-4.5,0); T=W_.sum(1)
        return np.where(T>0,(W_*Z).sum(1)/np.maximum(T,1e-12),zr),S[np.arange(len(P)),D.argmin(1)]
# ---------- un carreau
G={}
def _groupes(ids):
    """pieces du carreau reunies par niveau"""
    g_,z=G['route'][ids],G['z'][ids]; n=len(ids); t=shapely.STRtree(g_); a,b=t.query(shapely.buffer(g_,.05),predicate='intersects'); d=np.abs(z[a]-z[b]); u=np.arange(n)
    def f(i):
        while u[i]!=i: u[i]=u[u[i]]; i=u[i]
        return i
    for i,j in zip(a[d<2.4],b[d<2.4]): u[f(i)]=f(j)
    r=np.array([f(i) for i in range(n)]); O=[]
    for k in np.unique(r):
        m=np.where(r==k)[0]; s=set(m.tolist()); conf=any(d[q]>=2.4 and a[q] in s and b[q] in s for q in range(len(a)))
        if not conf: O.append((m,m)); continue
        for v in np.unique(G['voie'][ids[m]]):      # lacets superposes : voie par voie
            e=m[G['voie'][ids[m]]==v]; O.append((e,np.array([q for q in m if np.abs(z[e]-z[q]).min()<2.4])))
    return O
def _carreau(cle):
    ix,iy=cle; x,y=X0+ix*TU,Y0+iy*TU; box=shapely.box(x,y,x+TU,y+TU); large=box.buffer(3.,**mitre); ids=np.sort(G['TR'].query(large,predicate='intersects'))
    if not len(ids): return None
    bat=uni(G['bat'][G['TB'].query(large)]); ilo=G['TI'].query(large); S_=[]; faits=[]
    for eb,er in _groupes(ids):
        eb,er=ids[eb],ids[er]; bandes=[(b_,m_) for i in eb for b_,m_ in G['bandes'][i]]; se=set(er.tolist())
        if bandes:      # chaussees d'un autre groupe, un peu plus haut ou plus bas : le trottoir s'arrete a leur bord
            bandes=[]
            for i in eb:
                for b_,m_ in G['bandes'][i]:
                    q=[k for k in G['TR'].query(b_,predicate='intersects') if k not in se and not G['tun'][k] and abs(G['z'][k]-G['z'][i])<(2.6 if G['pont'][k if G['z'][k]>G['z'][i] else i] else 6.5)]
                    if q: b_=pur(dif(b_,uni(purs(G['route'][q]))))
                    if not b_.is_empty: bandes.append((b_,m_))
        RR=pur(uni(purs(inter(G['route'][er],large)))); zl=G['z'][er]; zm=float(np.median(zl))
        il=[k for k in ilo if min(np.abs(zl-y_).min() for y_ in G['ilz'][k])<2.4]; IL=uni([G['ilots'][k] for k in il]) if il else None; IM=uni([G['ilots'][k].buffer(.3 if k<G['nil'] else .003) for k in il]) if il else None
        # carrefours : le bord de chaussee suit un arrondi au lieu d'un angle vif
        F=dif(RR.buffer(3.2,quad_segs=5).buffer(-3.2,quad_segs=5),RR)
        F=dif(F,bat.buffer(.02) if IL is None else uni([bat.buffer(.02),IM])); F=uni([p for p in polys(F) if .02<p.area<9 and p.distance(RR)<.01 and p.centroid.distance(box)<4]) if not F.is_empty else F
        if not F.is_empty: RR=uni([RR,F.buffer(.004,**mitre)])
        c=dict(z=zm,pz=np.c_[shapely.get_coordinates(shapely.centroid(G['route'][er])),zl]); fi=inter(F,box); c['fond']=triangule(fi)
        if bandes:
            b_=purs(inter(np.array([q for q,_ in bandes],dtype=object),large)); SS=uni(b_); pris=[RR,bat.buffer(-.12)]+([IL] if IL is not None else [])+[g_ for g_,z_ in faits if np.abs(zl-z_).min()<2.4]; PR=uni(pris)
            A=pur(dif(SS,PR)); A=dif(uni([A.buffer(.32,**mitre).buffer(-.32,**mitre),A.buffer(1.1,quad_segs=4).buffer(-1.1,quad_segs=4)]),PR)      # fentes et decrochements combles
            A=pur(A).buffer(-.17,**mitre).buffer(.17,**mitre); A=A.simplify(.004); W_=uni([A,PR]+([IL] if IL is not None else [])); tr_=[q for q in(shapely.Polygon(r_) for p in polys(W_) for r_ in p.interiors) if .001<q.area<16]
            if tr_: A=uni([A]+[q.buffer(.01,**mitre) for q in tr_])      # petits vides enclaves entre trottoirs et chaussees : paves
            A=dif(A,PR); A=uni([p for p in polys(A) if p.area>.5 or p.distance(box.exterior)<3 and p.area>.1])
            if A.is_empty: S_.append(c); continue
            faits.append((A,zm)); bord=A.buffer(.02); Kp=pur(inter(A,RR.buffer(LB,**mitre))); T=dif(A,Kp)
            mats=sorted({m for _,m in bandes})
            for m_ in mats:
                q=uni(purs(inter(np.array([p for p,m in bandes if m==m_],dtype=object),large))).buffer(.35,**mitre)
                t_=T if m_==mats[-1] else pur(inter(T,q)); T=pur(dif(T,q)); c[m_]=triangule(inter(t_,box))
            r_=pur(inter(Kp,box)); rw=G['rouge'][G['TW'].query(large)] if len(G['rouge']) else []
            if len(rw): rw=pur(uni(rw)); c['bordrouge']=triangule(inter(r_,rw)); r_=dif(r_,rw)
            c['dessus']=triangule(r_); cb=inter(box,bord); f_=lignes(shapely.intersection(RR.boundary,cb)); c['face']=np.concatenate([np.stack([l[:-1],l[1:]],1) for l in f_]) if f_ else np.zeros((0,2,2))
            if len(c['face']):      # oriente : chaussee a gauche
                a,b=c['face'][:,0],c['face'][:,1]; e=b-a; L=np.hypot(*e.T); m=L>1e-3; a,b,e,L=a[m],b[m],e[m],L[m]; q=(a+b)/2+np.c_[-e[:,1],e[:,0]]/L[:,None]*.03; k=shapely.intersects_xy(RR,*q.T); c['face']=np.stack([np.where(k[:,None],a,b),np.where(k[:,None],b,a)],1)
            c['cani']=triangule(inter(inter(RR,A.buffer(CANI,quad_segs=2)),box))
            ex=shapely.difference(shapely.intersection(A.boundary,box),uni([RR.buffer(.04),bat]+([IL.buffer(.05)] if IL is not None else []))); f_=lignes(ex); j_=np.concatenate([np.stack([l[:-1],l[1:]],1) for l in f_]) if f_ else np.zeros((0,2,2))
            if len(j_):      # trottoir a gauche, vide a droite
                a,b=j_[:,0],j_[:,1]; e=b-a; L=np.hypot(*e.T); m=L>1e-3; a,b,e,L=a[m],b[m],e[m],L[m]; q=(a+b)/2+np.c_[-e[:,1],e[:,0]]/L[:,None]*.03; k=shapely.intersects_xy(A,*q.T); j_=np.stack([np.where(k[:,None],a,b),np.where(k[:,None],b,a)],1)
            c['jupe']=j_
            gx,gy=np.meshgrid(np.arange(np.ceil(x/R),np.ceil((x+TU)/R))*R+R/2,np.arange(np.ceil(y/R),np.ceil((y+TU)/R))*R+R/2); q=np.c_[gx.ravel(),gy.ravel()]; m=shapely.intersects_xy(A.buffer(.15),*q.T); c['sol']=q[m]; c['abord']=q[~m&shapely.intersects_xy(A.buffer(.95),*q.T)]; c['masque']=q[shapely.intersects_xy(A,*q.T)]
        if not fi.is_empty: gx,gy=np.meshgrid(np.arange(np.ceil(x/R),np.ceil((x+TU)/R))*R+R/2,np.arange(np.ceil(y/R),np.ceil((y+TU)/R))*R+R/2); q=np.c_[gx.ravel(),gy.ravel()]; c['solfond']=q[shapely.intersects_xy(fi.buffer(.35),*q.T)]
        S_.append(c)
    # chaque point recoit le niveau de la piece de chaussee la plus proche dans son groupe
    for c in S_:
        t=cKDTree(c['pz'][:,:2])
        for k in list(c):
            if k in('z','pz') or not len(c[k]): continue
            v=c[k].reshape(-1,2); c[k]=(c[k],c['pz'][t.query(v)[1],2])
        del c['pz']
    return S_
def _essai(cle):
    try: return _carreau(cle)
    except Exception as e: return repr(e)[:160]
# ---------- ilots : surfaces fermees entre des chaussees
def anneaux(V):
    """ilot central regulier de chaque rond-point : l'interieur de l'anneau moins sa chaussee"""
    R_=[w for w in V if w['t'].get('junction') in('roundabout','circular') and not w['tun']]
    if not R_: return []
    L=[shapely.linestrings(w['q'][:,:2]) for w in R_]; O=[]
    for e in polys(shapely.union_all([l.buffer(.3) for l in L])):
        if not e.interiors: continue
        T=max((shapely.Polygon(i) for i in e.interiors),key=lambda p:p.area).buffer(.3); k=[i for i,l in enumerate(L) if e.intersects(l)]
        if T.area>2600: continue
        zz=np.concatenate([R_[i]['q'][:,2] for i in k]); hm=float(np.median(np.concatenate([R_[i]['h'] for i in k])))
        if np.ptp(zz)>4: continue
        C=T.difference(shapely.union_all([L[i].buffer(min(float(np.median(R_[i]['h'])),hm+.6),quad_segs=12) for i in k])); C=C.buffer(-1.).buffer(1.,quad_segs=8); C=max(polys(C),key=lambda p:p.area,default=None)
        if C is not None and C.area>5 and 4*np.pi*C.area/C.length**2>.55: O.append((C,float(np.median(zz))))
    return O
def ilots(route,z,tun,V,KT,aP,aH,aT,aK,bat,TB):
    FI=[]      # les rues qui arrivent ne mordent plus sur l'ilot central
    for C,zc in anneaux(V):
        q=TB.query(C,predicate='intersects')
        if len(q) and shapely.area(shapely.intersection(shapely.union_all(bat[q]),C))>.04*C.area: continue
        for i in shapely.STRtree(route).query(C,predicate='intersects'):
            if not tun[i] and abs(z[i]-zc)<2.5: route[i]=route[i].difference(C)
        FI.append((C,zc))
    U=shapely.union_all(route[~tun],grid_size=.001); O=[]; rnd={w['k'] for w in V if w['t'].get('junction') in('roundabout','circular')}
    trous=[shapely.Polygon(r_) for p in polys(U) for r_ in p.interiors]
    for C,zc in FI:
        x=[p for p in trous if p.intersects(C) and p.intersection(C).area>.3]; P_=max(polys(shapely.union_all([C]+[p for p in x if p.area<2.5*C.area+40])),key=lambda p:p.area)
        trous=[p for p in trous if not any(p is y for y in x)]; O.append(dict(p=P_,qf=C,z=zc,rond=True,aire=C.area))
    for p in trous:
        if not .3<p.area<2600: continue
        b=np.array(p.exterior.coords)[:-1,:2]; b=np.array(p.exterior.segmentize(1.).coords)[:-1,:2]; d,j=KT.query(b,k=24,distance_upper_bound=13); ok=np.isfinite(d); j=np.where(ok,j,0); v=b[:,None]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0]); m=ok&(al<1.2)&(np.abs(la-aH[j])<.35)
        if not m.any(1).mean()>.6: continue
        i=m.argmax(1)[m.any(1)]; jj=j[m.any(1),i]; zz=aP[jj,2]; X=np.c_[b[m.any(1)]-b.mean(0),np.ones(len(zz))]; r_=zz-(X*np.linalg.lstsq(X,zz,rcond=None)[0]).sum(1)
        if np.abs(r_).max()>.9 or np.ptp(zz)>6: continue
        q=TB.query(p,predicate='intersects')
        if len(q) and shapely.area(shapely.intersection(shapely.union_all(bat[q]),p))>.04*p.area: continue
        R_=float(np.mean([k in rnd for k in aK[jj]])); circ=4*np.pi*p.area/p.length**2; rond=R_>.8 and circ>.72 and p.area>9
        if p.area>300 and not rond: continue
        O.append(dict(p=p,z=float(np.median(zz)),rond=rond,aire=p.area))
    return O
def continuer(V,W2,bdist,st,trou=160.):
    """le trottoir ne s'interrompt pas : les manques de moins de 160 m entre deux trottoirs sont combles, les changements de largeur sont progressifs"""
    N=raccords.noeuds(V); S={}      # suite de chaque bout de voie, et cote correspondant
    for u,e,v,f in raccords.suites(N):
        c=float(raccords.sort(u,e)@raccords.sort(v,f))
        if (u['k'],e) not in S or c<S[u['k'],e][0]: S[u['k'],e]=(c,v['k'],f)
    vois=lambda k,e,sd:None if (k,e) not in S else (S[k,e][1],S[k,e][2],sd if (e==0)!=(S[k,e][2]==0) else -sd)
    exclu=lambda w:w['hc'] in('motorway','motorway_link','trunk','trunk_link','service') or bool(w['t'].get('junction'))
    a=lambda k,sd:V[k]['tun'] or np.median(W2[k,sd])>=1.2; vide=[(w['k'],sd) for w in V for sd in(1,-1) if not a(w['k'],sd) and not exclu(w)]; D={(k,sd,e):1e9 for k,sd in vide for e in(0,-1)}
    for _ in range(14):
        for k,sd in vide:
            for e in(0,-1):
                x=vois(k,e,sd)
                if x is None: continue
                j,f,s=x; D[k,sd,e]=0. if a(j,s) else min(D[k,sd,e],V[j]['L']+D.get((j,s,0 if f==-1 else -1),1e9))
    nb=0
    for k,sd in vide:
        w=V[k]
        if D[k,sd,0]+D[k,sd,-1]+w['L']>trou: continue
        d=sample(bdist,*(w['q'][:,:2]+w['nl']*(sd*(w['h']+.3))[:,None]).T); x=np.where(w['brg_'],1.3,np.where(d+.25<3.,d+.25,1.6)); W2[k,sd]=np.maximum(W2[k,sd],np.where(x<.45,0,x)); nb+=w['L']
    st['trottoir ajoute dans les manques (m)']=round(nb)
    P=.16
    for _ in range(8):      # elargissements en biais, y compris d'une voie a la suivante
        for w in V:
            if w['tun']: continue
            for sd in(1,-1):
                x=W2[w['k'],sd]; b=P*w['s']
                for e in(0,-1):
                    y=vois(w['k'],e,sd)
                    if y is None: continue
                    j,f,s=y; v=(float(V[j]['he'][f]-V[j]['h'][f]) if V[j]['tun'] else float(W2[j,s][f])); x[e]=min(x[e],max(v,.35))
                x=np.minimum.accumulate(x-b)+b; W2[w['k'],sd]=(np.minimum.accumulate((x+b)[::-1])[::-1])-b
def construire(V,SF,KT,aP,aH,aT,aK,bdist,bat,M,FR,inside,z_noeud):
    """ecrit les maillages ; renvoie les largeurs utiles par voie, les points de sol et le masque"""
    BZ=Bords(SF,V); st=collections.Counter(); TB=shapely.STRtree(bat); ROUGE={'Avenue des Spélugues','Avenue Princesse Grace','Boulevard Louis II','Avenue de Monte-Carlo',"Avenue d'Ostende",'Boulevard Albert 1er','Rond-Point du Portier','Avenue J.F. Kennedy'}
    CLAIR={'Boulevard Louis II','Boulevard du Larvotto','Esplanade des Pêcheurs'}; W2={}
    for w in V:
        n=len(w['q']); t=w['t']; mil=w['q'][n//2]; w['mc']=not any(p.contains(shapely.Point(mil[:2])) for p in FR); w['mat']='brique' if w['mc'] and t.get('name') not in CLAIR else 'pave'; w['mat']='parvis' if place.claire(w) else w['mat']; q=w['q']; brg=(q[:,2]-w['dtm']>1.2) if w['bri'] else np.zeros(n,bool); w['brg_']=brg
        for sd in(1,-1):
            W_=np.zeros(n)
            if not w['tun']:
                sw=t.get('sidewalk') or t.get('sidewalk:both') or ('yes' if t.get('sidewalk:left' if sd>0 else 'sidewalk:right') in('yes','separate') else None); e=q[:,:2]+w['nl']*(sd*(w['h']+.3))[:,None]; o=q[:,:2]+w['nl']*(sd*(w['h']+1.))[:,None]; d=sample(bdist,*e.T); near=sample(bdist,*o.T); urb=(near<18).mean()>.2 or w['mc']
                has=(sw in('both','yes','separate') or sw=='left' and sd>0 or sw=='right' and sd<0) if sw and not w['mc'] else (urb and w['hc'].replace('_link','') not in('service','motorway','trunk'))
                if t.get('junction') in('roundabout','circular') and sd>0: has=False
                if has: W0=2.2 if w['hc'] in('primary','secondary') else 1.7; W_=np.where(brg,1.3,np.where(d+.25<4.6,d+.25,W0)); W_=np.where(W_<.45,0,W_)
                elif urb and w['hc']!='service': W_=np.full(n,.0 if w['hc'] in('motorway','trunk') else .5); W_=np.where(d<.4,0,W_)      # sans trottoir : une bordure seule
            W2[w['k'],sd]=W_
    continuer(V,W2,bdist,st)
    # pieces de chaussee (6 m environ) et leurs bandes
    route,z,tun,voie,bandes,pont=[],[],[],[],[],[]; val=lambda p:p if p.is_valid else p.buffer(0)
    for w in V:
        q,nl,h=w['q'],w['nl'],w['h']; n=len(q); cut=list(range(0,n-1,4))+[n-1]
        if len(cut)>2 and cut[-1]-cut[-2]<2: del cut[-2]
        for a,b in zip(cut,cut[1:]):
            s=slice(a,b+1); l,r=q[s,:2]+nl[s]*h[s,None],q[s,:2]-nl[s]*h[s,None]; route.append(val(shapely.Polygon(np.r_[l,r[::-1]]))); z.append(float(q[s,2].mean())); tun.append(w['tun']); voie.append(w['k']); pont.append(bool(w['brg_'][s].any())); B_=[]
            for sd in(1,-1):
                W_=W2[w['k'],sd][s]
                if W_.max()<.1: continue
                i,o=q[s,:2]+nl[s]*(sd*(h[s]-.4))[:,None],q[s,:2]+nl[s]*(sd*(h[s]+W_))[:,None]; g_=shapely.Polygon(np.r_[i,o[::-1]]); g_=g_ if g_.is_valid else shapely.union_all([val(shapely.Polygon([i[k],i[k+1],o[k+1],o[k]])) for k in range(len(i)-1)]); B_+=place.bandes(g_,w['mat'])
            bandes.append(B_)
    # noeuds : calotte de chaussee, et secteur de trottoir la ou le tour exterieur est ouvert
    NO=collections.defaultdict(list)
    for w in V:
        for e,sg in((0,1),(-1,-1)): NO[w['idx'][e]].append((w,e,sg))
        for i in set(w['nodes'])&set(w['idx'][1:-1]): NO[i].append((w,None,0))
    for i,L in NO.items():
        E_=[x for x in L if x[1] is not None]
        if not E_: continue
        w,e,_=max(E_,key=lambda x:x[0]['h'][x[1]]); c=w['q'][e]; hm=float(w['h'][e]); 
        for w_,e_,_ in E_: route.append(shapely.Point(w_['q'][e_][:2]).buffer(float(w_['h'][e_]),quad_segs=8)); z.append(float(w_['q'][e_][2])); tun.append(w_['tun']); voie.append(w_['k']); pont.append(bool(w_['brg_'][e_])); bandes.append([])
        if len(E_)!=len(L) or any(x[0]['tun'] for x in E_): continue
        R_=[]      # rayons sortants : angle, demi-largeur, trottoir a gauche et a droite (vu du noeud)
        for w_,e_,sg in E_: t=w_['tg'][e_]*sg; g_,d_=(W2[w_['k'],sg][e_],W2[w_['k'],-sg][e_]); R_.append((np.arctan2(t[1],t[0]),float(w_['h'][e_]),g_,d_,w_['mat']))
        R_.sort(key=lambda x:x[0])
        for a,b in zip(R_,R_[1:]+R_[:1]):
            dt=(b[0]-a[0])%(2*np.pi) or 2*np.pi; o=dt-np.pi
            if o<.03 or max(a[2],b[3])<.1: continue
            u=np.linspace(0,1,max(2,int(o/.2)+2)); an=a[0]+np.pi/2+u*o; r=(a[1]+a[2])*(1-u)+(b[1]+b[3])*u; bandes[-1]+=place.bandes(val(shapely.Polygon(np.r_[[c[:2]],c[:2]+r[:,None]*np.c_[np.cos(an),np.sin(an)]])),a[4])
    route=np.array(route,dtype=object); z=np.array(z); tun=np.array(tun); voie=np.array(voie)
    aS=np.concatenate([w['s'] for w in V]); aB=np.concatenate([w['brg_']|w['tun'] for w in V]); SEP=separations.formes(V,route,z,tun,KT,aP,aH,aT,aK,aS,aB,bat,TB,W2,(uni,dif,inter,polys,pur))
    IL=ilots(route,z,tun,V,KT,aP,aH,aT,aK,bat,TB); SEP=[d for d in SEP if not any(i['rond'] and d['S'].intersection(i['p']).area>.05 for i in IL)]; ts=shapely.STRtree([d['S'] for d in SEP]); IL=[d for d in IL if not any(SEP[k]['S'].intersection(d['p']).area>.05 for k in ts.query(d['p']))]; fonds=[]; garde=[]
    for d in IL:      # pointes arrondies ; ce qui reste trop petit devient chaussee
        p=d['p']; r=.3 if d['aire']<200 else .8; q=p.buffer(-r).buffer(r,quad_segs=5); q=d.get('qf') or max(polys(q),key=lambda x:x.area,default=None)
        if q is None or q.area<1.2: fonds.append((p,d['z'])); continue
        d['q']=q; fonds.append((p.difference(q),d['z'])); garde.append(d)
    rouge=[]
    for w in V:
        if w['t'].get('name') in ROUGE and not w['tun'] and w['mc']:
            c=np.abs(np.gradient(np.unwrap(np.arctan2(w['tg'][:,1],w['tg'][:,0])))/1.5); vir=np.convolve(np.pad(c>.028,4),np.ones(9),'valid')>0      # vibreurs : dans les virages
            for a in range(0,len(vir)-1):
                if vir[a]: i=slice(a,a+2); l,r=w['q'][i,:2]+w['nl'][i]*(w['h'][i]+.9)[:,None],w['q'][i,:2]-w['nl'][i]*(w['h'][i]+.9)[:,None]; rouge.append(val(shapely.Polygon(np.r_[l,r[::-1]])))
    G.update(nil=len(IL),route=route,z=z,tun=tun,pont=np.array(pont),voie=voie,bandes=bandes,TR=shapely.STRtree(route),bat=bat,TB=TB,ilots=[d['p'] for d in IL]+[d['S'] for d in SEP],ilz=[(d['z'],) for d in IL]+[tuple(np.arange(d['zb'].min(),d['zh'].max()+1.5,1.5)) for d in SEP],TI=shapely.STRtree([d['p'] for d in IL]+[d['S'] for d in SEP]),rouge=np.array(rouge,dtype=object),TW=shapely.STRtree(rouge))
    cles=set()
    for g_,b,t in zip(route,bandes,tun):
        if t: continue
        for x0,y0,x1,y1 in [g_.bounds]+[q.bounds for q,_ in b if not q.is_empty]: cles|={(i,j) for i in range(int((x0-X0)//TU),int((x1-X0)//TU)+1) for j in range(int((y0-Y0)//TU),int((y1-Y0)//TU)+1)}
    with mp.get_context('fork').Pool(9) as pool: res=pool.map(_essai,sorted(cles),chunksize=40)
    err=[r for r in res if isinstance(r,str)]; print('carreaux',len(cles),'erreurs',len(err),err[:2]); res=[c for r in res if r and not isinstance(r,str) for c in r]
    def tas(k): L=[c[k] for c in res if k in c and len(c[k])]; return (np.concatenate([a for a,_ in L]),np.concatenate([b for _,b in L])) if L else (np.zeros((0,2)),np.zeros(0))
    T3=lambda k,dz:(lambda t,zr:(lambda zs:np.c_[t.reshape(-1,2),zs[0]+dz].reshape(-1,3,3) if len(t) else np.zeros((0,3,3)))(BZ(t.reshape(-1,2),zr)))(*tas(k))
    def bordure(mat,F_,zr,dz,h0,uv=True):
        """mur mince sous des segments (n,2,2), visible depuis leur gauche"""
        if not len(F_): return
        zz,s=BZ(F_.reshape(-1,2),zr); zz=zz.reshape(-1,2); L=np.hypot(*(F_[:,1]-F_[:,0]).T); s=s.reshape(-1,2)[:,0]; s1=s+L; a,b=F_[:,0],F_[:,1]; z3=lambda p,k,d:np.c_[p,zz[:,k]+d]
        M.quads(mat,z3(b,1,h0),z3(a,0,h0),z3(a,0,dz),z3(b,1,dz),np.c_[s1,0*s+h0],np.c_[s,0*s+h0],np.c_[s,0*s+dz],np.c_[s1,0*s+dz])
    for k,mat in(('brique','brique'),('pave','sidewalk'),('parvis','parvis')): t=T3(k,HB); M.tris(mat,t,n=(0,0,1)); st[k]=round(float(np.abs(np.cross((t[:,1]-t[:,0])[:,:2],(t[:,2]-t[:,0])[:,:2])).sum()/2)) if len(t) else 0
    def haut(k,mat):
        t,zr=tas(k)
        if len(t): zz,s=BZ(t.reshape(-1,2),zr); M.tris(mat,np.c_[t.reshape(-1,2),zz+HB].reshape(-1,3,3),uv=np.c_[s,np.full(len(s),.3)].reshape(-1,3,2),n=(0,0,1))
    haut('dessus','kerbtop'); haut('bordrouge','vibreur'); f,zr=tas('face'); fr=np.zeros(len(f),bool)
    if len(rouge) and len(f): t=shapely.STRtree(rouge); m=(f[:,0]+f[:,1])/2; fr[np.unique(t.query(shapely.points(m),predicate='intersects')[0])]=True
    z2=zr.reshape(-1,2); [bordure(mat,f[m_],z2[m_].ravel(),HB,-.06) for mat,m_ in(('kerb',~fr),('vibreur',fr))]
    M.tris('caniveau',T3('cani',.006),n=(0,0,1)); M.tris('asphalt',T3('fond',-.003),n=(0,0,1))
    j_,zr=tas('jupe'); bordure('concrete',j_[:,::-1],zr.reshape(-1,2)[:,::-1].ravel(),HB,-.6)
    # ---------- terre-pleins entre deux niveaux
    TER=[]; GR_=[]; solsep=[]; masep=[]; creux=[]
    def deco(g_,pas=9.):
        '''decoupe en morceaux courts : les triangles suivent la pente de la rue'''
        if g_.is_empty: return []
        a,b,c_,e_=g_.bounds; return [q for x in np.arange(np.floor(a/pas)*pas,c_,pas) for y in np.arange(np.floor(b/pas)*pas,e_,pas) for q in [pur(shapely.intersection(g_,shapely.box(x,y,x+pas,y+pas)))] if not q.is_empty]
    def segs(l_,dedans):
        '''segments orientes, surface dedans a gauche'''
        L=[l for l in lignes(shapely.segmentize(l_,1.5)) if len(l)>1]
        if not L: return np.zeros((0,2,2))
        f=np.concatenate([np.stack([l[:-1],l[1:]],1) for l in L]); a,b=f[:,0],f[:,1]; e=b-a; n=np.hypot(*e.T); m=n>1e-3; a,b,e,n=a[m],b[m],e[m],n[m]; q=(a+b)/2+np.c_[-e[:,1],e[:,0]]/n[:,None]*.03; k=shapely.intersects_xy(dedans,*q.T)[:,None]; return np.stack([np.where(k,a,b),np.where(k,b,a)],1)
    for d in SEP:
        U,B,RR,RH,RB=d['U'],d['B'],d['RR'],d['RH'],d['RB']; near=lambda P:d['K'].query(P)[1]
        # bout ouvert sur un trottoir ordinaire, faible ecart : les deux hauteurs se rejoignent en pente douce, sans marche
        bouts=[]; lb=5.
        for l in lignes(shapely.difference(d['S'].boundary,RR.buffer(.06))):
            g_=shapely.LineString(l)
            if g_.length>.5: i=near(np.array(g_.interpolate(.5,normalized=True).coords))[0]; (bouts.append(g_) if d['zh'][i]-d['zb'][i]<1.6 else None); lb=max(lb,5*(d['zh'][i]-d['zb'][i])) if bouts and bouts[-1] is g_ else lb
        bouts=shapely.union_all(bouts) if bouts else None
        def fond_(P,r):
            if bouts is None or not len(P): return r
            k=np.clip(shapely.distance(bouts,shapely.points(P))/lb,0,1); m=k<1; k=k*k*(3-2*k)
            if m.any(): i=near(P[m]); z_=r[0].copy(); z_[m]=k[m]*z_[m]+(1-k[m])*BZ(P[m],(d['zh'][i]+d['zb'][i])/2)[0]; r=(z_,r[1])
            return r
        def zU(P): i=near(P); return fond_(P,BZ(P,d['zh'][i],() if d['meme'] else d['kb'],np.where(d['zh'][i]-d['zb'][i]>.4,d['zb'][i],1e9)))
        def zB(P): i=near(P); return fond_(P,BZ(P,d['zb'][i],() if d['meme'] else d['kh'],np.where(d['zh'][i]-d['zb'][i]>.4,d['zh'][i],1e9)))
        def nappe(g_,mat,f,dz,uvs=False):
            for q in deco(g_):
                t=triangule(q)
                if not len(t): continue
                v=t.reshape(-1,2); zz,s=f(v); M.tris(mat,np.c_[v,zz+dz].reshape(-1,3,3),uv=np.c_[s,np.full(len(s),.3)].reshape(-1,3,2) if uvs else None,n=(0,0,1))
        def pan(F_,mat,zh_,zb_,dessous):
            '''pan vertical sous des segments, visible depuis leur droite'''
            if not len(F_): return
            a,b=F_[:,0],F_[:,1]; L=np.hypot(*(b-a).T); s=dessous; M.quads(mat,np.c_[a,zb_[:,0]],np.c_[b,zb_[:,1]],np.c_[b,zh_[:,1]],np.c_[a,zh_[:,0]],np.c_[s,zb_[:,0]],np.c_[s+L,zb_[:,1]],np.c_[s+L,zh_[:,1]],np.c_[s,zh_[:,0]])
        mat='brique' if d['mat']=='brique' else 'sidewalk'; mur=shapely.intersection(U.boundary,uni([B.buffer(.012),RB.buffer(.015)])); Wm=segs(mur,U)
        if len(Wm):
            v=Wm.reshape(-1,2); hu,hb=zU(v)[0],zB(v)[0]; dh=(hu-hb).reshape(-1,2); cop=shapely.union_all([shapely.LineString(x) for x,y in zip(Wm,dh) if y.max()>.3]) if (dh.max(1)>.3).any() else None
        cop=pur(inter(U,cop.buffer(.3,quad_segs=2))) if len(Wm) and cop is not None else shapely.Polygon()
        for g_,f in((U,zU),(B,zB)):
            if g_.is_empty: continue
            k_=pur(inter(g_,RR.buffer(LB,join_style='mitre',mitre_limit=2.))); r_=dif(g_,k_); nappe(k_,'kerbtop',f,HB,True)
            if g_ is U and not cop.is_empty: c_=pur(inter(r_,cop)); nappe(c_,'kerbtop',f,HB+.03,True); r_=dif(r_,c_)
            nappe(r_,mat,f,HB); F_=segs(shapely.intersection(g_.boundary,(RH if g_ is U else RR).buffer(.015)),g_)
            if len(F_): zz,s=f(F_.reshape(-1,2)); zz=zz.reshape(-1,2); pan(F_,'kerb',zz+HB,zz-.06,s.reshape(-1,2)[:,0])
            j_=shapely.difference(g_.boundary,shapely.union_all([RR.buffer(.02),(B if g_ is U else U).buffer(.015)])); F_=segs(j_,g_)
            if len(F_):
                zz,s=f(F_.reshape(-1,2)); b_=zB(F_.reshape(-1,2))[0]; pan(F_,'stone' if g_ is U else 'concrete',zz.reshape(-1,2)+HB,np.minimum(b_,zz).reshape(-1,2)-.5,s.reshape(-1,2)[:,0])
        pt=[p.buffer(.01) for p in d['F']]; nappe(pur(inter(dif(uni([RB]+pt),RH),d['S'].buffer(CANI,quad_segs=4))),'caniveau',zB,.006)
        if not U.is_empty: nappe(pur(inter(RH,U.buffer(CANI,quad_segs=4))),'caniveau',zU,.006)
        for p in d['F']: nappe(p.buffer(.01),'asphalt',lambda P:BZ(P,(d['zh'][near(P)]+d['zb'][near(P)])/2),-.003)
        if len(Wm):
            v=Wm.reshape(-1,2); hu=hu.reshape(-1,2); hb=hb.reshape(-1,2); s=zU(v)[1].reshape(-1,2)[:,0]; m=dh.max(1)>-9; h1=np.maximum(hu,hb)
            for mt,k in(('kerb',m&(dh.max(1)<=.3)),('stone',m&(dh.max(1)>.3))): pan(Wm[k],mt,h1[k]+HB+(.03 if mt=='stone' else 0),hb[k]+HB-.25,s[k])
            # grillage : sur le couronnement, des que l'ecart depasse 50 cm
            k=grillage.continu(Wm,dh); st['mur entre deux rues (m)']+=int(np.hypot(*(Wm[m][:,1]-Wm[m][:,0]).T).sum())
            if k.any(): GR_.append((Wm[k],hu[k]+HB+.03))
        for p,f in((U,zU),(B,zB)):
            for g_ in polys(p):
                x=np.array(g_.simplify(.05).exterior.coords)[:-1]; a,b,c_,e_=g_.bounds; i=np.unique(near(np.array(shapely.segmentize(g_.exterior,1.).coords))); r=d['ref'][i]; TER.append(dict(p=[[round(float(u-OX),2),round(float(OY-y),2)] for u,y in x],h=p is U,q=[[round(float(u-OX),2),round(float(OY-y),2),round(float(q_),2)] for (u,y),q_ in zip(r,f(r)[0])]))
        a,b,c_,e_=d['S'].bounds; gx,gy=np.meshgrid(np.arange(np.floor(a/R)-2,np.ceil(c_/R)+3)*R+R/2,np.arange(np.floor(b/R)-2,np.ceil(e_/R)+3)*R+R/2); v=np.c_[gx.ravel(),gy.ravel()]; x=v[shapely.intersects_xy(d['S'].buffer(.3),*v.T)]; solsep.append(np.c_[x,np.minimum(zB(x)[0],zU(x)[0])-.12,np.full(len(x),28.)]); 
        x=v[shapely.intersects_xy(pur(shapely.union(d['S'],inter(RR,d['S'].buffer(1.7)))),*v.T)]; i=near(x); creux.append(np.c_[x,np.minimum(d['zb'][i],d['zh'][i])-.35]); masep.append(v[shapely.intersects_xy(d['S'],*v.T)])
    st['terre-pleins']=len(SEP); TS=shapely.STRtree([d['S'] for d in SEP])
    for w in V:      # cotes de rue bordes par un terre-plein : ni parapet ni soutenement a ajouter
        for sd in(1,-1):
            m=np.zeros(len(w['q']),bool)
            if not w['tun']:
                x=w['q'][:,:2]+w['nl']*(sd*(w['h']+.2))[:,None]
                for i,k in zip(*TS.query(shapely.points(x),predicate='intersects')): d=SEP[k]; r=d['K'].query(x[i])[1]; m[i]|=min(abs(w['q'][i,2]-d['zb'][r]),abs(w['q'][i,2]-d['zh'][r]))<1.2
            w['sep%d'%sd]=m
    # ---------- ilots et ronds-points
    sol=[(*tas('sol'),-.06,30.),(*tas('abord'),.09,45.),(*tas('solfond'),-.12,1.)]; masque=[tas('masque')[0]]; RD=[]
    for g_,zi in fonds:
        t=triangule(g_)
        if len(t): zz,_=BZ(t.reshape(-1,2),np.full(len(t)*3,zi)); M.tris('asphalt',np.c_[t.reshape(-1,2),zz-.003].reshape(-1,3,3),n=(0,0,1))
    for d in garde:
        q=d['q']; zi=d['z']; hb=.2 if d['rond'] else HB; lb=.34 if d['rond'] else LB; b=np.array(shapely.geometry.polygon.orient(q.segmentize(1.5)).exterior.coords)[:,:2]; F_=np.stack([b[1:],b[:-1]],1); bordure('kerb',F_,np.full(len(F_)*2,zi),hb,-.06); C_=q.buffer(CANI).difference(q); K_=q.difference(q.buffer(-lb)); I_=q.buffer(-lb)
        def pose(g_,mat,dz,bosse=0.,uvs=False):
            t=triangule(g_)
            if not len(t): return
            v=t.reshape(-1,2); zz,s=BZ(v,np.full(len(v),zi)); 
            if bosse: e=shapely.distance(q.exterior,shapely.points(v)); zz=zz+bosse*np.minimum(1,np.maximum(0,e-lb)/2.6)**.7
            M.tris(mat,np.c_[v,zz+dz].reshape(-1,3,3),uv=np.c_[s,np.full(len(s),.3)].reshape(-1,3,2) if uvs else None,n=None if bosse else (0,0,1))
        pose(C_,'caniveau',.006); pose(K_,'kerbtop',hb,uvs=True); plante=d['rond'] or d['aire']>45; d['plante']=bool(plante)
        if plante:      # massif : anneaux successifs, legerement bombes
            x=I_; bo=min(.5,.1*np.sqrt(d['aire'])) if d['rond'] else .12
            for k in range(6):
                y=x.buffer(-.9) if k<5 else shapely.Polygon()
                pose(x.difference(y),'massif',hb+.02,bo); x=y
                if x.is_empty: break
        else: pose(I_,'brique',hb)
        c=q.representative_point() if not d['rond'] else q.centroid; r=float(q.exterior.distance(c)); zc=float(BZ(np.array([[c.x,c.y]]),np.array([zi]))[0][0])
        RD.append(dict(x=c.x,y=c.y,z=zc+hb+(min(.5,.1*np.sqrt(d['aire'])) if d['rond'] else .12 if plante else 0),r=r,rond=d['rond'],plante=bool(plante),aire=round(d['aire'],1),p=[[round(float(a),2),round(float(e),2)] for a,e in np.array(q.simplify(.06).exterior.coords)[:-1]]))
        a,b_,c_,e_=q.bounds; gx,gy=np.meshgrid(np.arange(np.floor(a/R),np.ceil(c_/R)+1)*R+R/2,np.arange(np.floor(b_/R),np.ceil(e_/R)+1)*R+R/2); v=np.c_[gx.ravel(),gy.ravel()]; m=shapely.intersects_xy(q.buffer(.2),*v.T); sol.append((v[m],np.full(int(m.sum()),zi),.02,30.)); masque.append(v[shapely.intersects_xy(q,*v.T)])
    for g_,zi in fonds:
        if g_.is_empty: continue
        a,b_,c_,e_=g_.bounds; gx,gy=np.meshgrid(np.arange(np.floor(a/R),np.ceil(c_/R)+1)*R+R/2,np.arange(np.floor(b_/R),np.ceil(e_/R)+1)*R+R/2); v=np.c_[gx.ravel(),gy.ravel()]; m=shapely.intersects_xy(g_.buffer(.35),*v.T); sol.append((v[m],np.full(int(m.sum()),zi),-.12,1.))
    FL=list(solsep); masque+=masep
    for p,zr,dz,pr in sol:
        if len(p): zz,_=BZ(p,zr); FL.append(np.column_stack([p,zz+dz,np.full(len(p),pr)]))
    # largeur utile le long de chaque voie (parapets, murs, talus) : jusqu'a la premiere autre chaussee
    for w in V:
        q=w['q']
        for sd in(1,-1):
            W_=W2[w['k'],sd].copy()
            if W_.max()>0:
                for u in np.arange(.2,W_.max()+.2,.25): e=np.minimum(u,W_); m=inside(np.c_[q[:,:2]+w['nl']*(sd*(w['h']+e))[:,None],q[:,2]],w['k'],0.)&(W_>=u-.2); W_=np.where(m,np.minimum(W_,max(0,u-.25)),W_)
            w['larg%d'%sd]=np.where(W_<.25,0,W_)
    st['m de trottoir']=round(sum(1.5*float((w['larg%d'%s]>.5).sum()) for w in V for s in(1,-1))); print('trottoirs',dict(st),'| ilots',len(garde),'dont ronds-points',sum(d['rond'] for d in garde),'| petits vides bitumes',len(fonds)-len(garde)); return FL,np.concatenate(masque),RD,TER,GR_,(np.concatenate(creux) if creux else np.zeros((0,3))),tas('jupe')[0],BZ(tas('jupe')[0].reshape(-1,2),tas('jupe')[1])[0]+HB
