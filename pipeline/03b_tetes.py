"""Tetes de tunnel : les bases placent souvent l'entree quelques metres avant la colline ou l'immeuble. On recule chaque
entree jusqu'au point ou le LiDAR montre que la route est vraiment couverte ; ce qui precede redevient une rue a l'air libre."""
import pickle, collections
from common import *
D=pickle.load(open(f'{RAW}/net.pkl','rb')); ways=D['ways']; P=[tuple(p) for p in D['P']]; z=list(D['z']); ex={k:list(D[k]) for k in('state','portal','mnt','top') if len(D[k])==len(P)}
mnt=np.load(f'{RAW}/g_mnt.npy'); mns=np.load(f'{RAW}/g_mns.npy'); bm=raster([shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]).astype('f4')
def ferme(c,n):       # bouche les trous de moins de n points
    c=c.copy(); i=0
    while i<len(c):
        if c[i]: i+=1; continue
        j=i
        while j<len(c) and not c[j]: j+=1
        if 0<i and j<len(c) and j-i<n: c[i:j]=True
        i=j
    return c
def couvert(w):
    i=w['idx']; p=np.array([P[a] for a in i]); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; s=np.linspace(0,d[-1],max(3,int(d[-1]/.5)+1)); q=np.c_[np.interp(s,d,p[:,0]),np.interp(s,d,p[:,1])]; h=np.interp(s,d,w['hw']); zz=np.interp(s,d,[z[a] for a in i])
    t=np.gradient(q,axis=0); t/=np.maximum(1e-6,np.hypot(*t.T))[:,None]; n=np.c_[-t[:,1],t[:,0]]; f=lambda A:np.stack([sample(A,*(q+n*(u*h)[:,None]).T) for u in(-.8,-.4,0,.4,.8)])
    e,m,b=f(mnt)-zz,f(mns)-zz,f(bm)>.5
    sol=np.median(e,0)>=3.2; bati=(b.mean(0)>=.5)&(np.median(m,0)>=3.3); dal=(np.median(e,0)>-3)&(np.median(m,0)>4.2)&(np.median(m,0)<9)&(np.ptp(np.sort(m,0)[1:4],axis=0)<.35)
    # une dalle est plane et continue sur 6 m au moins (un arbre ne l'est pas)
    k=np.ones(12); dal=(np.convolve(np.convolve(dal,k,'same')>=11,k,'same')>0) if len(dal)>12 else dal
    return d,s,ferme(sol|bati|dal,8)
def premier(c,n=8):   # debut de la premiere zone couverte d'au moins 4 m
    n=min(n,max(2,int(c.sum()*.8)))
    r=0
    for i,v in enumerate(c):
        r=r+1 if v else 0
        if r>=n: return i-n+1
    return None
st=collections.Counter(); fini=set()
while 1:
    ouv={i for w in ways if w['veh'] and not w['tun'] for i in w['idx']}; neuf=[]; ch=0
    for w in ways:
        if not(w['veh'] and w['tun']): neuf.append(w); continue
        a_,b_=w['idx'][0] in ouv,w['idx'][-1] in ouv
        if not(a_ or b_) or id(w) in fini: neuf.append(w); continue
        d,s,c=couvert(w); L=d[-1]; i0=premier(c); i1=premier(c[::-1])
        if i0 is None: w['tun']=False; w['decouvert']=True; st['voies entieres']+=1; st['m']+=int(L); ch=1; neuf.append(w); continue
        s0=s[i0] if a_ else 0.; s1=L-s[i1] if b_ else L; s0=0. if s0<1.2 else s0; s1=L if L-s1<1.2 else s1
        if s1-s0<2: fini.add(id(w)); neuf.append(w); continue
        cuts=[x for x in(s0,s1) if 0<x<L]
        if not cuts: fini.add(id(w)); neuf.append(w); continue
        ch=1; idx=list(w['idx']); hw=list(w['hw']); dd=list(d); new=[]
        for x in cuts:
            j=int(np.argmin(np.abs(np.array(dd)-x)))
            if abs(dd[j]-x)<.6 and 0<j<len(dd)-1: new.append(idx[j]); continue
            j=int(np.searchsorted(dd,x)); u=(x-dd[j-1])/(dd[j]-dd[j-1]); A,B=idx[j-1],idx[j]; k=len(P); P.append(tuple(np.array(P[A])*(1-u)+np.array(P[B])*u)); z.append(z[A]*(1-u)+z[B]*u)
            for q in ex.values(): q.append(q[A])
            idx.insert(j,k); hw.insert(j,hw[j-1]*(1-u)+hw[j]*u); dd.insert(j,x); new.append(k)
        pos=[0]+[idx.index(n) for n in new]+[len(idx)-1]; nd=set(w['nodes'])|set(new)
        for a,b in zip(pos,pos[1:]):
            o=dict(w); o['idx']=type(w['idx'])(idx[a:b+1]) if isinstance(w['idx'],(list,tuple)) else np.array(idx[a:b+1]); o['hw']=np.array(hw[a:b+1]); o['nodes']=[n for n in idx[a:b+1] if n in nd]; o['len']=dd[b]-dd[a]; m=(dd[a]+dd[b])/2
            if not s0<=m<=s1: o['tun']=False; o['decouvert']=True; st['m']+=int(o['len']); st['entrees reculees']+=1
            else: fini.add(id(o))
            neuf.append(o)
    ways=neuf
    if not ch: break
D.update(ways=ways,P=np.array(P),z=np.array(z),**{k:np.array(v) for k,v in ex.items()}); pickle.dump(D,open(f'{RAW}/net.pkl','wb'))
print('tetes de tunnel :',dict(st),'| voies souterraines',sum(w['veh'] and w['tun'] for w in ways))
