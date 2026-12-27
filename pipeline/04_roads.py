"""Geometrie de voirie, decaissement du terrain, tunnels, marquages, signalisation."""
import pickle, collections, json, math, os
from scipy.ndimage import gaussian_filter1d, median_filter
from scipy.spatial import cKDTree
from common import *; from meshio import Meshes; from surface import Surface; import trottoirs, grillage, raccords, tunnels
D=pickle.load(open(f'{RAW}/net.pkl','rb')); ways,P,z,state,portal=[D[k] for k in('ways','P','z','state','portal')]
mnt=np.load(f'{RAW}/g_mnt.npy'); g=mnt.copy(); hole=np.zeros(g.shape,bool); land=np.load(f'{RAW}/g_land.npy')
M=Meshes(); up=np.array([0,0,1.])
bp=[shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]; BT=shapely.STRtree(bp); bpa=np.array(bp,dtype=object)
bmask=raster(bp); from scipy.ndimage import distance_transform_edt as edt
bdist=edt(~bmask)*R; from scipy.ndimage import binary_dilation as nd_dil,binary_closing
# ---------- echantillonnage lisse
use=collections.Counter(n for w in ways if w['veh'] for n in w['nodes'])
ends=collections.Counter()
for w in ways:
    if w['veh']: ends[w['idx'][0]]+=1; ends[w['idx'][-1]]+=1
deg=collections.Counter()
for w in ways:
    if w['veh']:
        for k,i in enumerate(w['idx']): deg[i]+=1 if k in(0,len(w['idx'])-1) else 2
from scipy.interpolate import CubicSpline
voi=collections.defaultdict(list)
for w in ways:
    if w['veh']:
        for a_ in(w['idx'],w['idx'][::-1]): voi[a_[0]].append((w,a_))
def profil(w,d,s):
    """altitude le long de la voie : spline cubique prolongee dans la voie qui continue, pour une pente continue aux noeuds"""
    i=w['idx']; D=list(d); Z_=list(z[i])
    for bout in(0,1):
        a=i if bout else i[::-1]; t=P[a[-1]]-P[a[max(0,len(a)-3)]]; best=None
        for o,b in voi[a[-1]]:
            if o is w and len(voi[a[-1]])<3 and b[0]==a[-1] and list(b)==list(a[::-1]): continue
            u=P[b[min(2,len(b)-1)]]-P[b[0]]; c=float(u@t/max(1e-6,np.hypot(*u)*np.hypot(*t)))
            if c>.6 and (best is None or c>best[0]): best=(c,b)
        if best:
            b=best[1][:5]; e=np.cumsum(np.hypot(*np.diff(P[b],axis=0).T))
            if bout: D+=list(d[-1]+e); Z_+=list(z[b[1:]])
            else: D=list(-e[::-1])+D; Z_=list(z[b[1:]][::-1])+Z_
    D=np.array(D); Z_=np.array(Z_); k=[0]
    for m in range(1,len(D)):
        if D[m]-D[k[-1]]>1.5: k.append(m)
    for v in(0.,d[-1]):       # les extremites sont des points de passage
        m=int(np.argmin(np.abs(D-v))); k=[x for x in k if abs(D[x]-D[m])>1.2]+[m]
    k=sorted(set(k)); return CubicSpline(D[k],Z_[k])(s) if len(k)>3 else np.interp(s,D,Z_)
def sampled(w):
    i=np.array(w['idx']); p=np.column_stack([P[i],z[i]]); hw=w['hw']
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,:2],axis=0).T))]; L=d[-1]
    n=max(2,int(round(L/(1.5 if w['veh'] else 1.2)))+1); s=np.linspace(0,L,n)
    q=np.column_stack([np.interp(s,d,p[:,k]) for k in range(3)]); h=np.interp(s,d,hw)
    if n>5:
        r=min(3,(n-1)//2); f=np.pad(q,((r*3,r*3),(0,0)),mode='reflect',reflect_type='odd') if n>r*3+1 else None
        if f is not None: 
            m=gaussian_filter1d(f,1.5,axis=0)[r*3:-r*3]; e=np.minimum(1,np.minimum(np.arange(n),np.arange(n)[::-1])/2)[:,None]; q=q*(1-e)+m*e
    if w['veh']: q[:,2]=profil(w,d,s)
    t=np.gradient(q[:,:2],axis=0); t/=np.maximum(1e-6,np.hypot(*t.T))[:,None]
    w.update(q=q,s=s,h=h,tg=t,nl=np.column_stack([-t[:,1],t[:,0]]),L=L,ps=np.interp(np.arange(len(i)),np.arange(len(i)),d))
for w in ways: sampled(w)
V=[w for w in ways if w['veh']]
# bordures sans a-coup : la largeur ne varie pas de plus de 8 cm par metre, y compris d'une voie a celle qui la prolonge
_no=collections.defaultdict(list); _h0=sum(float(w['h'].sum()) for w in V)
for w in V:
    for i in w['idx'][1:-1]: _no[i].append(None)
    for e in(0,-1): _no[w['idx'][e]].append((w,e))
_li=[L for L in _no.values() if len(L)==2 and None not in L and L[0][0] is not L[1][0] and not any(w['t'].get('junction') for w,_ in L)]
def _pente(p):
    for w in V:
        if w['t'].get('junction'): continue
        h,s=w['h'],w['s']; h=np.minimum.accumulate(h-p*s)+p*s; w['h']=(np.minimum.accumulate((h+p*s)[::-1])[::-1])-p*s
    for (a,i),(b,j) in _li: a['h'][i]=b['h'][j]=min(a['h'][i],b['h'][j])
for _ in range(6): _pente(.08)
_h8=[w['h'].copy() for w in V]
for _ in range(6): _pente(.06)
for w,h_ in zip(V,_h8):      # ondulations du releve effacees
    if not w['t'].get('junction') and len(h_)>4: w['h']=np.minimum(gaussian_filter1d(w['h'],4,mode='nearest'),h_+.12)
for _ in range(4): _pente(.05)
print('largeur lissee : moyenne',round(sum(float(w['h'].sum()) for w in V)/_h0,3))
for k,w in enumerate(V): w['k']=k
tunnels.elargir(V,sample,mnt,bdist); raccords.raccorde(V,bdist,sample); tunnels.trottoir(V,sample,mnt,bdist)      # largeur des galeries, raccords, trottoirs des tunnels
SF=Surface(V)      # surface de roulement commune a toutes les voies
aP=np.concatenate([w['q'] for w in V]); aK=np.concatenate([np.full(len(w['q']),w['k']) for w in V]); aH=np.concatenate([w['h'] for w in V]); aT=np.concatenate([w['tg'] for w in V]); KT=cKDTree(aP[:,:2])
def inside(pt,k,shrink=.15,dz=2.5):
    """points (n,3) dans la chaussee d'une autre voie au meme niveau ?"""
    d,j=KT.query(pt[:,:2],k=48,distance_upper_bound=11); ok=np.isfinite(d); j=np.where(ok,j,0)
    v=pt[:,None,:2]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0])
    return (ok&(aK[j]!=k)&(al<1.)&(la<aH[j]-shrink)&(np.abs(aP[j,2]-pt[:,None,2])<dz)).any(1)
def at(w,u,dz=0.):
    """point du profil en travers ; altitude = surface commune (au-dela du bord : celle du bord)"""
    u=np.broadcast_to(np.asarray(u,'f8').reshape(-1),(len(w['q']),)); z_=w['q'][:,2]
    if w['veh']: e=np.clip(u,-w['h'],w['h'])[:,None]; z_=SF.z(np.column_stack([w['q'][:,:2]+w['nl']*e,z_]))
    return np.column_stack([w['q'][:,:2]+w['nl']*u[:,None],z_+dz])
def strip(mat,A,B,ok,uv=None,flip=False,n=None):
    """bande entre polylignes A (gauche) et B (droite)"""
    m=ok[:-1]&ok[1:]
    if not m.any(): return
    a,b,c,d=A[:-1][m],B[:-1][m],B[1:][m],A[1:][m]
    if uv is None: (M.quads(mat,a,b,c,d,n=n) if not flip else M.quads(mat,d,c,b,a,n=n)); return
    ua,ub=uv; q=(ua[:-1][m],ub[:-1][m],ub[1:][m],ua[1:][m])
    M.quads(mat,a,b,c,d,*q,n=n) if not flip else M.quads(mat,d,c,b,a,*q[::-1],n=n)
flat=[]   # (x,y,z,prio,larg)
def corridor(w,m,half,dz,prio):
    q,nl=w['q'][m],w['nl'][m]
    if len(q)<1: return
    s=w['s'][m]; f=np.arange(s[0],s[-1]+.3,.35); 
    k=np.searchsorted(s,f).clip(1,max(1,len(s)-1)) if len(s)>1 else None
    if k is None: return
    ok=(s[k]-s[k-1])<3.2; u=((f-s[k-1])/(s[k]-s[k-1]))[:,None].clip(0,1); f3=q[k-1]*(1-u)+q[k]*u; n2=nl[k-1]*(1-u)+nl[k]*u; hh=half[m]; hh=hh[k-1]*(1-u[:,0])+hh[k]*u[:,0]
    f3,n2,hh=f3[ok],n2[ok],hh[ok]
    for v in np.linspace(-1,1,int(max(3,half.max()*2/.35))):
        xy_=f3[:,:2]+n2*(v*hh)[:,None]; flat.append(np.column_stack([xy_,(SF.z(np.column_stack([xy_,f3[:,2]])) if w['veh'] else f3[:,2])+dz,np.full(len(f3),prio+abs(v)*hh)]))
HT=lambda w:4.9 if w['hc']!='service' else 3.3
from scipy.ndimage import minimum_filter1d
import merlouis
# plafond des tunnels : droit, a hauteur constante ; il ne descend, en pente douce, que sous une chaussee qui passe au-dessus (tunnels.plafonds)
tunnels.plafonds(V,HT,sample,mnt,KT,aP,aH,aT); merlouis.reperer(V,mnt)
_VT=[w for w in V if w['tun']]; tQ=np.concatenate([w['q'] for w in _VT]); tC=np.concatenate([w['hcl'] for w in _VT]); KC=cKDTree(tQ[:,:2])
def plafond(p_,z_):
    """altitude du plafond : celle des galeries voisines du meme niveau, a plat en travers, abaissee sous une chaussee juste au-dessus"""
    d,j=KC.query(p_,k=56,distance_upper_bound=12); ok=np.isfinite(d); j=np.where(ok,j,0); dz=(tQ[j,2]-z_[:,None])/1.3; g_=np.where(ok,np.maximum(0,1-d/12)**6*np.maximum(0,1-dz**2),0); S_=g_.sum(1); hl=np.where(S_>1e-9,(g_*(tQ[j,2]+tC[j])).sum(1)/np.maximum(S_,1e-9)-z_,4.9)
    d,j=KT.query(p_,k=56,distance_upper_bound=11); ok=np.isfinite(d); j=np.where(ok,j,0); v=p_[:,None]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0]); e=aP[j,2]-z_[:,None]
    e=np.where(ok&(al<1.)&(la<aH[j]+.1)&(e>4.),e-.2,99.).min(1); return z_+np.maximum(2.3,np.minimum(hl,e))
stats=collections.Counter()
for w in V: w['dtm']=sample(mnt,w['q'][:,0],w['q'][:,1])
FL_,masque_,ilots_,terr_,gril_,creux_,bordT,bordZ=trottoirs.construire(V,SF,KT,aP,aH,aT,aK,bdist,bpa,M,[shapely.force_2d(shape(f['geometry'])) for f in bd('commune')],inside,z)
# trottoirs : niveaux bas et haut par case, pour ne pas confondre celui de la rue du dessous
tb_=np.full((H,W),1e9,'f4'); th_=np.full((H,W),-1e9,'f4')
for a_ in FL_:
    a_=a_[a_[:,3]==30.]
    if len(a_): r,c=rc(a_[:,0],a_[:,1]); r=np.round(r).astype(int).clip(0,H-1); c=np.round(c).astype(int).clip(0,W-1); np.minimum.at(tb_,(r,c),a_[:,2]); np.maximum.at(th_,(r,c),a_[:,2])
def trot_(p_,z_):
    r,c=rc(p_[:,0],p_[:,1]); r=np.round(r).astype(int).clip(0,H-1); c=np.round(c).astype(int).clip(0,W-1); return (np.abs(tb_[r,c]-z_)<1.2)|(np.abs(th_[r,c]-z_)<1.2)
_b=np.zeros(H*W,bool)      # pas de remblai sous les ponts
for w in V:
    if w['brg_'].any():
        for u_ in np.arange(-14,14.1,.4): x_=w['q'][w['brg_'],:2]+w['nl'][w['brg_']]*u_; r,c=rc(*x_.T); _b[np.round(r).astype(int).clip(0,H-1)*W+np.round(c).astype(int).clip(0,W-1)]=True
_b=nd_dil(_b.reshape(H,W),iterations=2).ravel()
for a_ in FL_: r,c=rc(a_[:,0],a_[:,1]); flat.append(a_[~(_b[np.round(r).astype(int).clip(0,H-1)*W+np.round(c).astype(int).clip(0,W-1)]&(a_[:,2]-sample(mnt,a_[:,0],a_[:,1])>1.))])
fo_=np.zeros((H,W),bool)      # arrondis et petits vides bitumes : aucun panneau dessus
for a_ in FL_:
    if a_[0,3]==1.: r,c=rc(a_[:,0],a_[:,1]); fo_[np.round(r).astype(int).clip(0,H-1),np.round(c).astype(int).clip(0,W-1)]=True
for d_ in ilots_:
    if d_['plante']: fo_|=raster([shapely.Polygon(d_['p'])])
np.save(f'{RAW}/g_fond.npy',fo_)
pickle.dump(ilots_,open(f'{RAW}/ilots.pkl','wb')); r,c=rc(*masque_.T); tm_=np.zeros((H,W),np.uint8); tm_[np.round(r).astype(int).clip(0,H-1),np.round(c).astype(int).clip(0,W-1)]=1; np.packbits(((tm_[::2,::2]+tm_[1::2,::2]+tm_[::2,1::2]+tm_[1::2,1::2])>=2).ravel()).tofile(f'{OUT}/trot.bin'); del _b
for w in V:
    q,h,s=w['q'],w['h'],w['s']; k=w['k']; n=len(q); all_=np.ones(n,bool); dtm=sample(mnt,q[:,0],q[:,1]); H_=HT(w)
    w['dtm']=dtm; M_='asphalt'
    UU=np.linspace(1,-1,max(3,int(np.ceil(2*h.max()/1.4))+1))
    G_=[at(w,u_*h) for u_ in UU]; Zs=np.array([x_[:,2] for x_ in G_]); plat=np.abs(Zs-(Zs[:1]*(1+UU[:,None])/2+Zs[-1:]*(1-UU[:,None])/2)).max(0)<.003; sp_=plat[:-1]&plat[1:]      # profil droit : un seul panneau suffit
    def pan(A,B,m): M.quads(M_,A[:-1][m],B[:-1][m],B[1:][m],A[1:][m],n=(0,0,1))
    pan(G_[0],G_[-1],sp_); [pan(x_,y_,~sp_) for x_,y_ in zip(G_,G_[1:])]
    for e,sg in((0,-1),(-1,1)):        # calottes d'extremite
        a0=math.atan2(*(w['tg'][e]*sg)[::-1]); A=np.linspace(a0-np.pi/2,a0+np.pi/2,9); c=q[e]-[0,0,.012]
        for r0_,r1_ in((0,.5),(.5,1)):
            f_=lambda r_:(lambda x_:np.column_stack([x_,SF.z(np.column_stack([x_,np.full(9,q[e,2])]))-.004]))(np.column_stack([c[0]+r_*h[e]*np.cos(A),c[1]+r_*h[e]*np.sin(A)]))
            a_,b_=f_(r0_),f_(r1_); T_=np.concatenate([np.stack([a_[:-1],b_[:-1],b_[1:]],1),np.stack([a_[:-1],b_[1:],a_[1:]],1)]); T_=T_[np.abs(np.cross((T_[:,1]-T_[:,0])[:,:2],(T_[:,2]-T_[:,0])[:,:2]))>1e-4]; M.tris(M_,T_,n=(0,0,1))
    if w['tun']:
        w['deep']=np.ones(n,bool); PLF=lambda x_:plafond(x_[:,:2],x_[:,2])
        l2=(w['t'].get('name') or '')=='Boulevard Louis II'; f=np.arange(3,w['L']-1,3. if l2 else 5.) ; 
        if len(f):
            c=np.column_stack([np.interp(f,s,q[:,j]) for j in range(3)]); t=np.column_stack([np.interp(f,s,w['tg'][:,j]) for j in range(2)]); t/=np.hypot(*t.T)[:,None]; l=np.column_stack([-t[:,1],t[:,0]])
            for o in((.86,-.86) if l2 else (.55,-.55) if h.mean()>2.8 else (0,)):
                cc=c[:,:2]+l*(o*np.interp(f,s,h))[:,None]; zz=np.min([plafond(cc+t*i_+l*j_,c[:,2]) for i_ in(-.8,.8) for j_ in(-.14,.14)],0)-.04; a=lambda i,j:np.column_stack([cc+t*i+l*j,zz])
                M.quads('lampeorange' if l2 else 'tunnellight',a(-.8,.14),a(.8,.14),a(.8,-.14),a(-.8,-.14))
        corridor(w,dtm-q[:,2]<2.6,w['he']+.45,-.14,0)      # sous un immeuble : sol au niveau de la chaussee
    else:
        w['deep']=np.zeros(n,bool); el=q[:,2]-dtm; brg=np.zeros(n,bool)
        if w['bri']: brg=el>1.2
        w['brg']=brg; corridor(w,~brg,h+.25,-.12,0)
        for sd in(1,-1):
            W_=w['larg%d'%sd]; ok=W_>.2; w[sd]=W_
            # parapet cote vide
            w['trot%d'%sd]=np.where(ok,W_,0.); off=np.where(ok,W_,0)+.12; o3=at(w,sd*(h+off+2.2)); drop=(q[:,2]-sample(mnt,o3[:,0],o3[:,1])>2.2)|brg
            pr=(drop&~inside(at(w,sd*(h+off)),k,-.04)&(sample(bdist,*at(w,sd*(h+off))[:,:2].T)>.4))&(w['hc']!='service')
            from scipy.ndimage import binary_opening
            li=~inside(at(w,sd*(h+off)),k,-.04)&(w['hc']!='service'); pr=(binary_closing(np.pad(pr,6,mode='edge'),np.ones(7))[6:-6]&li) if pr.any() else pr; pr=binary_opening(np.pad(pr,2,mode='edge'),np.ones(3))[2:-2]
            pr&=~w['sep%d'%sd]&(W_<=.2)&~trot_(at(w,sd*(h+.6)),q[:,2]); w['par%d'%sd]=pr
            if pr.any():
                a=at(w,sd*(h+off)); b=at(w,sd*(h+off+.28)); u=lambda v:np.column_stack([s,np.full(n,v)])
                grillage.muret(strip,a,b,up,pr,u,sd); grillage.suite(gril_,(a+b)/2,pr)
        if brg.any():
            o=h+1.75; u=lambda v:np.column_stack([s,np.full(n,v)])
            strip('concrete',at(w,o,-1.),at(w,-o,-1.),brg,flip=True); strip('concrete',at(w,o,-.05),at(w,-o,-.05),brg)
            for sd in(1,-1): strip('concrete',at(w,sd*o,0),at(w,sd*o,-1.),brg,(u(1),u(0)),flip=(sd>0))
            f=[i for i in range(6,n-6,14) if brg[i] and el[i]>3.5 and not inside(np.array([[*q[i,:2],dtm[i]]]),k,-.8,3)[0]]
            if f: M.box('concrete',q[f,:2],w['tg'][f],None,.55,h[f]*.7,dtm[f]-1,q[f,2]-.9)
# ---------- enveloppe des tunnels : chaussee, trottoirs, parois et plafond (tunnels.py)
nd_open={i for w in V if not w['tun'] for i in w['idx']}; GA_=tunnels.enveloppe(V,SF,plafond,KT,aP,aH,aT,aK,M)[1]
for w in V:
    if not(w['tun'] and (w['t'].get('name') or '')=='Boulevard Louis II' and w['L']>30): continue
    f=np.arange(4,w['L']-3,6.); g_=lambda a_:np.interp(f,w['s'],a_); q=np.column_stack([g_(w['q'][:,j]) for j in range(3)]); t_=np.column_stack([g_(w['tg'][:,j]) for j in range(2)]); t_/=np.hypot(*t_.T)[:,None]; nr=np.c_[t_[:,1],-t_[:,0]]; c=q[:,:2]+nr*(g_(w['he'])-.3)[:,None]
    ok=~inside(np.c_[c+nr*.2,q[:,2]],w['k'],.1)&(g_(w['mer'].astype(float))>.5 if w.get('mer') is not None else True); c,q,t_,nr=c[ok],q[ok],t_[ok],nr[ok]; zt=plafond(c-nr*.3,q[:,2])+.05; u=np.linspace(0,2*np.pi,15)
    for a0,a1 in zip(u,u[1:]):
        P_=lambda a_,z_:np.c_[c+.38*(t_*np.cos(a_)+nr*np.sin(a_)),z_]; M.quads('colonne',P_(a0,q[:,2]),P_(a1,q[:,2]),P_(a1,zt),P_(a0,zt),n=np.c_[-(t_*np.cos((a0+a1)/2)+nr*np.sin((a0+a1)/2))*-1,0*zt])
    e=at(w,-(w['he']-.12)); ok=~inside(at(w,-(w['he']+.02)),w['k'],.12)&(w['mer'] if w.get('mer') is not None else True); i_=at(w,-(w['he']-.3)); s=w['s']; uv=(np.c_[s,s*0+.85],np.c_[s,s*0]); strip('concrete',i_+up*.85,i_,ok,uv,flip=True); strip('concrete',e+up*.85,i_+up*.85,ok,flip=True)
# ---------- pieton
for w in V:
    for sd in(1,-1): w.setdefault(sd,np.zeros(len(w['q'])))
aG,aD=(np.concatenate([w.pop(sd) for w in V]) for sd in(1,-1)); aHc=np.concatenate([w['hcl'] if w['tun'] else np.full(len(w['q']),4.6) for w in V])
def libre(c,t,h,ep=0.,bas=.6):
    """partie du profil en travers (bornes a droite et a gauche de l'axe) qui ne mord ni sur une chaussee ni sur son trottoir"""
    nl=np.c_[-t[:,1],t[:,0]]; U=np.linspace(-1,1,25); bad=np.zeros((len(c),25),bool)
    for e in((0.,) if ep==0 else(-ep,0.,ep)):
        p=(c[:,None,:2]+t[:,None]*e+nl[:,None]*(U[None]*h[:,None])[...,None]).reshape(-1,2); d,j=KT.query(p,k=48,distance_upper_bound=13); ok=np.isfinite(d); j=np.where(ok,j,0); v=p[:,None]-aP[j,:2]
        al=np.abs((v*aT[j]).sum(-1)); la=v[...,1]*aT[j][...,0]-v[...,0]*aT[j][...,1]; dz=np.repeat(c[:,2],25)[:,None]-aP[j,2]
        bad|=(ok&(al<1.1)&(la<aH[j]+aG[j]+.12)&(-la<aH[j]+aD[j]+.12)&(dz>-.5)&(dz<aHc[j]+bas)).any(1).reshape(-1,25)
    lo,hi=np.zeros(len(c)),np.zeros(len(c))
    for i in range(len(c)):
        b=np.flatnonzero(np.diff(np.r_[1,bad[i],1])); 
        if len(b): k=np.argmax(b[1::2]-b[::2]); lo[i],hi[i]=U[b[2*k]]*h[i],U[b[2*k+1]-1]*h[i]
    return lo,hi
for w in ways:
    if w['veh']: continue
    q,h,s=w['q'],w['h'],w['s']; n=len(q); dtm=sample(mnt,q[:,0],q[:,1]); al=np.ones(n,bool)
    if w['tun'] or w['t'].get('indoor')=='yes' or w['t'].get('conveying'): continue
    brg=(q[:,2]-dtm>1.2)&w['bri']; okb=(sample(bdist,q[:,0],q[:,1])>.2)|brg
    if w['bri'] and brg.any():
        for mt,a,b,f in(('passerelle',at(w,h,.05),at(w,-h,.05),0),('concrete',at(w,h,-.35),at(w,-h,-.35),1)): strip(mt,a,b,brg,flip=f)
        for sd in(1,-1): strip('concrete',at(w,sd*h,.05),at(w,sd*h,-.35),brg,flip=(sd>0)); strip('rail',at(w,sd*h,1.1),at(w,sd*h,.05),brg,(np.c_[s,s*0+1.1],np.c_[s,s*0]),flip=(sd>0)); strip('rail',at(w,sd*h,1.1),at(w,sd*h,.05),brg,(np.c_[s,s*0+1.1],np.c_[s,s*0]),flip=(sd<0))
    if w['hc']=='steps':
        dzt=q[-1,2]-q[0,2]; m=int(abs(dzt)/.17)
        if m>2 and w['L']>1:
            zi=np.sort(q[:,2]); f=(np.arange(m)+.5)/m*w['L']; sg=np.sign(dzt); zt=np.interp(f,s,q[:,2]); zt=np.maximum.accumulate(zt*sg)*sg
            c=np.column_stack([np.interp(f,s,q[:,j]) for j in range(2)]); t=np.column_stack([np.interp(f,s,w['tg'][:,j]) for j in range(2)]); t/=np.hypot(*t.T)[:,None]; ep=w['L']/m/2+.02; lo,hi=libre(np.c_[c,zt],t,np.interp(f,s,h),ep); ok=(np.interp(f,s,okb)>.5)&(hi-lo>.7); stats['marches otees']+=int((hi-lo<=.7).sum()); stats['marches']+=int(ok.sum()); c=c+np.c_[-t[:,1],t[:,0]]*((lo+hi)/2)[:,None]
            if ok.any(): M.box('steps',c[ok],t[ok],None,ep,((hi-lo)/2)[ok],zt[ok]-.6,zt[ok]+.08)
        corridor(w,okb&~brg,h+.1,-.25,60)
    elif w['hc']!='path':
        lo,hi=libre(q,w['tg'],h,.6,.2); o=okb&~brg&(hi-lo>.5); strip('paving',at(w,hi,.05),at(w,lo,.05),o); corridor(w,o,h+.15,-.06,60)
# ---------- rasterisation des corridors
F=np.concatenate(flat); r,c=rc(F[:,0],F[:,1]); r=np.round(r).astype(int); c=np.round(c).astype(int); o=(r>=0)&(r<H)&(c>=0)&(c<W); F,r,c=F[o],r[o],c[o]; key=r*W+c
o=np.lexsort((F[:,3],key)); key=key[o]; f=np.r_[True,key[1:]!=key[:-1]]; ku=key[f]; g.ravel()[ku]=F[o][f,2]
# couverture : au-dessus d'un tunnel que le sol releve ne recouvre pas assez, le terrain est remonte par-dessus et raccorde en pente
rue=np.zeros(H*W,bool); rue[ku[F[o][f,3]<25]]=True; rue0=rue.copy(); rue=nd_dil(rue.reshape(H,W),iterations=2).ravel(); bmr=bmask.ravel(); gr_=g.ravel(); av=gr_.copy(); sous=np.zeros(H*W,bool); toit_=np.full(H*W,-1e9)      # toit_ : sol minimal au-dessus d'un tunnel
for w in V:
    if not w['tun']: continue
    s=np.arange(.3,w['L']-.3,.3); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); hh=np.interp(s,w['s'],w['he']); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); nl=np.c_[-t[:,1],t[:,0]]; hc_=plafond(q[:,:2],q[:,2])
    for sd in(1,-1):
        for e in np.r_[np.linspace(0,1,14)*(w['he'].max()+.6),w['he'].max()+.6+np.arange(.35,7,.35)]:
            x=q[:,:2]+nl*(sd*e); r,c=rc(*x.T); i_=np.round(r).astype(int).clip(0,H-1)*W+np.round(c).astype(int).clip(0,W-1); ex_=np.maximum(0,e-hh-.6); y=hc_+.4-ex_*1.1; m=~rue[i_]&~bmr[i_]&(y>av[i_])&((ex_<=0)|(y>q[:,2]-1)); np.maximum.at(gr_,i_[m],y[m])
            m=(ex_<=0)&~bmr[i_]; sous[i_[m]]=True; np.maximum.at(toit_,i_[m],y[m])
print('terrain remonte sur les tunnels (m2)',round(int((gr_-av>.1).sum())*R*R))
# ---------- murs de soutenement : la ou une voie est encaissee, un mur droit remplace le talus abrupt.
# Hauteurs lues avant tout degagement ; le terrain est ensuite recule derriere le mur (1,4 m : plus que la maille du terrain).
av=gr_.copy().reshape(H,W); lm_=0
def dessus(p_,z_):
    """niveau de la chaussee qui surplombe un point (sinon 1e9)"""
    d,j=KT.query(p_,k=56,distance_upper_bound=11); ok=np.isfinite(d); j=np.where(ok,j,0); v=p_[:,None]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0]); return np.where(ok&(al<1.1)&(la<aH[j]+.4)&(aP[j,2]-z_[:,None]>1.6),aP[j,2],1e9).min(1)
for w in V:
    if w['tun'] or len(w['q'])<2: continue
    q,h,s=w['q'],w['h'],w['s']; n=len(q)
    for sd in(1,-1):
        of=np.maximum(w['trot%d'%sd],1.2)+.3; sur=np.minimum(dessus(at(w,sd*(h+.5))[:,:2],q[:,2]),dessus(at(w,sd*(h+1.4))[:,:2],q[:,2]))<1e8      # une autre chaussee juste au-dessus : mur au ras de la voie
        sur=nd_dil(sur,iterations=2) if sur.any() else sur; of=gaussian_filter1d(np.where(sur,.3,of),1.,mode='nearest'); a=at(w,sd*(h+of)); w['sur%d'%sd]=sur; y=np.median([sample(av,*at(w,sd*(h+of+k_))[:,:2].T) for k_ in(.7,1.2,1.7)],0); nez=inside(a,w['k'],-1.4,1.6); lib=~nez&(sample(bdist,a[:,0],a[:,1])>.35)&(sample(bdist,*at(w,sd*(h+of+.8))[:,:2].T)>.2)&~w['brg']&~w['sep%d'%sd]
        m=(y-q[:,2]>1.1)&lib; m=binary_closing(np.pad(m,3,mode='edge'),np.ones(5))[3:-3]&lib&(y-q[:,2]>.5); m=binary_opening(np.pad(m,3,mode='edge'),np.ones(4))[3:-3]
        m[:-1]&=(np.diff(a[:,:2],axis=0)*w['tg'][:-1]).sum(1)>.2; w['mur%d'%sd]=np.where(m|nez&(y-q[:,2]>1.1),of+1.4,0.)
        if m.sum()<2: continue
        W1=gaussian_filter1d(m.astype(float),1.5,mode='nearest'); top=gaussian_filter1d(np.where(m,np.minimum(y,q[:,2]+9),0.),1.5,mode='nearest')/np.maximum(W1,1e-6)+.12; top=np.minimum(top,dessus(a[:,:2],q[:,2])-.12)
        A_,B_=a.copy(),a.copy(); A_[:,2]=q[:,2]-.5; B_[:,2]=top; C_=at(w,sd*(h+of+2.6)); C_[:,2]=np.minimum(top,dessus(C_[:,:2],q[:,2])-.15); D_=B_.copy(); D_[:,:2]=at(w,sd*(h+of-.06))[:,:2]; D2=D_.copy(); D2[:,2]-=.22
        strip('stone',B_,A_,m,(np.c_[s,B_[:,2]],np.c_[s,A_[:,2]]),flip=(sd<0)); 
        E_=at(w,sd*(h+of+.4)); E_[:,2]=B_[:,2]; C2=C_.copy(); C2[:,2]-=.02; E2=E_.copy(); E2[:,2]-=.02
        for t_ in(0,1,2):        # couronnement en pierre, puis bande plantee : interrompus quand la hauteur saute
            i_=np.where(m[:-1]&m[1:]&(np.abs(np.diff(top))<.7))[0]
            if len(i_): X_,Y_=((E_,D_),(D_,D2),(C2,E2))[t_]; f4=(X_[i_],Y_[i_],Y_[i_+1],X_[i_+1]); M.quads('massif' if t_==2 else 'kerbtop',*(f4 if sd>0 else f4[::-1]),n=None if t_==1 else (0,0,1))
        for i_ in np.flatnonzero(m&~(np.r_[False,m[:-1]]&np.r_[m[1:],False])):        # retours : le mur est ferme a ses deux bouts
            x_=[np.r_[a[i_,:2],A_[i_,2]],np.r_[C_[i_,:2],A_[i_,2]],C_[i_],np.r_[a[i_,:2],top[i_]]]; v_=[(0,A_[i_,2]),(2.6,A_[i_,2]),(2.6,C_[i_,2]),(0,top[i_])]
            if dessus(C_[i_:i_+1,:2],q[i_:i_+1,2]-1.9)[0]<1e8 or trot_(C_[i_:i_+1],q[i_:i_+1,2])[0]: continue
            for o_ in((0,1,2,3),(3,2,1,0)): M.quads('stone',*[x_[y_][None] for y_ in o_],*[np.array([v_[y_]],float) for y_ in o_])
        lm_+=float(1.5*m.sum())
print('murs de soutenement (m)',round(lm_))
# talus : le terrain ne deborde pas dans la chaussee (1 m de degagement de chaque cote)
kr=set(); libre=np.ones(H*W,bool); libre[ku[F[o][f,3]<25]]=False; force=np.zeros(H*W,bool); bas=np.full(H*W,1e9); gr_=g.ravel()
for w in V:
    s=np.arange(0,w['L']+.2,.35); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); hh=np.interp(s,w['s'],w['h']); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); nl=np.c_[-t[:,1],t[:,0]]; dp_=np.interp(s,w['s'],w['deep'].astype(float))>.01
    for sd in(1,-1):
        tr_=np.interp(s,w['s'],w['trot%d'%sd]) if 'trot%d'%sd in w else 0*s; mu_=np.interp(s,w['s'],w['mur%d'%sd]) if 'mur%d'%sd in w else 0*s; su_=np.interp(s,w['s'],w['mur%d'%sd]*1. if 'mur%d'%sd in w else 0*w['s'])>.5; lim_=np.maximum(np.maximum(1.3,np.where(tr_>0,tr_+.35,0)),mu_)
        for e in np.arange(.25,max(1.31,lim_.max()+.01),.33):
            x=q[:,:2]+nl*(sd*(hh+np.minimum(e,lim_)))[:,None]; r,c=rc(*x[~dp_].T); r=np.round(r).astype(int).clip(0,H-1); c=np.round(c).astype(int).clip(0,W-1); np.minimum.at(bas,r*W+c,q[~dp_,2]+(.1 if e>.3 else -.1))
            k_=(su_&(e>.1))[~dp_]; i_=(r*W+c)[k_]; force[i_[(gr_[i_]>q[~dp_,2][k_]+.8)&(~rue0[i_]|(dessus(x[~dp_][k_],q[~dp_,2][k_])<1e8))]]=True
bas=np.maximum(bas,toit_); i_=np.where((libre|force)&(gr_>bas))[0]; gr_[i_]=bas[i_]; print('talus degages (m2)',round(len(i_)*R*R))
# ---------- entrees : parement mince dans le plan du talus, entre l'ouverture et le terrain ; rien ne depasse
g=gr_.reshape(H,W); bouches=[]; npa=0; nez=0
for w in V:      # le terrain s'arrete derriere le parement
    if not w['tun']: continue
    for e,sg in((0,1),(-1,-1)):
        if w['idx'][e] not in nd_open: continue
        c=w['q'][e]; t=w['tg'][e]*sg; h=float(w['he'][e]); l=np.array([-t[1],t[0]])
        for v in np.arange(-h-1.7,h+1.71,.3):
            f_=np.arange(-4.5,1.21,.3); x=c[:2]+np.outer(f_,t)+l*v; r,q_=rc(*x.T); i_=np.round(r).astype(int).clip(0,H-1)*W+np.round(q_).astype(int).clip(0,W-1); ok=(dessus(x,np.full(len(x),c[2]))>1e8)&((f_>-.3)|~sous[i_])&~bmr[i_]&(gr_[i_]>c[2]+.5); i_=i_[ok]; gr_[i_]=np.minimum(gr_[i_],c[2]-.12)
        # devant l'entree et ses ailes : le talus est taille en pente reguliere (pas de nez de roche entre deux bouches)
        f_,v_=np.meshgrid(np.arange(-9,-.29,.3),np.arange(-h-9,h+9.1,.3)); f_,v_=f_.ravel(),v_.ravel(); x=c[:2]+f_[:,None]*t+v_[:,None]*l; r,q_=rc(*x.T); i_=np.round(r).astype(int).clip(0,H-1)*W+np.round(q_).astype(int).clip(0,W-1)
        lv=c[2]-.12+1.1*np.maximum(0,np.abs(v_)-h-4.5)+1.1*np.maximum(0,-f_-4); lv=np.maximum(lv,toit_[i_]); ok=(gr_[i_]>lv)&(gr_[i_]<c[2]+14)&~bmr[i_]&~rue0[i_]; ok[ok]=dessus(x[ok],np.full(int(ok.sum()),c[2]))>1e8; np.minimum.at(gr_,i_[ok],lv[ok]); nez+=int(ok.sum())
# aiguilles : bandes de terrain de moins de 3 m laissees entre un degagement et un autre
from scipy.ndimage import grey_opening
op_=np.maximum(grey_opening(g,size=(8,8)),toit_.reshape(H,W)); pr_=nd_dil(rue0.reshape(H,W)[::4,::4],iterations=9); pr_=np.kron(pr_,np.ones((4,4),bool))[:H,:W]; ai_=(g-op_>.8)&pr_; g[ai_]=op_[ai_]; print('aiguilles rasees (m2)',round(int(ai_.sum())*R*R)); del op_,pr_
# petits restes de terrain enfermes entre des chaussees : ramenes au niveau de la route
from scipy.ndimage import label as nd_label,find_objects
li_,nl_=nd_label(~rue0.reshape(H,W)); ta_=np.bincount(li_.ravel(),minlength=nl_+1); ob_=find_objects(li_); ni_=0
for a_ in np.where((ta_>0)&(ta_*R*R<45))[0]:
    if a_==0: continue
    so=tuple(slice(max(0,o.start-3),o.stop+3) for o in ob_[a_-1]); m_=li_[so]==a_; bd_=nd_dil(m_,iterations=2)&rue0.reshape(H,W)[so]; ex_=bmask[so].astype(bool)
    if not bd_.any() or (ex_&m_).any(): continue
    nv_=g[so][bd_]; lv=float(np.median(nv_))+.12; lt_=np.maximum(lv,toit_.reshape(H,W)[so]); tr_=m_&(g[so]>lt_+.1)&(g[so]<lv+3.5)
    if tr_.any() and np.ptp(np.percentile(nv_,[10,90]))<1.5: g[so][tr_]=lt_[tr_]; ni_+=1
print('nez de talus tailles (cellules)',nez,'| ilots de terrain aplanis',ni_)
merlouis.creuser(V,g,rue0.reshape(H,W),sous.reshape(H,W),toit_.reshape(H,W))
JU_={}      # cotes d'une entree tournes vers l'entree jumelle : la facade commune s'en charge
for g_ in tunnels.jumelles(V,nd_open)[0]:
    for i_,(a_,_) in enumerate(g_): JU_[(a_['w']['k'],a_['e'])]=(i_>0,i_<len(g_)-1)      # gauche, droite
for w in V:
    if not w['tun']: continue
    for e,sg in((0,1),(-1,-1)):
        if w['idx'][e] not in nd_open: continue
        c=w['q'][e]; t=w['tg'][e]*sg; h=float(w['he'][e]); l=np.array([-t[1],t[0]]); bouches.append((w,c,t,h,float(w['hcl'][e])))
        f_=np.arange(-2.5,3,.25)
        for v in np.arange(-h-3,h+3.1,.25): x=c[:2]+np.outer(f_,t)+l*v; r,q_=rc(*x.T); hole[np.round(r).astype(int).clip(0,H-1),np.round(q_).astype(int).clip(0,W-1)]=True
        u=np.unique(np.round(np.r_[np.arange(-h-6,-h,.125),-h,np.linspace(-h,h,9),h,np.arange(h+.125,h+6.1,.125)],3)); p=c[:2]+u[:,None]*l; zr=SF.z(np.c_[c[:2]+np.clip(u,-h,h)[:,None]*l,np.full(len(u),c[2])])
        der=np.max([sample(av,*(p+t*k_).T) for k_ in(1.,1.6,2.2)],0); dev=np.minimum(sample(av,*(p-t*.8).T),sample(g,*(p-t*.8).T)); der=np.minimum(der,dessus(p+t*1.,np.full(len(u),c[2]))-.1); bat=np.max([sample(bmask.astype('f4'),*(p+t*k_).T) for k_ in(-.5,.6,1.5)],0)>.4
        ouv=np.abs(u)<=h+1e-3; dans=ouv|GA_.dedans(p+t*.15,zr)|GA_.dedans(p-t*.15,zr); pl=plafond(p,zr); top_=np.minimum(gaussian_filter1d(minimum_filter1d(der,3,mode='nearest'),1.5,mode='nearest')+.06,pl+1.3); top_=np.where(dans,np.maximum(top_,pl+.35),top_); bas=np.where(dans,pl-.02,np.minimum(dev,zr)-.4)
        # une autre chaussee traverse le plan de l'entree : elle reste degagee
        d,j=KT.query(p,k=48,distance_upper_bound=11); ok=np.isfinite(d); j=np.where(ok,j,0); v=p[:,None]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0]); m=ok&(aK[j]!=w['k'])&(al<1.1)&(la<aH[j]+.05)&(np.abs(aP[j,2]-c[2])<3.2); bas=np.maximum(bas,np.where(m,aP[j,2]+4.6,-99).max(1))
        a_,z_=GA_.etages(p); m=(z_<top_[a_])&(z_+4.9>bas[a_])      # la pierre passe au-dessus de toute galerie voisine, quel que soit son niveau
        if m.any(): np.maximum.at(bas,a_[m],plafond(p[a_[m]],z_[m])-.02)
        pres_=np.abs(u)<=h+1.9; ok=(top_-bas>.05)&~bat&(dans|(pres_&(der-zr>.6))|(der-dev>.7)); 
        for sd in(1,-1):          # les ailes s'arretent des que le talus rejoint le sol
            i_=[i for i in(range(len(u)) if sd>0 else range(len(u)-1,-1,-1)) if u[i]*sd>h+1e-3]; stop=False
            for i in i_: stop|=not ok[i]; ok[i]&=not stop
        i_=np.flatnonzero(dans)      # entre deux galeries proches : un pilier plein, du sol au linteau
        for a_,b_ in zip(i_,i_[1:]):
            if b_-a_>1 and u[b_]-u[a_]<3.2: x_=slice(a_+1,b_); ok[x_]=True; top_[x_]=np.maximum(top_[x_],np.maximum(top_[a_],top_[b_])); bas[x_]=np.minimum(bas[x_],np.minimum(dev,zr)[x_]-.4)
        k_=ok[:-1]&ok[1:]&(dans[:-1]&dans[1:]|~dans[:-1]|~dans[1:])
        A_,B_=np.c_[p,bas],np.c_[p,top_]; bi=bas.copy()
        ju_=JU_.get((w['k'],e),(0,0)); k_&=~((ju_[0]*(u[:-1]>=h-.01)+ju_[1]*(u[1:]<=-h+.01))>0)
        for a_ in np.where(k_)[0]:       # colonne de bord : le jambage descend au sol du cote de l'aile, la baie reste ouverte de l'autre
            z0,z1=bas[a_],bas[a_+1]
            if dans[a_]!=dans[a_+1]: z0=z1=min(z0,z1)
            x0,x1=p[a_],p[a_+1]; M.quads('stone',[[*x1,z1]],[[*x0,z0]],[[*x0,top_[a_]]],[[*x1,top_[a_+1]]],[[u[a_+1],z1]],[[u[a_],z0]],[[u[a_],top_[a_]]],[[u[a_+1],top_[a_+1]]],n=(-t[0],-t[1],0)); npa+=1
            y0,y1=x0+t*2.5,x1+t*2.5
            if abs(top_[a_+1]-top_[a_])<.12 and not(top_[a_]<pl[a_]+.3 and GA_.dedans(np.array([x0+t*1.2,y0]),np.full(2,zr[a_])).any()): M.quads('stone',[[*x0,top_[a_]]],[[*x1,top_[a_+1]]],[[*y1,top_[a_+1]]],[[*y0,top_[a_]]],[[u[a_],0]],[[u[a_+1],0]],[[u[a_+1],2.5]],[[u[a_],2.5]],n=(0,0,1))
print('entrees de tunnel',len(bouches),'panneaux de parement',npa)
import portails
verdure_=portails.batir(V,nd_open,M,lambda p,z:dessus(p,np.full(len(p),z)),lambda p:sample(bmask.astype('f4'),*p.T)>.4)
# ---------- abords des trottoirs : places plates, murs, jardins
import abords
barre_=np.zeros((H,W),bool); marches_=np.zeros((H,W),bool)
for w in V:
    if w['tun'] or 'mur1' not in w: continue
    for sd in(1,-1):
        for e_ in(-.3,.2,.7,1.2): x_=at(w,sd*(w['h']+np.maximum(w['mur%d'%sd]-1.4,0)+e_))[w['mur%d'%sd]>0]; barre_[abords.ij(x_)]=True
for P_,U_,N_,I_,C_,k_ in M.d.get('steps',[]): marches_[abords.ij(C_)]=True
marches_=nd_dil(marches_,iterations=2); hn_=nd_dil(hole,iterations=8)
exclu_=raster([shapely.Polygon(np.array(d_['p'])).buffer(0) for d_ in ilots_])|hn_|nd_dil(raster([shapely.Polygon(np.c_[np.array(d_['p'])[:,0]+OX,OY-np.array(d_['p'])[:,1]]).buffer(.6) for d_ in terr_]),iterations=1)
import place; _pl=raster([place.PLUS]); exclu_=exclu_|_pl; marches_=marches_|_pl      # dallage de la place du Casino : ni jardin ni muret
_AB=(g,bmask.astype(bool),rue0.reshape(H,W),tm_.astype(bool)&(tb_-g<1.5),land,exclu_,barre_,marches_,np.where(toit_.reshape(H,W)>-1e8,toit_.reshape(H,W),-1e3),bordT.reshape(-1,2,2),bordZ.reshape(-1,2))
if os.environ.get('DUMP_AB'): pickle.dump(_AB,open(os.environ['DUMP_AB'],'wb')); raise SystemExit
abord_,h0_,db_=abords.amenager(*_AB,M,gril_)
import place      # esplanade du Casino, d'un seul tenant
_bs=np.full((H,W),np.nan)
for t_ in np.linspace(.05,.95,6): _bs[abords.ij(_AB[9][:,0]*(1-t_)+_AB[9][:,1]*t_)]=_AB[10][:,0]*(1-t_)+_AB[10][:,1]*t_-.03
if os.environ.get('DUMP_PL'): place.garder(os.environ['DUMP_PL'],g,abord_,_AB[1]|_AB[2]|_AB[3],_bs,M); raise SystemExit      # mise au point du dallage seul
place.amenager(g,abord_,_AB[1]|_AB[2]|_AB[3],_bs,M); np.save(f'{RAW}/g_abord.npy',abord_)
# ---------- dessous des chaussees en surplomb (autre voie ou vide) : dalle de beton
# (07_terrain abaissera le sol sous les immeubles au niveau du pied de facade : on en tient compte des maintenant)
_i=edt(bmask.astype(bool),return_distances=False,return_indices=True); gb_=np.minimum(g,g[_i[0],_i[1]]); del _i
ld_=0
for w in V:
    if w['tun'] or len(w['q'])<3: continue
    q,h,s=w['q'],w['h'],w['s']; bas_=np.any([q[:,2]-sample(g,*at(w,u_*h)[:,:2].T)>1.3 for u_ in(-1,-.5,0,.5,1)]+[q[:,2]-sample(gb_,*at(w,u_*h)[:,:2].T)>1.3 for u_ in(-.6,0,.6)],0)&~w['brg']
    if not bas_.any(): continue
    m=nd_dil(bas_,iterations=2)&~w['brg']; oL,oR=h+np.where(w['sep1'],0,w['trot1']+.4),h+np.where(w['sep-1'],0,w['trot-1']+.4); ld_+=1.5*m.sum(); uv=(np.c_[s,s*0+1],np.c_[s,s*0])
    strip('concrete',at(w,oL,-.85),at(w,-oR,-.85),m,flip=True); strip('concrete',at(w,oL,-.03),at(w,oL,-.85),m,uv); strip('concrete',at(w,-oR,-.03),at(w,-oR,-.85),m,uv,flip=True)
print('dalles sous chaussee en surplomb (m)',round(ld_))
# chemins et marches restes en l'air la ou le terrain a ete recule : retires ; parapet partout ou le sol fini tombe a pic
for mt in('paving','steps'):
    for x_,(P_,U_,N_,I_,C_,k_) in enumerate(M.d.get(mt,[])):
        m=C_[:,2]-sample(g,C_[:,0],C_[:,1])<(.7 if mt=='paving' else .9); n_=int(m.sum()); v_=np.repeat(m,k_); stats[mt+' en l air']+=len(m)-n_; M.d[mt][x_]=(P_[v_],U_[v_],N_[v_],np.arange(n_)[:,None]*k_+(np.array([0,1,2,0,2,3]) if k_==4 else np.arange(3)),C_[m],k_)
M.d.setdefault('paving',[]).extend(M.d.pop('passerelle',[]))
for w in V:
    if w['tun'] or len(w['q'])<5: continue
    q,h,s=w['q'],w['h'],w['s']; n=len(q)
    for sd in(1,-1):
        off=w['larg%d'%sd]+.1; b_=at(w,sd*(h+off)); bas_=np.min([sample(g,*at(w,sd*(h+off+k_))[:,:2].T) for k_ in(.9,1.6,2.4)],0); li=~inside(b_,w['k'],-.04)&(sample(bdist,b_[:,0],b_[:,1])>.4)&~w['par%d'%sd]&(w['mur%d'%sd]<=0)&~w['sep%d'%sd]&(w['larg%d'%sd]<=.2)&~trot_(at(w,sd*(h+.6)),q[:,2])
        l2=li&(dessus(at(w,sd*(h+off+1.2))[:,:2],q[:,2]-1.9)>1e8); m=grillage.plein((b_[:,2]-bas_>1.3)&l2,(b_[:,2]-bas_>.7)&l2,1.5,12.,0.)&li; m=binary_opening(np.pad(m,3,mode='edge'),np.ones(3))[3:-3]
        if m.sum()<3: continue
        a=at(w,sd*(h+off)); b=at(w,sd*(h+off+.26)); u=lambda v:np.column_stack([s,np.full(n,v)]); stats['parapets ajoutes (m)']+=int(1.5*m.sum())
        grillage.muret(strip,a,b,up,m,u,sd); grillage.suite(gril_,(a+b)/2,m)
_pi=shapely.STRtree([shapely.LineString(w['q'][:,:2]) for w in ways if not w['veh'] and len(w['q'])>1])
def passe_(P,z,a,b):
    """rien ne passe entre deux bouts de grillage : ni rue, ni immeuble, ni escalier, ni chemin"""
    return not(inside(np.c_[P,z],-1,.1).any() or (sample(bdist,*P.T)<.2).any() or marches_[abords.ij(P)].any() or len(_pi.query(shapely.LineString([a,b]),predicate='intersects')))
grillage.bords(M,gril_,bordT.reshape(-1,2,2),bordZ.reshape(-1,2),g,bdist,trot_,lambda p,z:dessus(p,z-1.9)<1e8); mu_=abords.planter(g,abord_,_AB[1],_AB[2],_AB[3],marches_,_AB[9],_AB[10],gril_,M); grillage.pose(M,gril_,terr_,passe_); open(f'{OUT}/plantes.bin','ab').write(verdure_.astype('f4').tobytes()); j_=json.load(open(f'{OUT}/terrasses.json')); j_['m']=mu_; json.dump(j_,open(f'{OUT}/terrasses.json','w'),separators=(',',':')); print(dict(stats))
r,c=rc(creux_[:,0],creux_[:,1]); r=np.round(r).astype(int).clip(0,H-1); c=np.round(c).astype(int).clip(0,W-1); np.minimum.at(g,(r,c),creux_[:,2])      # sous la terrasse et le bord de la rue haute : terrain au niveau bas, il ne perce pas le mur
merlouis.creuser(V,g,rue0.reshape(H,W),sous.reshape(H,W)); merlouis.dalle(M,V,g,np.load(f'{RAW}/g_mns.npy',mmap_mode='r'))
mod=np.zeros(H*W,bool); mod[ku]=True; mod=mod.reshape(H,W); road=np.zeros(H*W,bool); road[ku[F[o][f,3]<25]]=True
np.save(f'{RAW}/g_flat.npy',g); np.save(f'{RAW}/g_hole.npy',hole); np.save(f'{RAW}/g_road.npy',road.reshape(H,W)); np.save(f'{RAW}/g_mod.npy',mod)
_c=GA_.comblements(); pickle.dump(dict(arr=np.c_[_c,plafond(_c[:,:2],_c[:,2])-_c[:,2]],V=V,portals=[(q,t,h,H_) for _,q,t,h,H_ in bouches]),open(f'{RAW}/veh.pkl','wb'))
pickle.dump(M,open(f'{RAW}/roadmesh.pkl','wb'))
print('pixels decaisses',mod.sum(),'trous',hole.sum())
