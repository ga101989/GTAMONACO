"""Controle : marches d'escalier et dallages pietons qui depassent sur une chaussee, sur la geometrie reellement ecrite (roads.bin).
Complete 10_gabarit, qui ne regarde qu'a partir de 40 cm de haut."""
import pickle, collections, numpy as np
from scipy.spatial import cKDTree
from common import *; from rayons import *
V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; Q=np.concatenate([w['q'] for w in V]); T=np.concatenate([w['tg'] for w in V]); H=np.concatenate([w['h'] for w in V]); K=np.concatenate([np.full(len(w['q']),i) for i,w in enumerate(V)]); KT=cKDTree(Q[:,:2])
j,b=rd('roads'); L=collections.defaultdict(list)
for o in j:
    if o['m'] in('steps','paving'): L[o['m']].append(tri(b,o))
u=np.array([(i,k,6-i-k) for i in range(7) for k in range(7-i)])/6.
for m,x in L.items():
    t=np.concatenate(x).astype('f8'); p=np.einsum('ij,njk->nik',u,t).reshape(-1,3); p=np.column_stack([p[:,0]+OX,OY-p[:,2],p[:,1]]); bad=np.full(len(p),-1); 
    for a in range(0,len(p),200000):
        q=p[a:a+200000]; d,i=KT.query(q[:,:2],k=32,distance_upper_bound=11); ok=np.isfinite(d); i=np.where(ok,i,0); v=q[:,None,:2]-Q[i,:2]; al=np.abs((v*T[i]).sum(-1)); la=np.abs(v[...,0]*T[i][...,1]-v[...,1]*T[i][...,0]); dz=q[:,None,2]-Q[i,2]; o=ok&(al<.9)&(la<H[i]-.1)&(dz>.02)&(dz<4); bad[a:a+200000]=np.where(o.any(1),K[i[np.arange(len(q)),o.argmax(1)]],-1)
    s=bad>=0; tr=s.reshape(len(t),-1).any(1); n=collections.Counter((V[k]['t'].get('name') or V[k]['hc']) for k in bad[s]); print(m,': triangles sur une chaussee',int(tr.sum()),'sur',len(t),'| endroits de 10 m :',len(set(map(tuple,(p[s,:2]//10).astype(int)))),n.most_common(4))
