"""Interieur des tunnels : volume balaye de facon dense (tous les .5 m, jusqu'au sol, au plafond et aux parois) contre
tous les triangles affiches. Rien d'autre que la chaussee, les parois et les luminaires ne doit s'y trouver.
Verifie aussi que les entrees ne depassent pas du talus."""
import pickle, collections, numpy as np
from common import *; from rayons import *; from scipy.ndimage import binary_dilation; from surface import Surface
V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; CS=2.; NX,NY=int((X1-X0)/CS),int((Y1-Y0)/CS); sc=lambda p:np.column_stack([p[:,0]-OX,p[:,2],OY-p[:,1]]); SF=Surface(V)
A=[];B=[];K=[]
for k,w in enumerate(V):
    if not w['tun']: continue
    s=np.linspace(.2,w['L']-.2,max(2,int(w['L']/.5))); f=lambda a:np.interp(s,w['s'],a); q=np.column_stack([f(w['q'][:,j]) for j in range(3)]); t=np.column_stack([f(w['tg'][:,j]) for j in range(2)]); t/=np.hypot(*t.T)[:,None]; nl=np.c_[-t[:,1],t[:,0]]; h=f(w['h']); hc=f(w['hcl'])
    tech=.12
    G=[]
    for u in np.linspace(-1,1,13):
        o=q.copy(); o[:,:2]+=nl*(u*np.maximum(.2,(h if w.get('lim') is None else np.minimum(h,f(w['lim'][int(u<0)])-.2))-tech))[:,None]; o[:,2]=SF.z(o); a,b=o+[0,0,.06],o.copy(); b[:,2]+=np.maximum(1.8,hc-.25); A.append(sc(a));B.append(sc(b));K.append(np.full(len(s),k)); G.append(o)
    for o1,o2 in zip(G,G[1:]):
        for fz in(.08,.9,1.8,.9*0+2.6): a,b=o1.copy(),o2.copy(); a[:,2]+=np.minimum(fz,hc-.35); b[:,2]+=np.minimum(fz,hc-.35); A.append(sc(a));B.append(sc(b));K.append(np.full(len(s),k))
A,B,K=map(np.concatenate,(A,B,K)); cx=lambda x:np.clip(((x+OX-X0)/CS).astype(int),0,NX-1); cy=lambda z:np.clip(((OY-z-Y0)/CS).astype(int),0,NY-1)
near=np.zeros((NX,NY),bool); near[cx(A[:,0]),cy(A[:,2])]=True; near[cx(B[:,0]),cy(B[:,2])]=True; near=binary_dilation(near); L={}
j,b=rd('terrain'); L['terrain']=np.concatenate([tri(b,t['h'],t['h']['b']) for t in j['tiles'] if t.get('h')]); L['terrain lointain']=np.concatenate([tri(b,t['lo'],t['lo']['b']) for t in j['tiles'] if t.get('lo')])
j,b=rd('buildings'); L['mur']=np.concatenate([tri(b,o) for o in j['walls']]); L['toit']=np.concatenate([tri(b,o) for o in j['roofs']])
for n in('balconies','props','roads'):
    j,b=rd(n); by=collections.defaultdict(list)
    for o in j:
        if o['m'] not in('mark','tunnellight','asphalt'): by[o['m']].append(tri(b,o))
    for m,x in by.items(): L[n+':'+m]=np.concatenate(x)
tot=0
for n,T in L.items():
    x,z=cx(T[...,0].ravel()).reshape(-1,3),cy(T[...,2].ravel()).reshape(-1,3); k=near[x,z].any(1)|(np.ptp(x,1)>1)|(np.ptp(z,1)>1); T,x,z=T[k],x[k],z[k]
    if not len(T): continue
    c,o=grid(x.min(1),x.max(1),z.min(1),z.max(1),near,NX,NY); r=cast(A,B,T.astype('f8'),c,o,cx(A[:,0]),cy(A[:,2]),cx(B[:,0]),cy(B[:,2]),NY); i=np.where(r>=0)[0]
    if len(i):
        m=sorted({(V[K[a]]['t'].get('name') or '-',int(A[a,0]//10*10),int(A[a,2]//10*10)) for a in i}); tot+=len(m); print(f'  {n} : {len(i)} rayons, {len(m)} endroits',m[:7])
print('controle interieur des tunnels :',len(A),'rayons,',tot,'endroits fautifs')
g=np.load(f'{RAW}/g_ter.npy'); bm=raster([shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]); op={i for w in V if not w['tun'] for i in w['idx']}; n=0; mal=[]
for w in V:
    if w['tun']:
        for e,sg in((0,1),(-1,-1)):
            if w['idx'][e] not in op: continue
            n+=1; t=w['tg'][e]*sg; p=w['q'][e,:2]+np.outer(np.arange(1,5,.5),t); y=sample(g,*p.T)-w['q'][e,2]-w['hcl'][e]; b=sample(bm.astype('f4'),*p.T)>.5
            if ((y<0)&~b).mean()>.5: mal.append((w['t'].get('name') or '-',round(w['q'][e,0]-OX),round(OY-w['q'][e,1]),round(float(np.median(y)),1)))
print('entrees de tunnel :',n,'dont tube apparent derriere l\'entree :',len(mal),mal[:12])
