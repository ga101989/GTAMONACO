"""Controle : une voiture peut-elle parcourir chaque voie sans heurter un mur ou le terrain ? + precision des hauteurs."""
import pickle, collections, numpy as np
from common import *
from scipy.spatial import cKDTree
V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; B=pickle.load(open(f'{RAW}/bld.pkl','rb')); g=np.load(f'{RAW}/g_ter.npy'); hole=np.load(f'{RAW}/g_hole.npy')
Q=np.concatenate([b['P'] for b in B]); own=np.concatenate([np.full(len(b['P']),i) for i,b in enumerate(B)]); nz=np.concatenate([b['N'][:,2] for b in B]); m=nz==0; Q,own=Q[m],own[m]
wl=shapely.linestrings(np.stack([Q[:,0,:2],Q[:,1,:2]],1)); T=shapely.STRtree(wl); hit=collections.defaultdict(set); L=collections.Counter()
for w in V:
    for u in(-.85,-.45,0,.45,.85):
        p=w['q'][:,:2]+w['nl']*(w['h']*u)[:,None]; s=shapely.linestrings(np.stack([p[:-1],p[1:]],1)); a,b=T.query(s,predicate='intersects')
        for i,j in zip(a,b):
            z=w['q'][i,2]+1.2; f=.5; lo=(Q[j,0,2]+Q[j,1,2])/2; hi=(Q[j,2,2]+Q[j,3,2])/2
            if lo<z<hi: hit[(w['id'],w['hc'],w['t'].get('name') or '',w['tun'])].add(own[j])
    e=sample(g,*w['q'][:,:2].T,order=0)-w['q'][:,2]; r,c=rc(*w['q'][:,:2].T); hh=hole[np.round(r).astype(int),np.round(c).astype(int)]; bad=(e>.12)&(~w['deep'])&~hh; L['terrain perce la chaussee (m)']+=1.5*bad.sum(); L['total (m)']+=1.5*len(e)
blk=0
u256=200/256
for w in V:
    if not w['tun'] or not w['deep'].any(): continue
    s=np.arange(0,w['L'],.3); q=np.column_stack([np.interp(s,w['s'],w['q'][:,k]) for k in range(3)]); H_=4.9 if w['hc']!='service' else 3.3
    x=X0+np.round((q[:,0]-X0)/u256)*u256; y=Y0+np.round((q[:,1]-Y0)/u256)*u256; e=sample(g,x,y,order=1)-q[:,2]; r,c=rc(x,y); hh=hole[np.round(r).astype(int),np.round(c).astype(int)]
    up=e>H_-.3; j=np.where(up[1:]!=up[:-1])[0]          # franchissement : le terrain traverse le gabarit
    blk+=sum(1 for i in j if not hh[max(0,i-1):i+3].all())
print('traversees terrain/tunnel non percees',blk)
nt=[k for k in hit if k[3]]; ns=[k for k in hit if not k[3] and k[1]!='service']; print('voies obstruees par un mur : tunnels',len(nt),'| surface hors service',len(ns),'| desserte',sum(1 for k in hit if not k[3] and k[1]=='service'),'sur',len(V)); print(dict(L))
for k in (nt+ns)[:14]: print('  ',k,[(B[i]['meta']['n'],B[i]['meta']['id'][-8:]) for i in list(hit[k])[:2]])
mns=np.load(f'{RAW}/g_mns.npy'); E=[]
for b in B[::3]:
    c=b['RP'].mean(1); E.append((c[:,2]-sample(mns,c[:,0],c[:,1])))
E=np.abs(np.concatenate(E)); print('ecart toit modele / LiDAR : median %.2f m, p80 %.2f m, p90 %.2f m'%tuple(np.percentile(E,[50,80,90])))
