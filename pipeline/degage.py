"""Decoupe finale : retire de tout maillage ce qui entre dans le gabarit d'un vehicule (chaussee + 4,3 m ; 2,6 m en desserte)."""
import pickle, numpy as np, numba as nb
from common import *
import merlouis
from scipy.spatial import cKDTree
_G={}
def _cote(w,s,q,t,h,r=0.):
    """demi-largeur et decalage de l'axe quand une cloison resserre la galerie d'un cote"""
    if w.get('lim') is None: return q,h
    a,b=(np.minimum(h,np.interp(s,w['s'],l)-r) for l in w['lim']); q=q.copy(); q[:,:2]+=np.c_[-t[:,1],t[:,0]]*((a-b)/2)[:,None]; return q,(a+b)/2
def _load():
    if _G: return
    V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; Q=[];H=[];T=[];Z=[]
    for w in V:
        n=max(2,int(w['L']/.6)+1); s=np.linspace(0,w['L'],n); Q.append(np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)])); H.append(np.interp(s,w['s'],w['h'])); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); T.append(t/np.maximum(np.hypot(*t.T),1e-6)[:,None]); Q[-1],H[-1]=_cote(w,s,Q[-1],T[-1],H[-1],.2); Z.append(np.minimum(np.full(n,2.6 if w['hc']=='service' else 4.3),np.interp(s,w['s'],w['hcl'])-.1 if w.get('hcl') is not None else 9.)); H[-1]=H[-1]-.05
    _G.update(q=np.concatenate(Q),h=np.concatenate(H),t=np.concatenate(T),z=np.concatenate(Z)); _G['k']=cKDTree(_G['q'][:,:2])
def tunnels(dh=.1,dz=.05):
    """bascule la decoupe sur le volume interieur des tunnels (pour le terrain), et sur l'ouverture de Louis II vers la mer"""
    D_=pickle.load(open(f'{RAW}/veh.pkl','rb')); V=D_['V']; op={i for w in V if not w['tun'] for i in w['idx']}; Q=[];H=[];T=[];Z=[]
    for w in V:
        if not w['tun']: continue
        L=w['L']; s=np.arange(-.45 if w['idx'][0] in op else 0,L+(.46 if w['idx'][-1] in op else .01),.4); f=lambda a:np.interp(s,w['s'],a); q=np.column_stack([f(w['q'][:,j]) for j in range(3)]); t=np.column_stack([f(w['tg'][:,j]) for j in range(2)]); t/=np.maximum(np.hypot(*t.T),1e-6)[:,None]; q[:,:2]+=t*(np.minimum(s,0)+np.maximum(s-L,0))[:,None]; q,h_=_cote(w,s,q,t,f(w['he'])); Q.append(q); H.append(h_+dh); T.append(t); Z.append(f(w['hcl'])+dz)
    if D_.get('arr') is not None: a=D_['arr']; Q.append(a[:,:3]); H.append(np.full(len(a),.3)); T.append(np.tile([1.,0.],(len(a),1))); Z.append(a[:,3]+dz)
    for q,h,t,z in merlouis.volumes(V): Q.append(q); H.append(h); T.append(t); Z.append(z)
    _G.clear(); _G.update(q=np.concatenate(Q),h=np.concatenate(H),t=np.concatenate(T),z=np.concatenate(Z),bas=-.1); _G['k']=cKDTree(_G['q'][:,:2])
C=2.; _NX=int((X1-X0+40)/C)+1; _NY=int((Y1-Y0+40)/C)+1
@nb.njit(cache=True)
def _grille(x,y,r):
    """chaque echantillon de voie est range dans toutes les cases qu'il peut toucher"""
    c=np.zeros(_NX*_NY+1,np.int64); B=np.empty((len(x),4),np.int64)
    for i in range(len(x)):
        B[i]=[max(0,int((x[i]-r[i]-X0+20)/C)),min(_NX-1,int((x[i]+r[i]-X0+20)/C)),max(0,int((y[i]-r[i]-Y0+20)/C)),min(_NY-1,int((y[i]+r[i]-Y0+20)/C))]
        for a in range(B[i,0],B[i,1]+1):
            for b in range(B[i,2],B[i,3]+1): c[a*_NY+b+1]+=1
    c=np.cumsum(c); o=np.empty(c[-1],np.int32); f=c.copy()
    for i in range(len(x)):
        for a in range(B[i,0],B[i,1]+1):
            for b in range(B[i,2],B[i,3]+1): o[f[a*_NY+b]]=i; f[a*_NY+b]+=1
    return c,o
@nb.njit(parallel=True,cache=True)
def _dans(p,q,t,h,z,bas,c,o):
    r=np.zeros(len(p),np.bool_)
    for i in nb.prange(len(p)):
        x,y=p[i,0],p[i,1]
        if not(x>X0-20 and y>Y0-20): continue
        a=int((x-X0+20)/C); b=int((y-Y0+20)/C)
        if a>=_NX or b>=_NY: continue
        for m in range(c[a*_NY+b],c[a*_NY+b+1]):
            j=o[m]; dz=p[i,2]-q[j,2]
            if not bas<dz<z[j]: continue
            vx=x-q[j,0]; vy=y-q[j,1]
            if abs(vx*t[j,0]+vy*t[j,1])<.45 and abs(vx*t[j,1]-vy*t[j,0])<h[j]: r[i]=True; break
    return r
def dedans(p,bas=None):
    """points (n,3) dans le gabarit d'une voie ?"""
    _load(); bas=_G.get('bas',.22) if bas is None else bas
    if 'c' not in _G: _G['c'],_G['o']=_grille(_G['q'][:,0],_G['q'][:,1],np.hypot(_G['h'],.45)+.01)
    return _dans(np.ascontiguousarray(p,'f8'),_G['q'],np.ascontiguousarray(_G['t']),_G['h'].astype('f8'),_G['z'].astype('f8'),float(bas),_G['c'],_G['o'])
def decoupe(P,attrs,pas=.4):
    """P (n,k,3) quads (k=4) ou triangles (k=3) ; attrs : tableaux (n,k,m) interpoles ou (n,...) recopies.
    Bissection : une face touchee est coupee en deux jusqu'a isoler les morceaux genants, qui sont retires. Renvoie P, attrs, nb de faces touchees"""
    if not len(P): return P,attrs,0
    _load(); k=P.shape[1]; c=P.mean(1); rad=np.hypot(*(P[...,:2]-c[:,None,:2]).transpose(2,0,1)).max(1); d,_=_G['k'].query(c[:,:2]); cand=d<rad+9
    t=np.zeros(len(P),bool); t[cand]=_touche(P[cand],pas)
    if not t.any(): return P,attrs,0
    OP=[P[~t]]; OA=[[A[~t]] for A in attrs]; Q=P[t].astype(float); QA=[A[t].astype(float) if A.ndim==3 else A[t] for A in attrs]
    while len(Q):
        E=np.stack([np.linalg.norm(Q[:,(e+1)%k]-Q[:,e],axis=1) for e in range(k)],1); g=E.max(1)>pas; Q=Q[g]; QA=[a[g] for a in QA]; E=E[g]      # plus petit que le pas : retire
        if not len(Q): break
        if k==4:
            u=(np.maximum(E[:,0],E[:,2])>=np.maximum(E[:,1],E[:,3])); f=lambda X:_coupe4(X,u)
        else:
            m=E.argmax(1); r=(m[:,None]+np.arange(3))%3; f=lambda X:_coupe3(np.take_along_axis(X,r[...,None],1))
        Q=f(Q); QA=[f(a) if a.ndim==3 else np.concatenate([a,a]) for a in QA]; t2=_touche(Q,pas); OP.append(Q[~t2]); [o.append(a[~t2]) for o,a in zip(OA,QA)]; Q=Q[t2]; QA=[a[t2] for a in QA]
    return np.concatenate(OP),[np.concatenate(o) for o in OA],int(t.sum())
def _coupe4(X,u):
    a,b,c,d=X[:,0],X[:,1],X[:,2],X[:,3]; u=u[:,None]; ab,dc,bc,ad=(a+b)/2,(d+c)/2,(b+c)/2,(a+d)/2
    return np.concatenate([np.stack([a,np.where(u,ab,b),np.where(u,dc,bc),np.where(u,d,ad)],1),np.stack([np.where(u,ab,ad),np.where(u,b,bc),c,np.where(u,dc,d)],1)])
def _coupe3(X):
    a,b,c=X[:,0],X[:,1],X[:,2]; m=(a+b)/2; return np.concatenate([np.stack([a,m,c],1),np.stack([m,b,c],1)])
def _touche(P,pas):
    k=P.shape[1]; size=np.max([np.linalg.norm(P[:,(e+1)%k]-P[:,e],axis=1) for e in range(k)],0); n=np.clip(np.ceil(size/pas),1,64).astype(int); t=np.zeros(len(P),bool)
    for m in np.unique(n):
        ids=np.where(n==m)[0]; W_=_poids(k,m); st=max(1,400000//len(W_))
        for a in range(0,len(ids),st): b=ids[a:a+st]; t[b]=dedans(np.einsum('wk,nkc->nwc',W_,P[b]).reshape(-1,3)).reshape(len(b),-1).any(1)
    return t
def _poids(k,m):
    if k==4: u=np.linspace(0,1,m+1); a,b=np.meshgrid(u,u); a,b=a.ravel(),b.ravel(); return np.stack([(1-a)*(1-b),a*(1-b),a*b,(1-a)*b],1)
    g=[(i/m,j/m) for i in range(m+1) for j in range(m+1-i)]; g=np.array(g); return np.c_[1-g.sum(1),g]
def maillage(M,sauf=('asphalt','mark','tunnellight','pool'),pas=.4):
    """applique la decoupe a un objet Meshes"""
    tot={}
    for mat,L in M.d.items():
        if mat in sauf: continue
        for x,(P,U,N,I,C,k) in enumerate(L):
            P_,(U_,N_),t=decoupe(P.reshape(-1,k,3),[U.reshape(-1,k,2),N.reshape(-1,k,3)],pas)
            if t: tot[mat]=tot.get(mat,0)+t; n=len(P_); L[x]=(P_.reshape(-1,3),U_.reshape(-1,2),N_.reshape(-1,3),np.arange(n)[:,None]*k+(np.array([0,1,2,0,2,3]) if k==4 else np.arange(3)),P_.mean(1),k)
    print('degagement',tot)
def deux(M,sauf=('asphalt','mark','tunnellight','pool'),seuls=None,dh=.1,dz=.05):
    """decoupe au gabarit des voies, puis au volume interieur des tunnels"""
    _G.clear(); maillage(M,sauf); _G.clear(); s_=[k for k in M.d if (k not in sauf if seuls is None else k in seuls)]
    for m,a,b in((['stone'],-.02,-.06),([k for k in s_ if k!='stone'],dh,dz)):      # la pierre des entrees s'arrete net au ras de la paroi et du plafond
        m=[k for k in m if k in s_]
        if m: tunnels(a,b); maillage(M,tuple(k for k in M.d if k not in m),.15); _G.clear()
