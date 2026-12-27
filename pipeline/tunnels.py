"""Tunnels : largeur roulable, trottoirs des deux cotes, pointes arrondies aux embranchements, balises centrales.
La chaussee d'un tunnel est elargie jusqu'a la largeur d'une vraie galerie ; deux voies du meme niveau qui se touchent ne font qu'une salle.
Seule une galerie d'un autre niveau, trop proche pour etre reliee, limite l'elargissement."""
import collections, numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from common import *
import raccords, merlouis
DZ=2.4; NIV=.5      # memes galeries : moins de 50 cm d'ecart ; au-dela, un mur les separe
from trottoirs import dif,uni,polys,pur,triangule,lignes
TR=.9; HT_=.16      # trottoir : largeur, hauteur
def cible(w):
    """demi-chaussee voulue"""
    if w['hc']=='service': return 1.9
    if w['oneway'] and w['lanes']<2: return 2.6
    return 3.6
def _limites(V,sample,mnt,bdist):
    """demi-galerie possible en chaque point des tunnels, sans percer une galerie d'un autre niveau ni sortir en facade"""
    p=np.concatenate([w['q'] for w in V]); K=np.concatenate([np.full(len(w['q']),w['k']) for w in V]); HH=np.concatenate([w['h'] for w in V]); T=cKDTree(p[:,:2]); O={}
    for w in V:
        if not w['tun']: continue
        q=w['q']; b_=sample(bdist,*q[:,:2].T); L=np.where((sample(mnt,*q[:,:2].T)-q[:,2]>4)|(b_<.5),99.,b_-.4); d,j=T.query(q[:,:2],k=90,distance_upper_bound=13); ok=np.isfinite(d); j=np.where(ok,j,0)
        dz=np.abs(p[j,2]-q[:,2][:,None]); m=ok&(K[j]!=w['k'])&(dz>.6)&(dz<3.8); O[w['k']]=(L,np.where(m,d,99.),np.where(m,HH[j],0.),np.where(m,K[j],-1),dz)
    return O
def aplanir(V,tours=160):
    """au depart d'un embranchement, les deux galeries restent au meme niveau tant qu'elles se touchent (les altitudes souterraines sont estimees : on peut les ajuster)"""
    n=[len(w['q']) for w in V]; o=np.r_[0,np.cumsum(n)]; p=np.concatenate([w['q'] for w in V]); z0=p[:,2].copy(); z=z0.copy(); K=np.repeat(np.arange(len(V)),n); HH=np.concatenate([w['h'] for w in V]); tun=np.repeat([w['tun'] for w in V],n); T=cKDTree(p[:,:2])
    N=collections.defaultdict(list)
    for k,w in enumerate(V): N[w['idx'][0]].append(o[k]); N[w['idx'][-1]].append(o[k+1]-1)
    ouvert=[np.array(L) for L in N.values() if not all(tun[i] for i in L)]; fixe=~tun; fixe[np.concatenate(ouvert)]=True; noeud=[np.array(L) for L in N.values() if len(L)>1 and all(tun[i] for i in L)]
    A=[];B=[];C=[]; ii=np.flatnonzero(tun); d,j=T.query(p[ii,:2],k=90,distance_upper_bound=10)
    for a,dd,jj in zip(ii,d,j):
        vu=set()
        for x,b in zip(dd,jj):
            if not np.isfinite(x) or x>HH[a]+HH[b]+.5: break
            if K[b]==K[a] or K[b] in vu or abs(z0[a]-z0[b])>4.: continue
            vu.add(K[b]); A.append(a); B.append(b); C.append(.12+.4*np.clip((x-(HH[a]+HH[b]-1))/1.5,0,1))
    A,B,C=map(np.array,(A,B,C)); e0_=z0[B]-z0[A]; loin=np.abs(e0_)>2.2; po=np.where(fixe[B],1.,.5)
    for _ in range(tours):
        e=z[B]-z[A]; x=np.where(loin,-np.sign(e0_)*np.maximum(3.95-np.abs(e),0),np.sign(e)*np.maximum(np.abs(e)-C,0))*po; S=np.bincount(A,x,len(z)); c=np.bincount(A,minlength=len(z)); dl=np.where(fixe|(c==0),0,S/np.maximum(c,1)); D=z-z0+dl
        for k,w in enumerate(V):
            if w['tun']: s=slice(o[k],o[k+1]); D[s]=gaussian_filter1d(D[s],1.6,mode='nearest') if n[k]>3 else D[s]
        for L in noeud: D[L]=D[L].mean()
        D[fixe]=0
        for k,w in enumerate(V):      # raccord doux aux extremites imposees
            if w['tun'] and n[k]>4: s=slice(o[k],o[k+1]); x=D[s]; q=.08*w['s']; y=np.abs(x); y=np.minimum.accumulate(y-q)+q; y=(np.minimum.accumulate((y+q)[::-1])[::-1])-q; D[s]=np.sign(x)*y
        z=z0+D
    for k,w in enumerate(V):      # pas de rampe brutale : le profil est adouci la ou il depasse 30 %
        if not w['tun'] or n[k]<6: continue
        s=slice(o[k],o[k+1]); ds=np.maximum(np.diff(w['s']),.3)
        for _ in range(60):
            x=z[s]; m=np.abs(np.diff(x)/ds)>.3
            if not m.any(): break
            y=x.copy(); y[1:-1]=.25*x[:-2]+.5*x[1:-1]+.25*x[2:]; b=np.zeros(n[k]); b[:-1]=m; b[1:]=np.maximum(b[1:],m); b=np.minimum(1,gaussian_filter1d(b,2.)*4); z[s]=x+(y-x)*b
    e=np.abs(z[B]-z[A]); pe=max(float(np.abs(np.diff(z[o[k]:o[k+1]])/np.maximum(np.diff(w['s']),.3)).max()) for k,w in enumerate(V) if w['tun'] and n[k]>4); e0=np.abs(z0[B]-z0[A]); p0_=max(float(np.abs(np.diff(z0[o[k]:o[k+1]])/np.maximum(np.diff(w['s']),.3)).max()) for k,w in enumerate(V) if w['tun'] and n[k]>4); f=lambda e:int(((e>.6)&(e<3.8)).sum())
    print('niveaux aux embranchements : ecart >0,6 m',f(e0),'->',f(e),'points | deplacement max %.2f m, pente max %.2f -> %.2f'%(np.abs(z-z0).max(),p0_,pe))
    for k,w in enumerate(V):
        if w['tun']: w['q'][:,2]=z[o[k]:o[k+1]]
def elargir(V,sample,mnt,bdist):
    """elargit les chaussees de tunnel ; w['he'] : demi-galerie (chaussee et trottoir)"""
    a0=[float(w['h'].min()) for w in V if w['tun']]
    for w in V: w['ht']=w['h'].copy()
    for w in V:
        if w['tun']: w['h']=np.maximum(w['h'],cible(w))
    N=raccords.noeuds(V); C={w['k']:cible(w) for w in V if w['tun']}      # la galerie prend la largeur de la route qui y mene
    for _ in range(10):
        for u,e,v,f in raccords.suites(N):
            if v['tun'] and v['hc']!='service' and (u['oneway'],u['lanes'])<=(v['oneway'],v['lanes']) and u['oneway']==v['oneway']: C[v['k']]=max(C[v['k']],min(C[u['k']] if u['tun'] else float(u['ht'][e]),5.2 if v['lanes']<3 else 7.))
    for w in V:
        if w['tun']: w['h']=np.maximum(w['h'],C[w['k']])
    aplanir(V)
    for _ in range(4):
        for k,(L,D,Hv,Kv,dz) in _limites(V,sample,mnt,bdist).items():
            w=V[k]; e=np.minimum(L,np.where(D<98,np.maximum(D-Hv-.4,D*w['h'][:,None]/np.maximum(Hv+w['h'][:,None],.1)-.2),99.).min(1)); h=np.minimum(w['h'],np.maximum(e,w['ht'])); a=.08*w['s']; h=np.minimum.accumulate(h-a)+a; w['h']=(np.minimum.accumulate((h+a)[::-1])[::-1])-a
    return a0
def _doux(w,x,n=3.):
    """largeur lissee le long de la voie (parois sans ondulation), valeurs gardees aux deux bouts"""
    if len(x)<5: return x
    y=gaussian_filter1d(x,n,mode='nearest'); a=np.exp(-w['s']/4.); b=np.exp(-(w['L']-w['s'])/4.); return y+(x[0]-y[0])*a+(x[-1]-y[-1])*b
def plafonds(V,HT,sample,mnt,KT,aP,aH,aT):
    """hauteur libre w['hcl']. Le plafond est une seule surface : les galeries qui se touchent au meme niveau ont le meme,
    il varie de 10 % de pente au plus, et ne descend que sous une rue qui passe au-dessus."""
    T_=[w for w in V if w['tun']]; n=[len(w['q']) for w in T_]; o=np.r_[0,np.cumsum(n)]; p=np.concatenate([w['q'] for w in T_]); z=p[:,2]; he=np.concatenate([w['he'] for w in T_]); K=np.repeat(np.arange(len(T_)),n); nl=np.concatenate([w['nl'] for w in T_])
    U=z+np.concatenate([np.full(len(w['q']),HT(w)) for w in T_]); L=np.full(len(z),1e9)
    for u in(-1,-.5,0,.5,1):      # rues au-dessus
        x=p[:,:2]+nl*(u*he)[:,None]; d,j=KT.query(x,k=56,distance_upper_bound=13); ok=np.isfinite(d); j=np.where(ok,j,0); v=x[:,None]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0]); e=aP[j,2]-z[:,None]; m=ok&(al<1.2)&(e>4.)&(la<aH[j]+np.where(e>4.6,1.9,.6))
        L=np.minimum(L,np.where(m,aP[j,2]-.4,1e9).min(1)); sol=sample(mnt,*x.T)-.45; L=np.where(m.any(1)&(sol-z>3.3),np.minimum(L,sol),L)
    T=cKDTree(p[:,:2]); d,j=T.query(p[:,:2],k=60,distance_upper_bound=16); ok=np.isfinite(d); j=np.where(ok,j,0); a,b=np.nonzero(ok&(K[j]!=K[:,None])&(np.abs(z[j]-z[:,None])<NIV)&(d<he[:,None]+he[j]+.1)); A,B,c=a,j[a,b],.03*d[a,b]
    N=collections.defaultdict(list)
    for k,w in enumerate(T_):
        for e,i in((0,o[k]),(-1,o[k+1]-1)): N[w['idx'][e]].append(i)
    N=[np.array(x) for x in N.values() if len(x)>1]; g_=[]
    for w in T_: x=np.gradient(gaussian_filter1d(w['q'][:,2],8.,mode='nearest'),w['s']) if len(w['q'])>2 else np.zeros(len(w['q'])); x=np.maximum(.08,np.abs(x)+.03); g_.append(np.r_[0,np.cumsum((x[1:]+x[:-1])/2*np.diff(w['s']))])      # dans une longue pente, le plafond suit la route
    def etend(X):      # enveloppe superieure de pente limitee
        for _ in range(60):
            Y=X.copy()
            for k,g in enumerate(g_): s=slice(o[k],o[k+1]); x=np.maximum.accumulate(X[s]+g)-g; X[s]=np.maximum.accumulate((x-g)[::-1])[::-1]+g
            np.maximum.at(X,A,X[B]-c)
            for q in N: X[q]=X[q].max()
            if np.abs(X-Y).max()<.005: break
        return X
    C=np.minimum(etend(U),-etend(-L)); C=np.maximum(C,z+3.05); bas=0.
    for k,w in enumerate(T_): s=slice(o[k],o[k+1]); w['hcl']=_doux(w,C[s],2.)-z[s]; bas+=float((w['hcl']<HT(w)-.3).mean()*w['L'])
    print('plafonds : abaisses sous une rue sur',round(bas),'m, hauteur de %.2f a %.2f m'%(min(w['hcl'].min() for w in T_),max(w['hcl'].max() for w in T_)))
def trottoir(V,sample,mnt,bdist):
    for w in V:
        if w['tun']: w['h']=_doux(w,w['h'])
    for w in V: w['he']=w['h'].copy()
    for k,(L,D,Hv,Kv,dz) in _limites(V,sample,mnt,bdist).items():
        w=V[k]
        if w['hc']=='service': continue
        e=np.minimum(L,np.where(D<98,D-Hv-.4,99.).min(1)); t=np.clip(e-w['h'],0,TR); a=.12*w['s']; t=np.minimum.accumulate(t-a)+a; t=(np.minimum.accumulate((t+a)[::-1])[::-1])-a; w['he']=w['h']+_doux(w,np.where(t<.3,0,t))
# ---------- geometrie : chaussee, trottoirs, parois et plafond d'une meme decoupe, etanche par construction
EP=.02
class Pieces:
    """polygones avec altitude ; v : voie, t : souterrain, a : repere le long de la voie (abscisse, point, direction)"""
    def __init__(s): s.g,s.z,s.t,s.v,s.a,s.n=[],[],[],[],[],[]
    def plus(s,g,z,t,v,a,n=-1): s.g.append(g); s.z.append(float(z)); s.t.append(bool(t)); s.v.append(v); s.a.append(a); s.n.append(n)
    def fini(s): s.G=np.array(s.g,dtype=object); s.Z=np.array(s.z); s.T=np.array(s.t); s.V=np.array(s.v); s.N=np.array(s.n); s.B=shapely.buffer(s.G,.012,join_style='mitre'); s.R=shapely.STRtree(s.G); return s
    def dedans(s,p,z):
        """points a l'interieur d'une galerie souterraine du meme niveau ?"""
        a,b=s.R.query(shapely.points(p),predicate='intersects'); m=s.T[b]&(np.abs(s.Z[b]-z[a])<DZ); r=np.zeros(len(p),bool); r[a[m]]=True; return r
    def etages(s,p):
        """couples (point, altitude de la galerie qui passe la)"""
        a,b=s.R.query(shapely.points(p),predicate='intersects'); m=s.T[b]; return a[m],s.Z[b[m]]
    def comblements(s):
        """points des arrondis, hors du gabarit des voies : a vider aussi"""
        O=[]
        for i in np.flatnonzero(s.T&(s.V==-2)):
            x0,y0,x1,y1=s.G[i].bounds; x,y=np.meshgrid(np.arange(x0,x1+.4,.4),np.arange(y0,y1+.4,.4)); p=np.c_[x.ravel(),y.ravel()]; p=p[shapely.intersects_xy(s.G[i].buffer(.15),*p.T)]; O.append(np.c_[p,np.full(len(p),s.Z[i])])
        return np.concatenate(O)
    def voisins(s,g,z,i=-1,large=False):
        """pieces du meme niveau ; i : piece de reference, dont la voie et le noeud sont suivis meme en pente"""
        j=s.R.query(shapely.buffer(g,.012,quad_segs=1),predicate='intersects'); dz=np.abs(s.Z[j]-z)
        if large: return j[(dz<DZ)&(j!=i)]
        m=dz<NIV
        if i>=0: m|=(dz<1.6)&((s.V[j]==s.V[i])&(s.V[i]>=0)|(s.V[j]==-1)|np.array([s.N[i]>=0 and s.N[i] in s.E.get(v,()) or n>=0 and n in s.E.get(s.V[i],()) for v,n in zip(s.V[j],s.N[j])],bool))
        return j[m&(j!=i)]
def cloisons(V,ouverts=()):
    """deux galeries cote a cote a des niveaux differents : la paroi de chacune suit la mi-distance, d'un seul trait.
    w['lim'] : demi-largeur permise a gauche et a droite de l'axe ; il reste 30 cm de mur entre les deux"""
    T=[w for w in V if w['tun'] and len(w['q'])>1]; R=shapely.STRtree([shapely.LineString(w['q'][:,:2]) for w in T]); tot=0.
    for w in T: w['lim']=np.full((2,len(w['q'])),99.); w['ecart']=np.zeros(len(w['q']),bool)
    for x,w in enumerate(T):
        p,h=w['q'],w['he']; P=shapely.points(p[:,:2]); g=np.abs(w['s'][:,None]-w['s'][None])*.22
        for y in R.query(R.geometries[x],predicate='dwithin',distance=h.max()+9.5):
            if y==x: continue
            b=T[y]; u=shapely.line_locate_point(R.geometries[y],P); sb=np.r_[0,np.cumsum(np.hypot(*np.diff(b['q'][:,:2],axis=0).T))]; c=np.column_stack([np.interp(u,sb,b['q'][:,k]) for k in range(3)]); hb=np.interp(u,sb,b['he'])
            v=c[:,:2]-p[:,:2]; D=np.hypot(*v.T); la=(v*w['nl']).sum(1); dz=np.abs(c[:,2]-p[:,2]); m=(dz>NIV-.05)&(dz<4.2)&(D>2.)&(np.abs(la)>.75*D)&(D<h+hb+.35)
            w['ecart']|=(dz>NIV-.05)&(D<h+hb+1.7)
            for k,sg in enumerate((1,-1)):
                o=m&(la*sg>0)
                if o.any(): L=np.where(o,np.maximum(1.35,np.abs(la)*h/(h+hb)-.15),99.); w['lim'][k]=np.minimum(w['lim'][k],(L[None]+g).min(1))
    for w in T:
        for k in(0,1):
            l=np.minimum(w['lim'][k],w['he']); c=l<w['he']-.02
            if c.any(): w['lim'][k]=np.where(gaussian_filter1d(c.astype(float),1.5)>.001,np.minimum(gaussian_filter1d(l,1.5,mode='nearest'),l+.1),99.); tot+=float(c.mean()*w['L'])
    for g in jumelles(V,ouverts)[0]:      # deux baies cote a cote : place pour un pilier de 70 cm
        for (a,_),(b,j) in zip(g,g[1:]):
            meme=abs(a['c'][2]-b['c'][2])<NIV and j<-1.3
            if meme or j>=.7: continue
            for x,sd in((a,-1),(b,1)):
                w=x['w']; k=0 if sd*x['s']>0 else 1; e=x['e']; h0=min(float(w['he'][e]),float(w['lim'][k][e])); w['lim'][k]=np.minimum(w['lim'][k],max(1.35,h0-(.7-j)/2)+.12*np.abs(w['s']-w['s'][e]))
    return round(tot)
def jumelles(V,ouverts):
    """entrees voisines qui regardent du meme cote, rangees de gauche a droite : une seule facade les reunit"""
    E=[]
    for w in V:
        if w['tun'] and w['hc']!='service':
            for e,s in((0,1),(-1,-1)):
                if w['idx'][e] in ouverts: E.append(dict(w=w,e=e,s=s,c=w['q'][e],t=w['tg'][e]*s))
    def bord(a,sd):      # sd 1 : gauche en entrant
        k=0 if sd*a['s']>0 else 1; h=min(float(a['w']['he'][a['e']]),float(a['w']['lim'][k][a['e']]) if 'lim' in a['w'] else 99.); return a['c'][:2]+np.array([-a['t'][1],a['t'][0]])*sd*h
    L=[]
    for i,a in enumerate(E):
        for b in E:      # b a droite de a
            if a is b or a['t']@b['t']<.7 or abs(a['c'][2]-b['c'][2])>2.6: continue
            m=a['t']+b['t']; m=m/np.hypot(*m); r=np.array([m[1],-m[0]]); v=b['c'][:2]-a['c'][:2]
            if v@r<2. or abs(v@m)>7: continue
            g=float((bord(b,1)-bord(a,-1))@r)
            if g<3.6: L.append((v@r,a,b,g))
    sui={}; pre={}
    for d,a,b,g in sorted(L,key=lambda x:x[0]):
        if id(a) in sui or id(b) in pre: continue
        sui[id(a)]=(b,g); pre[id(b)]=a
    G=[]
    for a in E:
        if id(a) in pre or id(a) not in sui: continue
        g=[(a,None)]
        while id(g[-1][0]) in sui: g.append(sui[id(g[-1][0])])
        G.append(g)
    return G,bord
def _pieces(V,cle,KTu,ouverts):
    O=Pieces(); O.E={w['k']:(w['idx'][0],w['idx'][-1]) for w in V}; O.retrait=.2 if cle=='h' else 0.
    for w in V:
        q,h,nl=w['q'],w[cle]+EP,w['nl']; lm=w['lim']-O.retrait if 'lim' in w else np.full((2,len(q)),99.); hl,hr=np.minimum(h,lm[0]),np.minimum(h,lm[1])
        if not w['tun'] and KTu.query(q[:,:2])[0].min()>16: continue
        l=q[:,:2]+nl*hl[:,None]; r=q[:,:2]-nl*hr[:,None]
        for i in range(len(q)-1):
            g=shapely.Polygon([l[i],r[i],r[i+1],l[i+1]]); g=g if g.is_valid else shapely.convex_hull(g); d=q[i+1,:2]-q[i,:2]; O.plus(g,(q[i,2]+q[i+1,2])/2,w['tun'],w['k'],(w['s'][i],*q[i,:2],*(d/max(1e-6,np.hypot(*d)))))
        for e in(0,-1):
            t=w['tg'][e]
            if w['tun'] and w['idx'][e] in ouverts:      # la galerie reste ouverte sur toute sa largeur, trottoirs compris
                if cle=='he': n=np.array([-t[1],t[0]]); x=t*(-1 if e==0 else 1); c=q[e,:2]; m=h[e]+.03; O.plus(shapely.Polygon([c+n*m,c-n*m,c-n*m+x*.5,c+n*m+x*.5]),q[e,2],False,-1,(0,*c,*t))
                continue
            a=np.linspace(0,2*np.pi,25)[:-1]; O.plus(shapely.Polygon(q[e,:2]+min(hl[e],hr[e])*np.c_[np.cos(a),np.sin(a)]),q[e,2],w['tun'],w['k'],(w['s'][e],*q[e,:2],*t),w['idx'][e])
    return O
def _arrondis(O,V,r):
    """comble les angles rentrants entre deux galeries : la pointe de roche ou de trottoir devient un arrondi de rayon r"""
    O.fini(); W_={w['k']:w for w in V}; EC=np.array([bool(t and v>=0 and 'ecart' in W_[v] and W_[v]['ecart'][np.abs(W_[v]['s']-a[0]).argmin()]) for t,v,a in zip(O.T,O.V,O.a)])      # galeries deja separees par une cloison : rien a combler entre elles
    C=[]; N=[]; BO=shapely.union_all(O.G[O.V==-1]) if (O.V==-1).any() else None      # pas d'arrondi devant une entree
    for w in V:
        if not w['tun']: continue
        for x in np.arange(0,w['L']+3,6.):
            c=np.array([np.interp(x,w['s'],w['q'][:,j]) for j in range(3)]); p=shapely.Point(c[:2]); j=O.voisins(p.buffer(15),c[2],large=True)
            if len(set(O.V[j][O.T[j]]))<2: continue
            s=j[(O.T[j]|(O.V[j]==-1))&~EC[j]]
            if len(set(O.V[s][O.T[s]]))<2: continue
            U=shapely.union_all(O.G[s],grid_size=.001).buffer(.004); F=dif(U.buffer(r,quad_segs=10).buffer(-r+.004,quad_segs=10),U).intersection(p.buffer(7.)); s=j[~O.T[j]|EC[j]]; F=dif(pur(F),shapely.union_all(O.G[s])) if len(s) else F
            k=[i for i,(g,z) in enumerate(N) if abs(z-c[2])<2 and g.intersects(F)]
            if k: F=dif(pur(F),uni([N[i][0].buffer(.002) for i in k]))
            for g in polys(pur(F).buffer(-.004).buffer(.012,join_style='mitre')):
                if g.area>.015 and not(g.area<1. and BO and shapely.distance(BO,g.centroid)<.7): N.append((g.simplify(.004),c[2]))
    for g,z in N: O.plus(g,z,True,-2,(0,0,0,1,0))
    return O.fini(),len(N)
def _contour(O):
    """segments du bord des pieces souterraines que ne recouvre aucune autre piece du meme niveau"""
    A,B,I,U=[],[],[],[]
    for i in np.flatnonzero(O.T):
        g=O.G[i]; j=O.voisins(g,O.Z[i],i)
        if g.is_empty or g.geom_type!='Polygon': continue
        b=g.exterior; r_=~O.T[j]&(O.V[j]>=0)&(O.V[i]!=-1); k=j[r_&(np.abs(O.Z[j]-O.Z[i])<.8)]; j=j[~r_]
        if len(j): b=b.difference(shapely.union_all(O.B[j]))
        if len(k): b=b.difference(shapely.buffer(shapely.union_all(O.B[k]),-.3))      # une rue a l'air libre qui longe la galerie n'ouvre pas la paroi
        for c in lignes(b):
            if len(c)<2 or np.hypot(*np.diff(c,axis=0).T).sum()<.015: continue
            for u,v in zip(c,c[1:]):
                if np.hypot(*(v-u))>1e-3: A.append(u); B.append(v); I.append(i); U.append(g.exterior.project(shapely.Point(u)) if O.V[i]==-2 else 0)
    return np.array(A),np.array(B),np.array(I),np.array(U)
def _fentes(A,B,I,U,Z,bouches,maxi=3.):
    """referme les fentes : un bout de paroi libre rejoint le bout libre ou la paroi la plus proche"""
    E=np.concatenate([A,B]); n=len(A); z=np.r_[Z,Z]; R=shapely.STRtree(shapely.linestrings(np.stack([A,B],1))); i,j=R.query(shapely.points(E),predicate='dwithin',distance=.12); ok=(j!=i%n)&(np.abs(Z[j]-z[i])<1.2); t=np.zeros(len(E),bool); t[i[ok]]=True
    f=np.flatnonzero(~t); d,k=cKDTree(bouches[:,:2]).query(E[f]); f=f[d>bouches[k,2]+.8]; pris=set(); P,Q,K=[],[],[]
    for a in f:
        if a in pris: continue
        d=np.hypot(*(E[f]-E[a]).T); m=(d>1e-6)&(d<maxi)&(np.abs(z[f]-z[a])<1.2)&(f%n!=a%n)
        if m.any(): b=f[np.argmin(np.where(m,d,9.))]; pris|={a,b}; q=E[b]
        else:
            j=R.query(shapely.Point(E[a]),predicate='dwithin',distance=maxi); j=j[(j%n!=a%n)&(np.abs(Z[j]-z[a])<1.2)]
            if not len(j): continue
            g=R.geometries[j]; b=int(np.argmin(shapely.distance(g,shapely.Point(E[a])))); q=np.array(g[b].interpolate(g[b].project(shapely.Point(E[a]))).coords[0]); pris.add(a)
        if np.hypot(*(q-E[a]))>.02: P.append(E[a]); Q.append(q); K.append(a%n)
    if not P: return A,B,I,U,0
    K=np.array(K); return np.concatenate([A,P]),np.concatenate([B,Q]),np.r_[I,I[K]],np.r_[U,U[K]],len(P)
def enveloppe(V,SF,plafond,KT,aP,aH,aT,aK,M):
    ouverts={i for w in V if not w['tun'] for i in w['idx']}; KTu=cKDTree(np.concatenate([w['q'][:,:2] for w in V if w['tun']])); L2={w['k'] for w in V if (w['t'].get('name') or '')=='Boulevard Louis II'}
    ns=cloisons(V,ouverts); c_,g_=_pieces(V,'h',KTu,ouverts),_pieces(V,'he',KTu,ouverts); nP=len(g_.g); co=np.cumsum(np.array(g_.v)>=0)-1; CH,nc=_arrondis(c_,V,.5); GA,ng=_arrondis(g_,V,.7); V3=lambda p,z:np.column_stack([p,z])
    def alt(P,Z,tol=NIV):
        """altitude du sol, prolongee au-dela du bord de la chaussee la plus proche"""
        P=np.asarray(P,float); Z=np.asarray(Z,float); d,j=KT.query(P,k=40,distance_upper_bound=14); ok=np.isfinite(d); j=np.where(ok,j,0); la=np.where(ok&(np.abs(aP[j,2]-Z[:,None])<np.broadcast_to(tol,Z.shape)[:,None]),d-aH[j],99.); i=la.argmin(1); r=np.arange(len(P)); c,la,jj=aP[j[r,i]],la[r,i],j[r,i]; f=np.where((la>1.)&(la<90),(aH[jj]+1.)/np.maximum(d[r,i],1e-6),1.); return SF.z(np.c_[c[:,:2]+(P-c[:,:2])*f[:,None],np.where(la<90,c[:,2]*.5+Z*.5,Z)])
    def nappe(mat,L,Zp,dz,bas=False,tol=NIV,uv=None):
        n=[len(t) for t in L]; T=np.concatenate([t for t in L if len(t)]).reshape(-1,2); Z=np.repeat(Zp,np.array(n)*3); z=alt(T,Z,np.repeat(np.broadcast_to(tol,len(L)),np.array(n)*3)); z=plafond(T,z) if bas else z+dz; X=np.c_[T,z].reshape(-1,3,3); u_=None if uv is None else uv(T,np.repeat(np.arange(len(L)),np.array(n)*3)).reshape(-1,3,2); M.tris(mat,X[:,::-1] if bas else X,uv=u_ if u_ is None or not bas else u_[:,::-1],n=(0,0,-1 if bas else 1)); return X
    # sol des arrondis, trottoirs
    tolG=np.where(GA.N>=0,1.6,NIV); tolC=np.where(CH.N>=0,1.6,NIV); f=np.flatnonzero(CH.V==-2); nappe('asphalt',[triangule(g) for g in CH.G[f]],CH.Z[f],-.004)
    ti=np.flatnonzero(GA.T); T_=[]
    for i in ti:
        j=CH.voisins(GA.G[i],GA.Z[i],co[i]) if i<nP else CH.voisins(GA.G[i],GA.Z[i]); j=np.append(j,co[i]) if i<nP else j; T_.append(triangule(dif(GA.G[i],shapely.union_all(CH.B[j])) if len(j) else GA.G[i]))
    X=nappe('sidewalk',T_,GA.Z[ti],HT_,tol=tolG[ti]); aire=float(np.abs(np.cross((X[:,1]-X[:,0])[:,:2],(X[:,2]-X[:,0])[:,:2])).sum()/2)
    # bordures : la ou un trottoir longe la chaussee
    A,B,I,_=_contour(CH); m=(A+B)/2; d=(B-A)/np.hypot(*(B-A).T)[:,None]; n=np.c_[d[:,1],-d[:,0]]; s=np.where(shapely.contains_xy(CH.G[I],*(m+n*.05).T),-1,1); n=n*s[:,None]      # n : vers le trottoir
    ok=np.array([len(GA.voisins(shapely.Point(p),z))>0 and bool(GA.T[GA.voisins(shapely.Point(p),z)].any()) for p,z in zip(m+n*.22,CH.Z[I])]); A,B,d,n,s,Z,tk=A[ok],B[ok],d[ok],n[ok],s[ok],CH.Z[I][ok],tolC[I][ok]; a,b=np.where(s[:,None]>0,A,B),np.where(s[:,None]>0,B,A); za,zb=alt(a,Z,tk),alt(b,Z,tk); ha,hb=za+HT_+.004,zb+HT_+.004
    M.quads('kerb',V3(b,zb-.05),V3(a,za-.05),V3(a,ha),V3(b,hb)); M.quads('kerb',V3(b,hb),V3(a,ha),V3(a+n*.15,ha),V3(b+n*.15,hb),n=(0,0,1))
    for w in V:      # bouts de trottoir aux entrees
        for e,x in((0,-1),(-1,1)):
            if w['tun'] and w['idx'][e] in ouverts and w['he'][e]>w['h'][e]+.1:
                for sd in(1,-1): p=w['q'][e,:2]+w['nl'][e]*sd*np.array([w['h'][e],w['he'][e]])[:,None]; p=p[::-1] if sd*x>0 else p; z=alt(p,np.full(2,w['q'][e,2])); [M.quads('kerb',[[*u[0],z0-.3]],[[*u[1],z1-.3]],[[*u[1],z1+HT_]],[[*u[0],z0+HT_]]) for u,z0,z1 in((p,z[0],z[1]),(p[::-1],z[1],z[0]))]
    # parois
    A,B,I,U=_contour(GA); A,B,I,U,nf=_fentes(A,B,I,U,GA.Z[I],np.array([[*w['q'][e,:2],w['he'][e]] for w in V if w['tun'] for e in(0,-1) if w['idx'][e] in ouverts])); l=np.hypot(*(B-A).T); d=(B-A)/l[:,None]; x_=np.clip(.2*l,.02,.1)[:,None]; A,B=A-d*x_,B+d*x_; Z=GA.Z[I]; za,zb=alt(A,Z,tolG[I]),alt(B,Z,tolG[I]); zb=np.where(np.abs(za-zb)<1.2,zb,za); W=np.array(GA.a)[I]; nez=GA.V[I]==-2
    ua,ub=[np.where(nez,U+k,W[:,0]+((X_-W[:,1:3])*W[:,3:]).sum(1)) for X_,k in((A,0),(B,l))]; c=(A+B)/2-W[:,1:3]; WN=np.isin(GA.V[I],list(L2)); mer=WN&(W[:,3]*c[:,1]-W[:,4]*c[:,0]<0)&np.array([v>=0 and V[v].get('mer') is not None and bool(np.interp(s_+.75,V[v]['s'],V[v]['mer'].astype(float))>.5) for v,s_ in zip(GA.V[I],W[:,0])]); o=np.zeros(len(A)); ha,hb=plafond(A,za)+.06,plafond(B,zb)+.06
    q=(V3(A,za-.25),V3(B,zb-.25),V3(B,hb),V3(A,ha),np.c_[ua,o-.25],np.c_[ub,o-.25],np.c_[ub,hb-zb],np.c_[ua,ha-za])      # hauteurs reelles : les bandes suivent la route
    # normales adoucies : une courbe se lit comme une courbe, un angle vif reste vif
    E=np.concatenate([A,B]); nx=np.c_[d[:,1],-d[:,0]]; nx*=np.where(shapely.contains_xy(GA.G[I],*((A+B)/2+nx*.03).T),1,-1)[:,None]; zz=np.r_[za,zb]; T3=cKDTree(np.c_[E,zz*.3]); N2=np.zeros((len(E),2)); n2=np.r_[nx,nx]; l2=np.r_[l,l]
    for i_,v_ in enumerate(T3.query_ball_point(np.c_[E,zz*.3],.75)): v_=np.array(v_); k_=(n2[v_]@n2[i_])>.8; N2[i_]=(n2[v_[k_]]*np.minimum(l2[v_[k_]],1.5)[:,None]).sum(0)
    N2/=np.maximum(np.hypot(*N2.T),1e-9)[:,None]; NV=np.stack([N2[:len(A)],N2[len(A):],N2[len(A):],N2[:len(A)]],1); NV=np.concatenate([NV,np.zeros((len(A),4,1))],2)
    for mat,k in(('tunnelwall',~WN),('tunnelcreme',WN&~mer)): [M.quads(mat,*[x[k] for x in q]),k.any() and M.d[mat].append((*(L_:=M.d[mat].pop())[:2],NV[k].reshape(-1,3),*L_[3:]))]
    if mer.any(): merlouis.paroi(M,A[mer],B[mer],za[mer],zb[mer],ha[mer],hb[mer],-nx[mer],ua[mer],ub[mer],V3)      # Louis II : ouvert sur la mer
    a_=np.array(GA.a,float)[ti]; a_[GA.V[ti]==-2]=np.nan
    def uvc(T,i): a=a_[i]; v=T-a[:,1:3]; u=np.c_[a[:,0]+(v*a[:,3:]).sum(1),v[:,1]*a[:,3]-v[:,0]*a[:,4]]; return np.where(np.isfinite(u),u,-50.)
    nappe('tunnelceil',[triangule(shapely.buffer(GA.G[i],.02,join_style='mitre')) for i in ti],GA.Z[ti],0,bas=True,tol=tolG[ti],uv=uvc)
    print('tunnels : pieces',len(ti),'| fentes fermees',nf,'| cloisons',ns,'m','| arrondis chaussee',nc,'galerie',ng,'| parois',round(l.sum()),'m | trottoirs',round(aire),'m2, bordures',round(np.hypot(*(b-a).T).sum()),'m'); return CH,GA
# ---------- pointes : ou poser la fleche d'obligation
def _clair(V):
    """distance d'un point au bord de la chaussee la plus proche du meme niveau (negative dedans) ; sauf : voies ignorees ; angle : ignore aussi ce qui est parallele a la direction t"""
    a=np.concatenate([w['q'] for w in V]); h=np.concatenate([w['h'] for w in V]); g=np.concatenate([w['tg'] for w in V]); k=np.concatenate([np.full(len(w['q']),w['k']) for w in V]); K=cKDTree(a[:,:2])
    def f(p,sauf=(),t=None):
        j=np.array(K.query_ball_point(p[:2],12),int)
        if not len(j): return 9.
        v=p[:2]-a[j,:2]; m=(np.abs(a[j,2]-p[2])<1.8)&(np.abs((v*g[j]).sum(1))<1.)&~np.isin(k[j],list(sauf)); m&=True if t is None else np.abs(g[j]@t)<.97
        return float((np.abs(v[:,0]*g[j][:,1]-v[:,1]*g[j][:,0])-h[j])[m].min()) if m.any() else 9.
    return f
def pointes(V):
    """la ou deux galeries se separent : point de l'ilot, direction de ceux qui arrivent, cotes permis (gauche, droite)"""
    T=[w for w in V if w['tun'] and w['hc']!='service' and not w['t'].get('junction')]; clair=_clair(V); O=[]; K={w['k']:cKDTree(w['q'][:,:2]) for w in T}; E={w['k']:shapely.LineString(w['q'][:,:2]) for w in T if len(w['q'])>1}; R=shapely.STRtree(list(E.values())); ks=list(E)
    for a in T:
        for b in (V[ks[i]] for i in R.query(E[a['k']],predicate='dwithin',distance=12)):
            if b is a: continue
            d,j=K[b['k']].query(a['q'][:,:2]); g=d-a['h']-b['h'][j]; v=a['q'][:,:2]-b['q'][j,:2]; co=(a['tg']*b['tg'][j]).sum(1); ok=(np.abs((v*b['tg'][j]).sum(1))<1.)&(np.abs(co)>.4)&(np.abs(a['q'][:,2]-b['q'][j,2])<1.8)
            for sg in(1,-1):
                va=sg>0 or not a['oneway']; o=np.arange(len(g))[::sg]
                for x,y in zip(o,o[1:]):
                    if not(ok[x] and ok[y] and g[x]<=1.4<g[y]<3.5): continue
                    vb=sg*co[y]>0 or not b['oneway']
                    if not(va or vb): continue
                    pa,pb=a['q'][y,:2],b['q'][j[y],:2]; u=(pb-pa)/d[y]; m=np.r_[pa+u*(a['h'][y]+g[y]/2),(a['q'][y,2]+b['q'][j[y],2])/2]; t=a['tg'][y]*sg+b['tg'][j[y]]*sg*np.sign(co[y]); t/=np.hypot(*t)
                    if clair(m)<.36: continue
                    ga=t[0]*(pa-m[:2])[1]-t[1]*(pa-m[:2])[0]>0; O.append((m,t,va if ga else vb,vb if ga else va))
    Q=[]
    for o in O:
        if all(np.hypot(*(o[0][:2]-p[0][:2]))>4 or abs(o[0][2]-p[0][2])>2 for p in Q): Q.append(o)
    return Q
def separateurs(V,pas=4.):
    """balises au milieu de la chaussee entre deux sens opposes : axe des tunnels a double sens, milieu des galeries jumelles reunies"""
    P=[]; T=[w for w in V if w['tun'] and w['hc']!='service' and not w['t'].get('junction')]; clair=_clair(V)
    for w in T:
        if w['oneway'] or w['h'].mean()<3.2 or w['L']<14: continue
        s=np.arange(5,w['L']-4.9,pas); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); P+=[(*x,t_) for x,t_ in zip(q,t) if clair(x,(w['k'],),t_)>.3]
    a=np.concatenate([w['q'] for w in T]); h=np.concatenate([w['h'] for w in T]); g=np.concatenate([w['tg'] for w in T]); k=np.concatenate([np.full(len(w['q']),w['k']) for w in T]); o=np.array([w['oneway'] for w in V]); K=cKDTree(a[:,:2]); mil=[]
    for w in T:
        if not w['oneway']: continue
        s=np.arange(2,w['L']-1.9,pas); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); hh=np.interp(s,w['s'],w['h']); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)])
        for x,h_,t_ in zip(q,hh,t):
            for j in sorted(K.query_ball_point(x[:2],9),key=lambda j:np.hypot(*(a[j,:2]-x[:2]))):
                if k[j]<=w['k'] or not o[k[j]] or abs(a[j,2]-x[2])>.9 or g[j]@t_>-.85: continue
                d=float(np.hypot(*(a[j,:2]-x[:2])))
                m=x+(a[j]-x)*(h_/(h_+h[j]))
                if 2.8<d<h_+h[j]+.2 and clair(m,(w['k'],k[j]),t_)>.3: mil.append((*m,t_))
                break
    return P+mil
