"""Controle de gabarit sur la geometrie REELLEMENT affichee (fichiers .bin) : on balaie le volume d'un vehicule
le long de chaque voie contre tous les triangles (terrain, murs, toits, balcons, voirie, divers), et on verifie
qu'aucun panneau ni arbre n'est plante dans une chaussee. Ecrit gabarit.json (points fautifs) pour la correction."""
import json, pickle, collections, sys, numpy as np, numba as nb
from common import *
V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; CS=2.; NX,NY=int((X1-X0)/CS),int((Y1-Y0)/CS)
sc=lambda p:np.column_stack([p[:,0]-OX,p[:,2],OY-p[:,1]])
# ---------- segments a tester : longitudinaux a plusieurs hauteurs + verticaux
A=[];B=[];K=[];S_=[]
for k,w in enumerate(V):
    n=max(2,int(w['L'])+1); s=np.linspace(0,w['L'],n); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); t/=np.maximum(np.hypot(*t.T),1e-6)[:,None]; h=np.interp(s,w['s'],w['h']); nl=np.c_[-t[:,1],t[:,0]]
    sv=w['hc']=='service'; top=2.4 if sv else 4. if not w['tun'] else min(4.,float(w['hcl'].min())-.25)
    for u in(-1,-.75,-.5,-.25,0,.25,.5,.75,1):
        o=q.copy(); o[:,:2]+=nl*(u*np.maximum(.2,(h if w.get('lim') is None else np.minimum(h,np.interp(s,w['s'],w['lim'][int(u<0)])-.2))-.3))[:,None]
        for z in((.4,1.2,2.2) if sv else(.4,1.2,min(2.4,top),top)): p=sc(o+[0,0,z]); A.append(p[:-1]);B.append(p[1:]);K.append(np.full(n-1,k));S_.append(s[:-1])
        A.append(sc(o+[0,0,.35]));B.append(sc(o+[0,0,top]));K.append(np.full(n,k));S_.append(s)
A,B,K,S_=map(np.concatenate,(A,B,K,S_))
cx=lambda x:np.clip(((x+OX-X0)/CS).astype(int),0,NX-1); cy=lambda z:np.clip(((OY-z-Y0)/CS).astype(int),0,NY-1)
near=np.zeros((NX,NY),bool); mx,mz=cx(A[:,0]),cy(A[:,2]); near[mx,mz]=True; near[cx(B[:,0]),cy(B[:,2])]=True
from scipy.ndimage import binary_dilation; near=binary_dilation(near)
from rayons import *
L={}
j,b=rd('terrain'); L['terrain']=np.concatenate([tri(b,t['h'],t['h']['b']) for t in j['tiles'] if t.get('h')])
if '--perce' in sys.argv:       # terrain residuel : abaisse au bord des voies, perce dans les tunnels
    raw=bytearray(b); ref=[]; pos=0; ls=np.concatenate([np.full(len(tri(b,t['h'],t['h']['b'])),i) for i,t in enumerate(j['tiles']) if t.get('h')]); st={}
    for i,t in enumerate(j['tiles']):
        if t.get('h'): st[i]=pos; pos+=t['h']['i']//3
    deepS=np.zeros(len(A),bool); Zr=np.zeros(len(A))
    for k,w in enumerate(V):
        m=K==k; deepS[m]=np.interp(S_[m],w['s'],w['deep'].astype(float))>.01 if w['tun'] else False; Zr[m]=np.interp(S_[m],w['s'],w['q'][:,2])
    T=L['terrain'].copy(); nb_=[0,0]
    for it in range(25):
        x,z=cx(T[...,0].ravel()).reshape(-1,3),cy(T[...,2].ravel()).reshape(-1,3); ki=np.where((near[x,z]).any(1))[0]; c,o=grid(x[ki].min(1),x[ki].max(1),z[ki].min(1),z[ki].max(1),near,NX,NY); r=cast(A,B,T[ki].astype('f8'),c,o,mx,mz,cx(B[:,0]),cy(B[:,2]),NY); s_=np.where(r>=0)[0]
        if not len(s_): break
        for a,f in {int(ki[r[a]]):a for a in s_}.items():
            t=j['tiles'][ls[a]]['h']; q=a-st[ls[a]]; ty,sz=('u4',4) if t['b'] else ('u2',2); ix=np.frombuffer(raw,ty,3,t['ix']+q*3*sz)
            if deepS[f] or it>11: np.frombuffer(raw,ty,3,t['ix']+q*3*sz)[:]=ix[0]; T[a]=T[a,0]; nb_[0]+=1
            else:
                for v in range(3):
                    if T[a,v,1]>Zr[f]-.06 and min(np.hypot(*(T[a,v,[0,2]]-A[f,[0,2]])),np.hypot(*(T[a,v,[0,2]]-B[f,[0,2]])))<2.6: np.frombuffer(raw,'f4',3,t['p']+int(ix[v])*12)[1]=Zr[f]-.06; nb_[1]+=1
        T=np.concatenate([tri(bytes(raw),t['h'],t['h']['b']) for t in j['tiles'] if t.get('h')])
    print('terrain : triangles perces',nb_[0],'sommets abaisses',nb_[1],'passes',it); L['terrain']=T; open(f'{OUT}/terrain.bin','wb').write(raw)
j,b=rd('buildings'); L['mur']=np.concatenate([tri(b,o) for o in j['walls']]); L['toit']=np.concatenate([tri(b,o) for o in j['roofs']])
for n in('balconies','props','roads'):
    j,b=rd(n); by=collections.defaultdict(list)
    for o in j:
        if o['m'] not in('mark','tunnellight','balglass'): by[o['m']].append(tri(b,o))
    for m,x in by.items(): L[n+':'+m]=np.concatenate(x)
out=[]; tot=collections.Counter()
for n,T in L.items():
    x,z=cx(T[...,0].ravel()).reshape(-1,3),cy(T[...,2].ravel()).reshape(-1,3); k=(near[x,z]).any(1)|((np.ptp(x,1)>1)|(np.ptp(z,1)>1)); T,x,z=T[k],x[k],z[k]
    if not len(T): continue
    c,o=grid(x.min(1),x.max(1),z.min(1),z.max(1),near,NX,NY); r=cast(A,B,T.astype('f8'),c,o,mx,mz,cx(B[:,0]),cy(B[:,2]),NY); i=np.where(r>=0)[0]
    pts=set((int(K[a]),int(S_[a]//6)) for a in i); tot[n]=len(pts)
    seen=set()
    for a in i:
        q=(int(K[a]),int(S_[a]//6))
        if q in seen: continue
        seen.add(q); w=V[q[0]]; out.append(dict(m=n,k=q[0],s=round(float(S_[a]),1),x=round(float(A[a,0]),1),y=round(float(A[a,1]),1),z=round(float(A[a,2]),1),n=w['t'].get('name') or '',c=w['hc'],t=int(w['tun'])))
print('voies touchees par matiere (troncons de 6 m) :',dict(tot),'sur',sum(int(w['L']//6)+1 for w in V))
# ---------- objets plantes dans la chaussee
from scipy.spatial import cKDTree
aP=np.concatenate([w['q'] for w in V]); aH=np.concatenate([w['h'] for w in V]); aT=np.concatenate([w['tg'] for w in V]); KT=cKDTree(aP[:,:2])
def clair(P):
    d,j=KT.query(P[:,:2],k=56,distance_upper_bound=12); ok=np.isfinite(d); j=np.where(ok,j,0); v=P[:,None,:2]-aP[j,:2]; al=np.abs((v*aT[j]).sum(-1)); la=np.abs(v[...,0]*aT[j][...,1]-v[...,1]*aT[j][...,0]); c=np.where(ok&(al<1.)&(np.abs(aP[j,2]-P[:,None,2])<2.6),la-aH[j],9.); return c.min(1)
_=0; S=json.load(open(f'{OUT}/signs.json')); P=np.array([[s['p'][0]+OX,OY-s['p'][2],s['p'][1]] for s in S]); c=clair(P); bad=[s for s,v in zip(S,c) if v<.15 and s['k']!='TUNNEL' and not s.get('tn')]
print('signaux dans une chaussee',len(bad),dict(collections.Counter(s['k'] for s in bad)))
t=np.fromfile(f'{OUT}/trees.bin','f4').reshape(-1,7); ct=clair(np.c_[t[:,0]+OX,OY-t[:,2],t[:,1]]); print('arbres dans une chaussee',int((ct<.05).sum()))
json.dump(out,open(f'{RAW}/gabarit.json','w')); 
for n in L:
    q=[o for o in out if o['m']==n]
    if q: print(' ',n,'| tunnels',sum(o['t'] for o in q),'| service',sum(o['c']=='service' for o in q),'|',collections.Counter(o['n'] or '-' for o in q).most_common(6))
