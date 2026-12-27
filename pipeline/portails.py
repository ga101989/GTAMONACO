"""Entrees de tunnel a la monegasque (modele : tunnel du Rocher, avenue Albert II) : facade enduite, une arche surbaissee
bordee de pierre par galerie, pilier entre deux arches, corniche, balustrade a piles de pierre et verdure derriere.
Sous un immeuble ou sous une rue, seule l'arche et son encadrement sont poses."""
import numpy as np
from common import *
import tunnels
from scipy.spatial import cKDTree
AV=.32; EP=.55; AIL=.45      # avancee devant la bouche, retour a l'interieur, enduit au-dela de l'encadrement
def _groupes(V,ouverts):
    G,bord=tunnels.jumelles(V,ouverts); pris={(a['w']['k'],a['e']) for g in G for a,_ in g}
    for w in V:
        if w['tun'] and w['hc']!='service':
            for e,s in((0,1),(-1,-1)):
                if w['idx'][e] in ouverts and (w['k'],e) not in pris: G.append([(dict(w=w,e=e,s=s,c=w['q'][e],t=w['tg'][e]*s),None)])
    H=[]      # deux voies presque confondues a l'entree : une seule baie
    for g in G:
        a=g[0][0]; h=next((h for h in H if len(g)==1 and len(h)==1+sum(j==-9 for _,j in h[1:]) and np.hypot(*(h[0][0]['c'][:2]-a['c'][:2]))<2.6 and abs(h[0][0]['c'][2]-a['c'][2])<1 and h[0][0]['t']@a['t']>.8),None)
        if h is None: H.append(g)
        else: h.append((a,-9))
    return H,bord
def _baies(g,bord):
    """bords de chaque baie ; deux galeries qui se confondent a l'entree n'en font qu'une"""
    B=[]
    for a,j in g:
        l,r,h,z=bord(a,1),bord(a,-1),float(a['c'][2]+a['w']['hcl'][a['e']]),float(a['c'][2])
        if j is not None and j<.12: b=B[-1]; d=b['r']-b['l']; b['l'],b['r']=(l if (l-b['l'])@d<0 else b['l']),(r if (r-b['r'])@d>0 else b['r']); b['h']=min(b['h'],h); b['z']=min(b['z'],z); b['a'].append(a)
        else: B.append(dict(l=l,r=r,h=h,z=z,a=[a]))
    return B
def _croise(V):
    """altitude de la chaussee d'une autre voie au point p, au niveau de l'entree ; -99 sinon. ks : galeries de l'entree, nd : ses noeuds (les rues qui en sortent ne comptent pas)"""
    W=[w for w in V if len(w['q'])>1]; P=np.concatenate([w['q'] for w in W]); H=np.concatenate([w['h'] for w in W]); T=np.concatenate([w['tg'] for w in W]); K=np.concatenate([np.full(len(w['q']),w['k']) for w in W]); A=cKDTree(P[:,:2])
    def f(p,z,ks,nd):
        p=np.asarray(p).reshape(-1,2); s=[w['k'] for w in W if not w['tun'] and (w['idx'][0] in nd or w['idx'][-1] in nd)]; d,j=A.query(p,k=48,distance_upper_bound=11); ok=np.isfinite(d); j=np.where(ok,j,0); v=p[:,None]-P[j,:2]; al=np.abs((v*T[j]).sum(-1)); la=np.abs(v[...,0]*T[j][...,1]-v[...,1]*T[j][...,0])
        return np.where(ok&~np.isin(K[j],ks+s)&(al<1.1)&(la<H[j]+.05)&(np.abs(P[j,2]-z)<3.2),P[j,2],-99.).max(1)
    return f
def batir(V,ouverts,M,toit,bat):
    """toit(p,z) : altitude de la rue au-dessus ; bat(p) : immeuble ?"""
    rue0=_croise(V); ote=[]; G,bord=_groupes(V,ouverts); rng=np.random.default_rng(8); PL=[]; n=nb=0
    for g in G:
        B=_baies(g,bord); t=np.mean([a['t'] for a,_ in g],0); t/=np.hypot(*t); ks=[a['w']['k'] for a,_ in g]; nd={a['w']['idx'][a['e']] for a,_ in g}; rue=lambda p,z,ks:rue0(p,z,ks,nd); hm=max(b['h'] for b in B); P=np.array([b[k] for b in B for k in 'lr']); f=lambda x,e:np.asarray(x)+t*e
        pied=[]      # une autre voie passe au pied de l'arche : pas de facade, l'entree reste ouverte
        for b in B:
            d=b['r']-b['l']; d=d/np.hypot(*d); pied+=[rue(f(b[k]+d*sg*e,q),b['z'],ks).max()>-90 for k,sg in(('l',-1),('r',1)) for e in(-.1,.35) for q in(-.3,.2)]
        if any(pied): ote.append((g[0][0]['w']['t'].get('name') or '-',int(P[0,0]-OX),int(OY-P[0,1]))); continue
        im=bat(np.concatenate([f(P,.0),f(P.mean(0)[None],.6),f(P,.8)])).mean()>.35; to=float(np.min([toit(f(P,e),hm-.8) for e in(-.3,.8,2.)])); haut=hm+(.35 if im else 2.1); bal=not im
        if to-.12<haut: haut=max(hm+.2,to-.12); bal=False
        # encadrements et enduit au-dessus des arches
        larg=[min(.45,.5*float(np.hypot(*(B[i]['l']-B[i-1]['r'])))) if i else .45 for i in range(len(B))]+[.45]
        def pan(mat,x0,x1,z0,z1,e,s0=0.,ss=None):
            """panneau vertical entre deux points au sol, face vers l'exterieur"""
            x0,x1=f(x0,e).reshape(-1,2),f(x1,e).reshape(-1,2); o=np.ones(len(x0)); z0,z1=np.broadcast_to(z0,(len(x0),2)),np.broadcast_to(z1,(len(x0),2)); l=np.hypot(*(x1-x0).T); s0=o*s0
            M.quads(mat,np.c_[x0,z0[:,0]],np.c_[x1,z0[:,1]],np.c_[x1,z1[:,1]],np.c_[x0,z1[:,0]],np.c_[s0,z0[:,0]],np.c_[s0+l,z0[:,1]],np.c_[s0+l,z1[:,1]],np.c_[s0,z1[:,0]],n=(-t[0],-t[1],0))
        for i,b in enumerate(B):
            W=float(np.hypot(*(b['r']-b['l']))); d=(b['r']-b['l'])/W; H=b['h']-b['z']; fl=min(1.45,.3*H,.22*W); hb_=max(float(a['w']['h'][a['e']]) for a in b['a']) if len(b['a'])<2 else W/2-.9; g_=np.sqrt(max(0.,1-(min(1.,max(0.,hb_-.2)/(W/2)))**2))**.8; fl=max(.25,min(fl,(H-.03-min(4.1,H-.22))/max(1-g_,.02))); zs=b['h']-.03-fl; a=np.linspace(np.pi,0,33); u=W/2+W/2*np.cos(a); z=zs+fl*np.sin(a)**.8; x=b['l']+d*u[:,None]
            cr=np.max([rue(f(x,e),b['z'],ks) for e in(-.3,.3)],0); z=np.minimum(np.maximum(z,np.where(cr>-90,cr+4.6,-99)),haut-.05); pan('enduit',x[:-1],x[1:],np.c_[z[:-1],z[1:]],haut,-AV)
            I=np.r_[[[0,b['z']-.5]],np.c_[u,z],[[W,b['z']-.5]]]; q=np.diff(I,axis=0); q/=np.maximum(np.hypot(*q.T),1e-9)[:,None]; no=np.r_[q[:1],q[1:]+q[:-1],q[-1:]]; no/=np.maximum(np.hypot(*no.T),1e-9)[:,None]; no=np.c_[-no[:,1],no[:,0]]      # normale vers l'exterieur de l'arche
            bw=np.interp(I[:,0]/W,[0,1],[larg[i],larg[i+1]]); X=I+no*bw[:,None]; X[0]=[-larg[i],I[0,1]]; X[-1]=[W+larg[i+1],I[-1,1]]; X[:,1]=np.minimum(X[:,1],haut-.02); s=np.r_[0,np.cumsum(np.hypot(*np.diff((I+X)/2,axis=0).T))]; o=0*s; p3=lambda A,e:np.c_[f(b['l']+d*A[:,:1],e),A[:,1]]
            i0,x0,x1,i1=p3(I,-AV-.08),p3(X,-AV-.08),p3(X,-AV),p3(I,EP)
            M.quads('voussoir',i0[:-1],i0[1:],x0[1:],x0[:-1],np.c_[s[:-1],o[1:]],np.c_[s[1:],o[1:]],np.c_[s[1:],bw[1:]],np.c_[s[:-1],bw[:-1]],n=(-t[0],-t[1],0)); k=np.c_[d[None]*(-no[:,:1]),-no[:,1]]
            for A,C,sg in((i1,i0,1),(x0,x1,-1)): M.quads('voussoir',A[:-1],A[1:],C[1:],C[:-1],np.c_[s[:-1],o[1:]],np.c_[s[1:],o[1:]],np.c_[s[1:],o[1:]+.45],np.c_[s[:-1],o[1:]+.45],n=(k[:-1]+k[1:])*sg)
            nb+=1
        for b,c in zip(B,B[1:]): pan('voussoir' if np.hypot(*(c['l']-b['r']))<.95 else 'enduit',b['r'],c['l'],min(b['z'],c['z'])-.5,haut,-AV-(.02 if np.hypot(*(c['l']-b['r']))<.95 else 0)); pan('enduit',b['r'],c['l'],max(b['h'],c['h'])-.6,haut,-AV-.025)
        # ailes : enduit de part et d'autre, tant que la place est libre
        bouts=[]
        for b,k,sg in((B[0],'l',-1),(B[-1],'r',1)):
            d=(b['r']-b['l']); d/=np.hypot(*d); e=np.arange(0,.45+AIL+.01,.15); x=b[k]+d*sg*e[:,None]; pris=bat(x)|bat(f(x,-.4))|(np.max([rue(f(x,q),b['z'],ks) for q in(-.4,.3)],0)>-90); pris[:2]=False; m=int(np.argmax(pris)) if pris.any() else len(e); y=x[m-1]; bouts.append(y); o_,p_=(y,b[k]) if sg<0 else (b[k],y); pan('enduit',o_,p_,b['z']-.6,haut,-AV)
            if not im: M.quads('enduit',[[*f(y,-AV),b['z']-.6]],[[*f(y,1.),b['z']-.6]],[[*f(y,1.),haut]],[[*f(y,-AV),haut]],[[0,b['z']]],[[1.3,b['z']]],[[1.3,haut]],[[0,haut]],n=(d[0]*sg,d[1]*sg,0))
        for a,_ in g: a['w'].setdefault('fac',{})[a['e']]=(AV+.16,(haut+hm)/2+.12 if bal else hm+.45)
        n+=1
        if not bal: continue
        # couronnement : dalle, corniche, balustrade, plantations
        c=np.array([bouts[0],*P,bouts[1]]); s=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]; c=c[np.r_[True,np.diff(s)>.02]]; s=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]; L=s[-1]; at=lambda v:np.c_[np.interp(v,s,c[:,0]),np.interp(v,s,c[:,1])]
        A,C=c[:-1],c[1:]; o=np.full(len(A),haut); M.quads('concrete',np.c_[f(A,-AV),o],np.c_[f(C,-AV),o],np.c_[f(C,2.8),o],np.c_[f(A,2.8),o],n=(0,0,1))
        d=(C-A)/np.hypot(*(C-A).T)[:,None]; l=np.hypot(*(C-A).T)/2; m=(A+C)/2; M.box('kerbtop',f(m,-AV+.08),d,None,l+.06,.16,haut-.16,haut+.06); M.box('stone',f(m,-AV+.2),d,None,l,.14,haut+.05,haut+.42)
        k=max(2,int(round(L/3.2))+1); v=np.linspace(.3,L-.3,k); p=at(v); dp=at(v+.05)-at(v-.05); dp/=np.maximum(np.hypot(*dp.T),1e-9)[:,None]; M.box('stone',f(p,-AV+.24),dp,None,.27,.24,haut,haut+1.02); M.box('kerbtop',f(p,-AV+.24),dp,None,.32,.29,haut+1.02,haut+1.1)
        for v0,v1 in zip(v,v[1:]):
            x,y=f(at([v0+.27]),-AV+.24)[0],f(at([v1-.27]),-AV+.24)[0]; l_=float(np.hypot(*(y-x))); M.quads('rail',[[*x,haut+.42]],[[*y,haut+.42]],[[*y,haut+.98]],[[*x,haut+.98]],[[0,0]],[[l_,0]],[[l_,1]],[[0,1]])
        for e,q,r0 in((1.05,.75,.42),(1.95,1.,.6)):
            v=np.arange(.4,L-.3,q); v=v+.2*rng.random(len(v)); p=f(at(v),e+.25*rng.random()); r=r0+.2*rng.random(len(v)); PL.append(np.c_[p[:,0]-OX,np.full(len(v),haut-.05),OY-p[:,1],r,r*(1.2+.8*rng.random(len(v))),rng.choice(5,len(v),p=[.5,.27,.08,.08,.07])])
    print('entrees sans facade, une autre voie passe au pied :',ote)
    print('facades de tunnel',n,'arches',nb,'couronnees',len(PL)//2); return np.concatenate(PL) if PL else np.zeros((0,6))
