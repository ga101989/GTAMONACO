"""Arbres degages : aucun tronc ni feuillage ne traverse un mur, un immeuble, une dalle, un grillage, un trottoir ou une chaussee affiches.
Lit les arbres releves par 08_details, les pose sur le sol affiche, reduit leur couronne, la remonte (arbre d'alignement, tronc nu) ou les retire.
Avec --controle : compte seulement les arbres genants de trees.bin."""
import sys, collections, numpy as np, numba as nb
from common import *
from rayons import *
NX,NY=int(X1-X0),int(Y1-Y0); cx=lambda x:np.clip((x-(X0-OX)).astype(int),0,NX-1); cy=lambda z:np.clip((z-(OY-Y1)).astype(int),0,NY-1); ctl='--controle' in sys.argv
Q=np.fromfile(f'{OUT}/trees.bin' if ctl else f'{RAW}/arbres_brut.f4','f4').reshape(-1,7).astype('f8')
if not ctl: Q[Q[:,5]==3,4]=2.6
#            0 boule  1 pin   2 feuillu  3 palmier  4 alignement
BAS=np.array([.25,.66,.26,.70,.55]); PORT=np.array([1.05,1.,.9,1.5,.92]); HAUT=np.array([[.3,.5,.78],[.7,.8,.92],[.3,.55,.8],[.78,.86,.92],[.6,.75,.88]]); LARG=np.array([[1,1,.7],[1,1,.6],[1,1,.7],[.8,1,.8],[1,1,.6]])
from scipy.ndimage import binary_dilation
la=np.zeros((NX,NY),bool); la[cx(Q[:,0]),cy(Q[:,2])]=True; la=binary_dilation(la,iterations=9)
def jeu(L):
    T=np.concatenate(L).astype('f8'); T=T[np.isfinite(T).all((1,2))]; x,z=cx(T[...,0].ravel()).reshape(-1,3),cy(T[...,2].ravel()).reshape(-1,3); k=la[x[:,0],z[:,0]]|la[x[:,1],z[:,1]]|la[x[:,2],z[:,2]]; T,x,z=T[k],x[k],z[k]; return T,*grid(x.min(1),x.max(1),z.min(1),z.max(1),la,NX,NY)
j,b=rd('roads'); D=collections.defaultdict(list)
for o in j: D[o['m']].append(tri(b,o))
pris=lambda *n:[t for k in n for t in D.get(k,[])]
MUR=pris('enduit','voussoir','stone','concrete','grillage','poteau','rail','colonne','tunnelwall','tunnelceil','tunnelcreme')
for n in('balconies','props'): j,b=rd(n); MUR+=[tri(b,o) for o in j]
j,b=rd('buildings'); MUR+=[tri(b,o) for o in j['walls']+j['roofs']]
TROT=pris('brique','sidewalk','parvis','kerbtop','vibreur','paving','steps','massif'); j,b=rd('terrain'); SOL=[tri(b,t['h'],t['h']['b']) for t in j['tiles'] if t.get('h')]
mur,trot,rue=jeu(MUR),jeu(TROT),jeu(pris('asphalt')); sol=jeu(SOL+TROT)
def touche(J,A,B): return cast(A,B,J[0],J[1],J[2],cx(A[:,0]),cy(A[:,2]),cx(B[:,0]),cy(B[:,2]),NY)>=0
@nb.njit(parallel=True,cache=True)
def hauteur(P,T,c,o,ax,ay,NY):
    """altitude du sol affiche la plus proche de P[:,1] a la verticale du point"""
    R=np.full(len(P),np.nan)
    for i in nb.prange(len(P)):
        x,z=P[i,0],P[i,2]; best=1e9
        for m in range(c[ax[i]*NY+ay[i]],c[ax[i]*NY+ay[i]+1]):
            v=T[o[m]]; d=(v[1,2]-v[2,2])*(v[0,0]-v[2,0])+(v[2,0]-v[1,0])*(v[0,2]-v[2,2])
            if abs(d)<1e-9: continue
            a=((v[1,2]-v[2,2])*(x-v[2,0])+(v[2,0]-v[1,0])*(z-v[2,2]))/d; b=((v[2,2]-v[0,2])*(x-v[2,0])+(v[0,0]-v[2,0])*(z-v[2,2]))/d
            if a<-1e-6 or b<-1e-6 or a+b>1+1e-6: continue
            y=a*v[0,1]+b*v[1,1]+(1-a-b)*v[2,1]
            if abs(y-P[i,1])<best: best=abs(y-P[i,1]); R[i]=y
    return R
AN=np.arange(12)*np.pi/6; CS=np.c_[np.cos(AN),np.sin(AN)]
def gene(q,det=False):
    """q (n,7) : vrai si l'arbre traverse quelque chose ; det : une colonne par cause"""
    n=len(q); k=q[:,5].astype(int); x,y,z,h=q[:,0],q[:,1]+.15,q[:,2],q[:,3]; r=q[:,4]*PORT[k]; G=np.zeros((n,4),bool)
    def rayons(X0_,Y0_,Z0_,X1_,Y1_,Z1_,J,m):
        s=np.broadcast_shapes(*(np.shape(v) for v in(X0_,Y0_,Z0_,X1_,Y1_,Z1_))); f=lambda v:np.broadcast_to(v,s).ravel().astype('f8'); return touche(J,np.c_[f(X0_),f(Y0_),f(Z0_)],np.c_[f(X1_),f(Y1_),f(Z1_)]).reshape(n,-1).any(1) if m else None
    c,s=CS[:,0][None],CS[:,1][None]; e=lambda v:v[:,None]
    # tronc : 35 cm libres autour, et rien au-dessus du pied jusqu'a la cime
    for f_ in(.35,1.1,2.2): u=np.minimum(f_,.6*h); G[:,0]|=rayons(e(x),e(y+u),e(z),e(x)+.35*c,e(y+u),e(z)+.35*s,mur,1)
    for J in(mur,trot,rue): G[:,0]|=rayons(e(x),e(y+.35),e(z),e(x),e(y+.97*h),e(z),J,1)
    # couronne contre murs, immeubles, dalles, grillages
    for i in range(3): u=e(y+h*HAUT[k,i]); w=e(r*LARG[k,i]); G[:,1]|=rayons(e(x),u,e(z),e(x)+w*c,u,e(z)+w*s,mur,1)
    b_=y+h*BAS[k]; t_=y+.9*h
    for w in(e(r)*.95,e(r)*.6): 
        px,pz=e(x)+w*c,e(z)+w*s
        for J in(mur,trot,rue): G[:,1]|=rayons(px,e(b_),pz,px,e(np.where(w[:,0]>.8*r,y+.7*h,t_)),pz,J,1)
        # passage libre sous les feuilles : 2,20 m au-dessus d'un trottoir, 3,20 m au-dessus d'une chaussee
        G[:,2]|=rayons(px,e(b_),pz,px,e(b_-2.2),pz,trot,1); G[:,3]|=rayons(px,e(b_),pz,px,e(b_-3.2),pz,rue,1)
    G[:,2]|=touche(trot,np.c_[x,b_,z],np.c_[x,b_-2.2,z]); G[:,3]|=touche(rue,np.c_[x,y+1,z],np.c_[x,y-.6,z])
    return G if det else G.any(1)
def par_lots(q,f,m=20000): return np.concatenate([f(q[i:i+m]) for i in range(0,len(q),m)]) if len(q) else np.zeros(0,bool)
if ctl:
    G=par_lots(Q,lambda q:gene(q,True)); print('arbres',len(Q),'| genants',int(G.any(1).sum()),dict(zip(('tronc','couronne dans un mur','trop bas sur trottoir','sur chaussee'),G.sum(0).tolist()))); np.save(f'{RAW}/arbres_genants.npy',Q[G.any(1)]); sys.exit()
st=collections.Counter(); st['releves']=len(Q)
# pied sur le sol affiche
y=Q[:,1]+.15; s=hauteur(np.c_[Q[:,0],y,Q[:,2]],*sol,cx(Q[:,0]),cy(Q[:,2]),NY); d=np.where(np.isfinite(s),s-y,0.); Q[:,1]+=d; Q[:,3]-=np.maximum(d,0); ok=(np.abs(d)<2.5)&(Q[:,3]>1.8); st['pied recale (>30 cm)']=int((ok&(np.abs(d)>.3)).sum()); st['retires : sol disparu']=int((~ok).sum()); Q=Q[ok]
att=np.arange(len(Q)); fin=np.zeros(len(Q),bool); O=Q.copy()
for al in(0,1):
    for f in(1.,.8,.62,.46):
        q=Q[att].copy(); q[:,4]*=f; k=q[:,5].copy()
        if al: q[:,5]=4; bon=(q[:,3]>=4.3)&np.isin(k,(0,2)); q[:,4]=np.minimum(q[:,4],.42*q[:,3])
        else: bon=np.ones(len(q),bool)
        bon&=(q[:,4]>=.75)|(f==1.)&(q[:,4]>=.5); g=np.ones(len(q),bool); g[bon]=par_lots(q[bon],gene); O[att[~g]]=q[~g]; fin[att[~g]]=True; st[('tronc nu ' if al else 'libres ')+f'x{f}']=int((~g).sum()); att=att[g]
# dernier essai : decale de 1 a 2,5 m, sur un sol de meme hauteur
for dd in(1.,1.8,2.5):
    for an in range(8):
        for al in(0,1):
            q=Q[att].copy(); k=q[:,5].copy(); q[:,0]+=dd*np.cos(an*np.pi/4); q[:,2]+=dd*np.sin(an*np.pi/4); s=hauteur(np.c_[q[:,0],q[:,1]+.15,q[:,2]],*sol,cx(q[:,0]),cy(q[:,2]),NY); d=s-q[:,1]-.15; bon=np.isfinite(d)&(np.abs(np.nan_to_num(d))<1.); q[:,1]+=np.nan_to_num(d); q[:,4]*=.7
            if al: q[:,5]=4; bon&=(q[:,3]>=4.3)&np.isin(k,(0,2)); q[:,4]=np.minimum(q[:,4],.42*q[:,3])
            bon&=q[:,4]>=.75; g=np.ones(len(q),bool); g[bon]=par_lots(q[bon],gene); O[att[~g]]=q[~g]; fin[att[~g]]=True; st['decales']+=int((~g).sum()); att=att[g]
st['retires']=len(att); np.save(f'{RAW}/arbres_retires.npy',Q[att]); q=O[fin]
E_,N_=q[:,0]+OX,OY-q[:,2]; key=((E_-X0)//200).astype(int)*100+((N_-Y0)//200).astype(int); o=np.argsort(key,kind='stable'); q=q[o]; u,a,c=np.unique(key[o],return_index=True,return_counts=True)
q.astype('f4').tofile(f'{OUT}/trees.bin'); json.dump([[int(i),int(j),int(k)] for i,j,k in zip(u,a,c)],open(f'{OUT}/trees.json','w')); print('arbres',len(q),dict(st),collections.Counter(q[:,5].astype(int).tolist()))
