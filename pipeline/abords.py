"""Abords des trottoirs : le sol releve (LiDAR) y fait des bosses pavees.
  - sol pave ou nu, moins de 3 m au-dessus du trottoir : place plate qui prolonge le trottoir ; ce qui la domine est tenu par un mur, avec un grillage ;
  - vegetation, ou pente trop forte : jardin (sol adouci, bordure basse, arbustes)."""
import numpy as np, numba as nb, os
from scipy import ndimage as nd
from common import *
LARG=18.; HAUT=3.2; CREUX=.7      # portee depuis le trottoir, hauteur maximale taillee, creux maximal comble
def vegetation():
    """vegetation vue du ciel et parcs, sans dependre du relief (garde dans g_vert.npy)"""
    f=f'{RAW}/g_vert.npy'
    if os.path.exists(f): return np.load(f)
    O=np.load(f'{RAW}/ortho04.npy',mmap_mode='r'); r=np.clip((np.arange(H)*R/.4).astype(int),0,O.shape[0]-1); c=np.clip((np.arange(W)*R/.4).astype(int),0,O.shape[1]-1)
    C=np.stack([nd.uniform_filter(O[...,k][r][:,c].astype('f4'),5) for k in range(3)],-1); vi=(2*C[...,1]-C[...,0]-C[...,2])/np.maximum(20,C.sum(-1)); clair=(C.mean(-1)>150)&(vi<.02)
    pm=lambda t:raster([p for e,p in osm_polys(osm('misc'),t)]); m=(vi>.035)|pm(lambda t:t.get('landuse') in('grass','flowerbed') or t.get('natural')=='shrubbery')|(pm(lambda t:t.get('leisure') in('garden','park','golf_course') or t.get('landuse')=='cemetery')&~clair)
    m=nd.gaussian_filter(m.astype('f4'),3)>.5; np.save(f,m); return m
@nb.njit(parallel=True,cache=True)
def _membrane(z,etat,idx,W,n,om):
    """surface tendue : etat 1 inconnue, 2 imposee, 0 sans lien ; z a plat, idx les inconnues triees par couleur"""
    for _ in range(n):
        for L in idx:
            for k in nb.prange(len(L)):
                i=L[k]; s=0.; m=0
                for d in(1,-1,W,-W):
                    if etat[i+d]: s+=z[i+d]; m+=1
                if m: z[i]+=om*(s/m-z[i])
def tendre(z,F,D,n=500):
    e=np.where(F,1,np.where(D,2,0)).astype('u1'); e[[0,-1]]=0; e[:,[0,-1]]=0; i=np.flatnonzero(e.ravel()==1); c=(i//W+i%W)&1; Z=z.astype('f8').ravel(); _membrane(Z,e.ravel(),nb.typed.List([i[c==0],i[c==1]]),W,n,1.85); return Z.reshape(H,W)
def ij(p): r,c=rc(p[:,0],p[:,1]); return np.round(r).astype(int).clip(0,H-1),np.round(c).astype(int).clip(0,W-1)
def disque(r): a=np.arange(-int(r/R),int(r/R)+1)*R; return a[:,None]**2+a[None]**2<=r*r+.01
def grand(m,a):
    l,n=nd.label(m); t=np.bincount(l.ravel(),minlength=n+1)*R*R>=a; t[0]=False; return t[l]
def amenager(g,bmask,rue,trot,land,exclu,barre,marches,toit,bordT,bordZ,M,gril):
    """modifie g ; renvoie (classe : 1 jardin, 2 place), murets, plantes"""
    from skimage.measure import find_contours
    vert=vegetation(); n0=g.copy(); L=np.hypot(*(bordT[:,1]-bordT[:,0]).T); src=np.full((H,W),np.nan)
    for t in np.linspace(.05,.95,6):
        i=ij(bordT[:,0]*(1-t)+bordT[:,1]*t); z=bordZ[:,0]*(1-t)+bordZ[:,1]*t; o=np.argsort(-z); o=o[z[o]-n0[i[0][o],i[1][o]]<2.5]; src[i[0][o],i[1][o]]=z[o]-.03      # le plus bas l'emporte ; un pont ne compte pas
    S=np.isfinite(src); d,I=nd.distance_transform_edt(~S,return_indices=True); d*=R; h0=src[I[0],I[1]]; h0=np.where(d<LARG+4,h0,0)
    occ=bmask|rue|trot|exclu|~land; libre=~occ&(d<=LARG); mb=nd.binary_dilation(barre,disque(1.5)); dz=g-h0
    c=libre&~vert&~mb&~marches&(dz>-CREUX)&(dz<HAUT)&(toit<h0+.1)
    c=nd.binary_closing(c,disque(1.))&libre&~mb&~marches&(dz>-CREUX)&(dz<HAUT+.6)&(toit<h0+.1); F=nd.binary_opening(c|trot|S|rue|bmask,disque(1.5))&c      # rien de plus etroit que 3 m, sauf contre une rue ou une facade
    touche=nd.binary_dilation(S|trot,iterations=2); l,n=nd.label(F); k=np.zeros(n+1,bool); k[np.unique(l[touche])]=True; k[0]=False; F=k[l]; F=grand(F,10)
    for tour in range(2):
        bord=nd.binary_dilation(F,iterations=1)&~F; D=(S&~F)|(bord&~occ&~S&(np.abs(dz)<.8)); z0=np.where(S,src,np.where(F,h0,g)); T=tendre(z0,F,D); gy,gx=np.gradient(np.where(F,T,np.nan),R); p=np.nan_to_num(np.hypot(gx,gy)); raide=nd.binary_dilation(F&(p>.3),iterations=2)      # deux rues de hauteurs trop differentes
        if tour==0: F&=~raide; F=nd.binary_opening(F|trot|S|rue|bmask,disque(1.))&F; F=grand(F,10)
    T=np.maximum(T,toit); g[F]=T[F]
    # murs : le long de la place, la ou le terrain voisin la domine
    ch=nd.gaussian_filter((F|trot|rue|bmask).astype('f4'),1.6); murs=[]; recul=np.zeros((H,W),bool); lm=0; gx_=nd.sobel(ch,1); gy_=nd.sobel(ch,0); haut_=nd.gaussian_filter(n0,1.); dF=nd.distance_transform_edt(~F)*R; zF=T[tuple(nd.distance_transform_edt(~F,return_distances=False,return_indices=True))]; db=nd.distance_transform_edt(~bmask)*R; dr=nd.distance_transform_edt(~(rue|trot|S))*R; dm=nd.distance_transform_edt(~(barre|marches))*R
    for q in find_contours(ch,.5):
        p=np.c_[X0+(q[:,1]+.5)*R,Y1-(q[:,0]+.5)*R]; s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
        if s[-1]<3: continue
        t=np.linspace(0,s[-1],int(s[-1]/.8)+1); p=np.c_[np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1])]
        if len(p)>8: p=nd.gaussian_filter1d(p,1.,axis=0,mode='nearest')
        f=lambda A,x,o=1:sample(A,x[:,0],x[:,1],order=o); n=-np.c_[f(gx_,p),-f(gy_,p)]; n/=np.maximum(np.hypot(*n.T),1e-9)[:,None]
        zi=f(zF,p,0); zo=np.median([f(haut_,p+n*e) for e in(.8,1.3,1.8)],0); m=(zo-zi>.5)&(f(dF,p)<1.)&(f(db,p+n*.6)>.3)&(f(dr,p)>.9)&(f(dr,p+n*1.2)>.9)&(f(dm,p+n*.5)>.6)
        m=nd.binary_closing(np.pad(m,3),np.ones(5))[3:-3]&(zo-zi>.3); m=nd.binary_opening(np.pad(m,3),np.ones(4))[3:-3]
        if m.sum()<4: continue
        w=nd.gaussian_filter1d(m.astype(float),1.5); top=nd.gaussian_filter1d(np.where(m,zo,0.),1.5)/np.maximum(w,1e-6)+.12; zc=np.clip(f(haut_,p+n*2.3),top-1.,top+.8); zb=zi-.5; lm+=.8*m.sum()
        k=np.flatnonzero(m[:-1]&m[1:]); a,b=k,k+1; P=lambda e,z,i:np.c_[p[i]+n[i]*e,z[i]]; u=lambda z,i:np.c_[t[i],z[i]]; c1=np.cross(p[b]-p[a],n[a])>0
        def quad(mt,A,B,C,D_,UV=None):      # face tournee vers la place ou vers le haut
            for sel,ordre in((c1,(0,1,2,3)),(~c1,(3,2,1,0))):
                if sel.any(): X=[A,B,C,D_]; M.quads(mt,*[X[j][sel] for j in ordre],*([UV[j][sel] for j in ordre] if UV else []))
        quad('stone',P(0,zb,a),P(0,zb,b),P(0,top,b),P(0,top,a),[u(zb,a),u(zb,b),u(top,b),u(top,a)])
        quad('kerbtop',P(-.06,top+.02,a),P(-.06,top+.02,b),P(.34,top+.02,b),P(.34,top+.02,a)); quad('kerbtop',P(-.06,top-.16,a),P(-.06,top-.16,b),P(-.06,top+.02,b),P(-.06,top+.02,a)); quad('massif',P(.34,top+.01,a),P(.34,top+.01,b),P(2.3,zc,b),P(2.3,zc,a))
        for i in np.flatnonzero(np.diff(np.r_[0,m.astype(int),0])==1):      # retours aux deux bouts
            j=i+int(np.argmin(np.r_[m[i:],False])) - 1
            for e in(i,j):
                x=[np.r_[p[e],zb[e]],np.r_[p[e]+n[e]*2.3,zb[e]],np.r_[p[e]+n[e]*2.3,zc[e]],np.r_[p[e],top[e]]]; v=[(0,zb[e]),(2.3,zb[e]),(2.3,zc[e]),(0,top[e])]
                for o in((0,1,2,3),(3,2,1,0)): M.quads('stone',*[x[y][None] for y in o],*[np.array([v[y]],float) for y in o])
        hg=(top-zi>1.2)&m; hg=nd.binary_opening(np.pad(hg,2),np.ones(3))[2:-2]; k=np.flatnonzero(hg[:-1]&hg[1:])
        if len(k): X=p+n*.14; gril.append((np.stack([X[k],X[k+1]],1),np.stack([top[k],top[k+1]],1)+.02))
        for e in np.arange(.1,1.45,.3):
            x=p[m]+n[m]*e
            for v in(0.,.4): y=x+np.c_[-n[m][:,1],n[m][:,0]]*v; i=ij(y); recul[i]=True
    r=recul&~F&~occ; g[r]=np.minimum(g,zF)[r]
    # jardins : vegetation et pentes restantes pres des trottoirs
    s=np.hypot(*np.gradient(nd.gaussian_filter(n0,1.5),R)); J=~occ&~F&~recul&(d<=LARG+4)&(vert|(s>.32)); J=nd.binary_opening(nd.binary_closing(J,disque(1.))&~occ&~F,disque(1.)); J=grand(J,14)
    lis=J&~mb&~marches; A=(~(bmask|rue)).astype('f4'); v=np.where(S,src,g); w=nd.gaussian_filter(A,3.); f=nd.gaussian_filter(v*A,3.)/np.maximum(w,1e-6); fo=nd.gaussian_filter(lis.astype('f4'),1.5)*lis; pe=np.clip((d-.2)/1.5,0,1); f=np.where(d<1.7,h0*(1-pe)+f*pe,f); f=np.where(np.abs(f-g)<2.,f,g); g[lis]=np.maximum(g+(f-g)*fo,toit)[lis]
    K=np.zeros((H,W),'u1'); K[J]=1; K[F]=2; K[recul&~F]=1
    # plus loin : les bosses du releve sont adoucies
    b=~occ&~F&~recul&~J&~mb&~marches&(d<48); A=(~(bmask|rue|trot|recul)).astype('f4'); f=nd.gaussian_filter(g*A,4.)/np.maximum(nd.gaussian_filter(A,4.),1e-6); fo=nd.gaussian_filter(b.astype('f4'),3.); f=np.where(np.abs(f-g)<1.6,f,g); g[b]=np.maximum(g+(f-g)*np.clip(fo*2-1,0,1),toit)[b]
    print('abords : places plates %.1f ha, jardins %.1f ha, murs de place %d m'%(F.sum()*R*R/1e4,J.sum()*R*R/1e4,lm)); return K,h0,d
def planter(g,K,bmask,rue,trot,marches,bordT,bordZ,gril,M):
    """bordure basse des jardins le long des trottoirs, haie derriere, arbustes et fleurs ; ecrit app/data/plantes.bin (x,y,z,rayon,hauteur,teinte) ; renvoie les lignes de murets"""
    import grillage; from scipy.spatial import cKDTree
    rng=np.random.default_rng(5); T=[]; lig=[]; f=lambda A,x:A[ij(x)]; J=K==1; lm=0; db=nd.distance_transform_edt(~(bmask|rue|trot|marches))*R; gl=np.concatenate([a.reshape(-1,2) for a,_ in gril]); GR=cKDTree(gl)
    for p,h in grillage.chaines(bordT,bordZ):
        s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
        if s[-1]<4: continue
        t=np.linspace(0,s[-1],int(s[-1])+1); x=np.c_[np.interp(t,s,p[:,0]),np.interp(t,s,p[:,1])]; y=np.interp(t,s,h); d=np.gradient(x,axis=0); d/=np.maximum(np.hypot(*d.T),1e-6)[:,None]; o=np.c_[d[:,1],-d[:,0]]
        m=f(J,x+o*.9)&f(J,x+o*1.6)&(np.abs(f(g,x+o*.9)-y)<.9)&(GR.query(x)[0]>1.2)&~f(rue,x+o*.6)&~f(bmask,x+o*.8)&~f(trot,x+o*1.); m=nd.binary_opening(np.pad(m,2),np.ones(5))[2:-2]; l=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0]))
        for a,b in zip(l[::2],l[1::2]):
            k=slice(a,b); lm+=b-a; e,i=x[k]+o[k]*.05,x[k]+o[k]*.27; Y=y[k]; u=t[k]; z3=lambda P,dz:np.c_[P,Y+dz]; U=lambda v:np.c_[u,0*u+v]
            for A,B,mt,ua,ub in((z3(i,-.6),z3(i,.4),'stone',0,1),(z3(e,.4),z3(e,-.2),'stone',1,0),(z3(i,.4),z3(e,.4),'kerbtop',0,.3)): M.quads(mt,A[:-1],A[1:],B[1:],B[:-1],U(ua)[:-1],U(ua)[1:],U(ub)[1:],U(ub)[:-1])
            c=(e+i)/2; lig.append([[round(float(q[0]-OX),2),round(float(OY-q[1]),2),round(float(z),2)] for q,z in zip(c,Y)])
            fl=rng.random()<.35      # haie taillee, ou massif fleuri
            n=int((b-a)/.62); v=np.linspace(0,b-a-1,max(2,n)); q=np.c_[np.interp(v,np.arange(b-a),x[k][:,0]),np.interp(v,np.arange(b-a),x[k][:,1])]; oo=np.c_[np.interp(v,np.arange(b-a),o[k][:,0]),np.interp(v,np.arange(b-a),o[k][:,1])]; q=q+oo*(.85+.08*rng.random((len(q),1)))
            T.append(np.c_[q,f(g,q)-.05,.46+.08*rng.random(len(q)),(.42 if fl else .78)+.12*rng.random(len(q)),np.where(rng.random(len(q))<.55,rng.integers(2,5),0) if fl else 0*q[:,0]+1])
    s=np.hypot(*np.gradient(nd.gaussian_filter(g,1.),R)); c=np.argwhere(J&(db>1.)&(s<1.1)); c=c[rng.random(len(c))<R*R/9.]; q=np.c_[X0+(c[:,1]+rng.random(len(c)))*R,Y1-(c[:,0]+rng.random(len(c)))*R]; r=.35+.5*rng.random(len(q))**1.5; T.append(np.c_[q,f(g,q)-.08,r,r*(.7+.5*rng.random(len(q))),rng.choice(5,len(q),p=[.5,.27,.08,.08,.07])])
    T=np.concatenate(T); import place; T=T[(f(db,T[:,:2])>.45)&~place.degage(T[:,0]-OX,OY-T[:,1],.6)]; np.c_[T[:,0]-OX,T[:,2],OY-T[:,1],T[:,3:]].astype('f4').tofile(f'{OUT}/plantes.bin'); print('jardins : murets',lm,'m, plantes',len(T)); return lig
