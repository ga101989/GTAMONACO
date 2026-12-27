"""Reseau : OSM (geometrie, sens, voies) croise avec BD TOPO (largeurs, altitudes, sens) + LiDAR (altitudes)."""
import pickle, collections, json, re
import scipy.sparse as sp
import place
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from common import *
VEH={'motorway','trunk','primary','secondary','tertiary','unclassified','residential','service','living_street','busway'}
VEH|={c+'_link' for c in list(VEH)}
PED={'pedestrian','steps','footway','path','cycleway'}
mnt=np.load(f'{RAW}/g_mnt.npy'); mns=np.load(f'{RAW}/g_mns.npy'); land=np.load(f'{RAW}/g_land.npy')
inb=lambda p:(p[:,0]>X0+4)&(p[:,0]<X1-4)&(p[:,1]>Y0+4)&(p[:,1]<Y1-4)
ways=[]; pts=[]; nid={}; 
def add_pt(p,n=None):
    if n is not None and n in nid: return nid[n]
    pts.append(p); i=len(pts)-1
    if n is not None: nid[n]=i
    return i
num=lambda s,d=None:(lambda m:float(m[0]) if m else d)(__import__('re').findall(r'\d+\.?\d*',str(s or '')))
for e in osm('roads'):
    t=e['tags']; hc=t['highway']
    if hc not in VEH and hc not in PED: continue
    if t.get('area')=='yes' or t.get('access')=='no' and hc in PED: continue
    if hc in ('footway','path') and (t.get('footway') in('sidewalk','crossing')): continue
    xy=xyg(e['geometry']); ok=inb(xy); ns=e['nodes']
    if place.interdit(t,hc,xy,e['id']): continue
    # troncons continus dans l'emprise
    k=0
    while k<len(xy):
        if not ok[k]: k+=1; continue
        j=k
        while j+1<len(xy) and ok[j+1]: j+=1
        if j>k:
            idx=[add_pt(xy[k],ns[k])]
            for q in range(k,j):
                d=np.hypot(*(xy[q+1]-xy[q])); m=max(1,int(np.ceil(d/4)))
                for s in range(1,m): idx.append(add_pt(xy[q]+(xy[q+1]-xy[q])*s/m))
                idx.append(add_pt(xy[q+1],ns[q+1]))
            idx=[a for i,a in enumerate(idx) if i==0 or a!=idx[i-1]]
            if len(idx)>1: ways.append(dict(id=e['id'],t=t,hc=hc,veh=hc in VEH,idx=idx,nodes=set(nid[n] for n in ns[k:j+1])))
        k=j+1
# ---------- parkings et voies de desserte qui y menent : retires
def garde(w):
    t=w['t']
    if w['hc']!='service': return True
    if t.get('service') in('parking_aisle','driveway','drive-through','emergency_access','slipway') or t.get('tunnel') not in(None,'no') or t.get('covered')=='yes' or t.get('indoor')=='yes' or t.get('access') in('private','no') : return False
    return not re.search('parking|garage',(t.get('name') or '').lower())
nv=sum(w['veh'] for w in ways); ways=[w for w in ways if not w['veh'] or garde(w)]
while True:        # puis, de proche en proche, toute desserte en impasse
    dg=collections.Counter(n for w in ways if w['veh'] for n in w['nodes']); k=[w for w in ways if w['hc']=='service' and min(dg[w['idx'][0]],dg[w['idx'][-1]])<2]
    if not k: break
    k=set(map(id,k)); ways=[w for w in ways if id(w) not in k]
print('voies conservees',sum(w['veh'] for w in ways),'sur',nv,'dont desserte',sum(w['hc']=='service' for w in ways))
P=np.array(pts); N=len(P); print('troncons',len(ways),'points',N)
for w in ways:
    t=w['t']; tu=t.get('tunnel'); br=t.get('bridge')
    w['tun']=bool(tu and tu not in('no','building_passage')) or (tu=='building_passage' and num(t.get('layer'),0)*(-1 if '-' in t.get('layer','') else 1)<0) or t.get('covered')=='yes' and '-' in t.get('layer','')
    w['bri']=bool(br and br!='no'); l=t.get('layer','0')
    try: w['lay']=float(l.split(';')[0])
    except: w['lay']=0
    if w['lay']==0 and w['tun']: w['lay']=-1
    if w['lay']==0 and w['bri']: w['lay']=1
# --- altitude observee
h,wd=mnt.shape
def cross(A,q):
    s=[sample(A,P[:,0]+a,P[:,1]+b) for a,b in((0,0),(1.2,0),(-1.2,0),(0,1.2),(0,-1.2))]; return np.percentile(s,q,axis=0)
zs=cross(mnt,50); zb=cross(mns,30); top=cross(mns,20)
state=np.zeros(N,int)     # 0 surface 1 tunnel 2 pont
cnt_t=np.zeros(N,int); cnt_o=np.zeros(N,int)
for w in ways:
    i=w['idx']
    if w['tun']: cnt_t[i]+=1
    else: cnt_o[i]+=1
state[cnt_t>0]=1
for w in ways:
    if w['bri'] : state[w['idx'][1:-1]]=2
portal=(cnt_t>0)&(cnt_o>0)
obs=np.where(state==2,zb,zs); wt=np.where(state==1,0.,np.where(state==2,.5,1.))
# les ponts sous la mer/sans MNS restent faibles ; abords de portail : observation peu fiable
for w in ways:
    i=np.array(w['idx'])
    if not w['tun']:
        for e in(0,-1):
            if portal[i[e]]:
                wt[i[e]]=.02; k=i[1:3] if e==0 else i[-3:-1]; wt[k]=np.minimum(wt[k],.15)
for w in ways:
    if not w['tun'] and (w['t'].get('tunnel')=='building_passage' or w['t'].get('covered') in('yes','arcade')): wt[w['idx'][1:-1]]=np.minimum(wt[w['idx'][1:-1]],.12)
SM={'primary':.13,'secondary':.13,'tertiary':.15,'motorway':.09,'trunk':.1,'primary_link':.14,'secondary_link':.14,'residential':.2,'unclassified':.2}
seg=[(a,b,float(np.hypot(*(P[b]-P[a]))),SM.get(w['hc'],.24)) for w in ways if w['veh'] for a,b in zip(w['idx'],w['idx'][1:])]
sa=np.array([s[0] for s in seg]); sb=np.array([s[1] for s in seg]); sl=np.maximum(.4,[s[2] for s in seg]); sm=np.array([s[3] for s in seg]); steep={}
# altitude BD TOPO dans les tunnels
bt=[]
for f in bd('troncon_de_route'):
    c=np.array(f['geometry']['coordinates'] if f['geometry']['type']=='LineString' else f['geometry']['coordinates'][0]); pr=f['properties']
    if len(c)<2: continue
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(c[:,:2],axis=0).T))]; q=np.arange(0,d[-1],3.); 
    x,y,z=[np.interp(q,d,c[:,k]) for k in range(3)]; a=np.arctan2(np.gradient(y) if len(y)>1 else c[-1,1]-c[0,1],np.gradient(x) if len(x)>1 else c[-1,0]-c[0,0])
    s={'Double sens':0,'Sens direct':1,'Sens inverse':-1}.get(pr['sens_de_circulation'],9)
    for k in range(len(q)): bt.append((x[k],y[k],z[k],a[k] if np.ndim(a) else a,s,pr['largeur_de_chaussee'] or 0,int(pr['position_par_rapport_au_sol'] or 0)))
bt=np.array(bt,dtype=float); kt=cKDTree(bt[:,:2])
# --- largeur, sens, validation
bpoly=[shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]; bt_tree=shapely.STRtree(bpoly)
agree=collections.Counter()
def harmo():
    """une rue garde la meme largeur d'un troncon a l'autre (memes nom, voies et sens)"""
    g=collections.defaultdict(list)
    for w in ways:
        if w['veh'] and w['t'].get('junction')!='roundabout' and w['t'].get('name'): g[(w['t']['name'],w['lanes'],w['oneway'],w['tun'])].append(w)
    for L in g.values():
        o=np.argsort([w['W'] for w in L]); c=np.cumsum(np.array([w['len'] for w in L])[o]); m=L[o[np.searchsorted(c,c[-1]/2)]]['W']
        for w in L: w['W']=m
def raccords():
    """transition progressive (12 m) la ou deux troncons bout a bout n'ont pas la meme largeur"""
    e=collections.defaultdict(list); n=collections.Counter(a for w in ways if w['veh'] for a in w['nodes'])
    for w in ways:
        if w['veh']: e[w['idx'][0]].append((w,0)); e[w['idx'][-1]].append((w,-1))
    for a,L in e.items():
        if len(L)!=2 or n[a]!=2 or L[0][0] is L[1][0]: continue
        m=(L[0][0]['hw'][L[0][1]]+L[1][0]['hw'][L[1][1]])/2
        for w,k in L:
            p=P[w['idx']]; d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; d=d if k==0 else d[-1]-d; u=np.clip(1-d/12,0,1); w['hw']=w['hw']+(m-w['hw'][k])*u*u*(3-2*u)
for w in ways:
    t=w['t']; i=np.array(w['idx']); p=P[i]; hc=w['hc']; w['oneway']=1 if t.get('oneway')in('yes','1','true') or t.get('junction')in('roundabout','circular') or hc.startswith('motorway') and t.get('oneway')!='no' else -1 if t.get('oneway')=='-1' else 0
    if w['oneway']==-1: w['idx']=w['idx'][::-1]; i=i[::-1]; p=p[::-1]; w['oneway']=1; w['rev']=True
    d=np.hypot(*np.diff(p,axis=0).T); w['len']=float(d.sum())
    lanes=num(t.get('lanes'))
    if w['veh']:
        a=np.arctan2(*np.gradient(p,axis=0).T[::-1]); dd,k=kt.query(p,distance_upper_bound=6); good=np.isfinite(dd); k=np.where(good,k,0)
        ca=np.cos(a-bt[k,3]); good&=np.abs(ca)>.85
        bw=np.median(bt[k[good],5]) if good.sum()>=2 else 0
        if good.mean()>.6 and hc!='service' and good.sum()>3:
            s=bt[k[good],4]*np.sign(ca[good]); s=s[np.abs(s)<2]
            if len(s): agree[(w['oneway'],int(np.sign(np.round(s.mean()))))]+=w['len']
        w['bdw']=float(bw)
        if not lanes: lanes=(1 if w['oneway'] or hc=='service' else 2)
        c0=hc.replace('_link',''); vo={'motorway':3.5,'trunk':3.3,'primary':3.1,'secondary':3.05,'tertiary':2.9}.get(c0,2.65); mod=lanes*vo+(.5 if lanes>1 else .7); W=num(t.get('width'))
        if not W or not 2.4<W<20:
            W=.5*mod+.5*min(max(bw,lanes*2.4),lanes*3.7) if bw else mod        # moyenne modele par classe / largeur IGN
            W=float(np.clip(W,lanes*2.45+(.5 if lanes==1 else 0),lanes*vo+.8))
        if w['tun']: W=max(W,lanes*3.+.9)
        if t.get('junction')=='roundabout': W=max(W,4.8)
        w['W']=W
    else:
        lanes=0; W=num(t.get('width')) or {'pedestrian':4.,'steps':2.,'footway':1.6,'path':1.1,'cycleway':1.8}[hc]
    w['lanes']=int(lanes); w['W']=W
harmo()
for w in ways:
    hc=w['hc']; i=np.array(w['idx']); p=P[i]; W=w['W']; hw=np.full(len(i),W/2)
    if not w['tun']:
        g=shapely.points(p); ix=bt_tree.query(g,predicate='dwithin',distance=W/2+.4)
        if ix.size:
            dd=shapely.distance(g[ix[0]],np.array(bpoly,dtype=object)[ix[1]]); lim=np.full(len(i),99.); np.minimum.at(lim,ix[0],dd)
            lim=np.where(lim<.6,99,lim)-.25
            hw=np.maximum(np.minimum(hw,lim),min(W/2,1.45 if w['veh'] else .5))
            from scipy.ndimage import minimum_filter1d,uniform_filter1d
            hw=uniform_filter1d(minimum_filter1d(hw,5,mode='nearest'),5,mode='nearest')
    w['hw']=hw
    w['speed']=num(w['t'].get('maxspeed'))
def elargir(F):
    """chaussees elargies F fois, sauf la ou une facade, une chaussee voisine ou un virage serre l'empeche"""
    from scipy.ndimage import minimum_filter1d,uniform_filter1d
    L=[w for w in ways if w['veh']]; bp_=np.array(bpoly,dtype=object); A=[];B=[];O=[];HB=[]
    for k,w in enumerate(L):
        i=w['idx']; A+=list(i[:-1]); B+=list(i[1:]); O+=[k]*(len(i)-1); HB+=list((w['hw'][:-1]+w['hw'][1:])/2)
    A,B,O,HB=map(np.array,(A,B,O,HB)); K=cKDTree((P[A]+P[B])/2); D_=P[B]-P[A]; l2=np.maximum((D_**2).sum(1),1e-6); n0=n1=0.
    for k,w in enumerate(L):
        p=P[w['idx']]; b=w['hw'].copy(); h=np.minimum(b*(min(F,1.35) if w['t'].get('junction')=='roundabout' else F),8.5); t=np.gradient(p,axis=0); t/=np.maximum(np.hypot(*t.T),1e-6)[:,None]
        if not w['tun']:
            g=shapely.points(p); ix=bt_tree.query(g,predicate='dwithin',distance=10.)
            if ix.size: d=np.full(len(p),99.); np.minimum.at(d,ix[0],shapely.distance(g[ix[0]],bp_[ix[1]])); h=np.minimum(h,d-1.2)
        if len(p)>4:          # rayon de courbure sur environ 6 m
            s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; an=np.unwrap(np.arctan2(t[:,1],t[:,0])); a0=np.interp(s-3,s,an); a1=np.interp(s+3,s,an); h=np.minimum(h,.85*6/np.maximum(np.abs(a1-a0),1e-3))
        for n,q in enumerate(K.query_ball_point(p,22.)):
            q=np.array(q); q=q[O[q]!=k]
            if not len(q): continue
            q=q[[L[o]['tun']==w['tun'] and L[o]['lay']==w['lay'] for o in O[q]]]
            if not len(q): continue
            v=p[n]-P[A[q]]; u=(v*D_[q]).sum(1)/l2[q]; e=np.hypot(*(v-D_[q]*u[:,None]).T); c=np.abs(D_[q]@t[n])/np.sqrt(l2[q]); m=(u>=-.02)&(u<=1.02)&(c>.6)&(e>.3)
            if m.any(): h[n]=min(h[n],float((e[m]*b[n]/(b[n]+HB[q[m]])-.2).min()))
        h=np.maximum(h,b); h=np.maximum(b,uniform_filter1d(minimum_filter1d(h,5,mode='nearest'),5,mode='nearest')) if len(h)>2 else h; w['hn']=h; n0+=b.mean()*w['len']; n1+=h.mean()*w['len']
    r=np.concatenate([w['hn']/w['hw'] for w in L])
    for w in L: w['hw']=w.pop('hn')
    print('largeur moyenne des chaussees %.1f -> %.1f m ; points doubles (>1,8) %.0f %%, limites %.0f %%'%(2*n0/sum(w['len'] for w in L),2*n1/sum(w['len'] for w in L),100*(r>1.8).mean(),100*(r<=1.8).mean()))
raccords()
if ELARGIR>1: elargir(ELARGIR); raccords()
rows=[];cols=[];vals=[];rhs=[];r=0
def eq(ix,co,b,w):
    global r
    for a,c in zip(ix,co): rows.append(r); cols.append(a); vals.append(c*w)
    rhs.append(b*w); r+=1
adj=collections.defaultdict(list)
for w in ways:
    i=w['idx']; k=1. if w['veh'] else .3
    for a,b in zip(i,i[1:]): adj[a].append(b); adj[b].append(a)
    for a,b,c in zip(i,i[1:],i[2:]):
        l1=max(.5,np.hypot(*(P[b]-P[a]))); l2=max(.5,np.hypot(*(P[c]-P[b])))
        # courbure de profil en long
        eq((a,b,c),(1/l1,-1/l1-1/l2,1/l2),0,k*(40 if w['veh'] else 8 if w['tun'] else 1.5))
    for a,b in zip(i,i[1:]):
        if w['tun']: l=max(.5,np.hypot(*(P[b]-P[a]))); eq((a,b),(1/l**.5,-1/l**.5),0,1.6)
isn=np.zeros(N,bool); isn[list(nid.values())]=True
for a in np.where(isn)[0]:
    v=list(dict.fromkeys(adj.get(a,[])))
    for x in range(len(v)):
        for y in range(x):
            u1=P[a]-P[v[x]]; u2=P[v[y]]-P[a]; l1=np.hypot(*u1); l2=np.hypot(*u2)
            if min(l1,l2)>.2 and u1@u2/(l1*l2)>.85: eq((v[x],a,v[y]),(1/l1,-1/l1-1/l2,1/l2),0,30)
base=(list(rows),list(cols),list(vals),list(rhs),r)
# --- croisements superposes
vw=[w for w in ways if w['veh'] or w['tun'] or w['bri']]
own=[(w,i) for w in vw for i in w['idx']]; ownP=np.array([P[i] for _,i in own]); K=cKDTree(ownP)
con=set()
tb=collections.defaultdict(set)
for k,w in enumerate(vw):
    for n in w['nodes']: tb[n].add(k)
widx={id(w):k for k,w in enumerate(vw)}
near=[set() for _ in vw]
for k,w in enumerate(vw):
    for n in w['nodes']: near[k]|=tb[n]
near2=[set().union(*[near[j] for j in s]) if s else set() for s in near]
for a,b in K.query_pairs(4.5):
    wa,ia=own[a]; wb,ib=own[b]
    if wa is wb or wa['lay']==wb['lay']: continue
    ka,kb=widx[id(wa)],widx[id(wb)]
    if kb in near[ka]: continue
    if wa['lay']<wb['lay']: ia,ib=ib,ia; wa,wb=wb,wa
    con.add((ia,ib,4.2 if not(wa['veh'] and wb['veh']) else 6.0))
import heapq
def reach(a,lim=60):
    D={a:0.}; Q=[(0.,a)]
    while Q:
        d,u=heapq.heappop(Q)
        if d>D[u]: continue
        for v in adj[u]:
            n=d+np.hypot(*(P[v]-P[u]))
            if n<lim and n<D.get(v,1e9): D[v]=n; heapq.heappush(Q,(n,v))
    return D
rc_={}
def linked(a,b):
    if a not in rc_: rc_[a]=reach(a)
    return b in rc_[a]
con=[c for c in con if not linked(c[0],c[1])]; print('contraintes de gabarit',len(con))
# --- chaussees qui se chevauchent au meme niveau (bretelles, convergences) : une seule surface
SA,SB,SW=[],[],[]; HWp=np.zeros(N)
for k,w in enumerate(vw):
    if not w['veh']: continue
    HWp[w['idx']]=np.maximum(HWp[w['idx']],w['hw'])
    for a,b in zip(w['idx'],w['idx'][1:]): SA.append(a);SB.append(b);SW.append(k)
SA,SB,SW=map(np.array,(SA,SB,SW)); KS=cKDTree((P[SA]+P[SB])/2); chev=[]
for k,w in enumerate(vw):
    if not w['veh']: continue
    for a,ha in zip(w['idx'],w['hw']):
        best={}
        for j in KS.query_ball_point(P[a],19):
            o=SW[j]; p_,q_=SA[j],SB[j]
            if o==k or a in(p_,q_) or (vw[o]['lay']!=w['lay'] and o not in near[k]): continue
            d=P[q_]-P[p_]; L2=d@d; 
            if L2<.01: continue
            t=float((P[a]-P[p_])@d/L2)
            if not -.02<=t<=1.02: continue
            e=float(np.hypot(*(P[a]-P[p_]-d*t)))
            if e<ha+min(HWp[p_],HWp[q_])+.1 and e<best.get(o,(9e9,))[0]: best[o]=(e,p_,q_,t)
        chev+=[(a,p_,q_,t) for e,p_,q_,t in best.values()]
_cp={x for c in con for x in c[:2]}; sol=lambda q:wt[q]>0
chev=[c for c in chev if not(c[0] in _cp and (c[1] in _cp or c[2] in _cp)) and not(sol(c[0]) and (sol(c[1]) or sol(c[2])) and min(abs(zs[c[0]]-zs[c[1]]),abs(zs[c[0]]-zs[c[2]]))>1.6)]
print('chevauchements de chaussees',len(chev))
tp=np.where(state==1)[0]
dp=cKDTree(P[portal]).query(P)[0]
z=obs.copy(); hub=np.ones(N); act=set(); cov=set()
for it in range(14):
    rows,cols,vals,rhs,r=[list(a) if isinstance(a,list) else a for a in base]
    for i in np.where(wt>0)[0]: eq((i,),(1,),obs[i],wt[i]*hub[i])
    if it<14:
        d,k=kt.query(P[tp],distance_upper_bound=4)
        for q,(dd,kk) in enumerate(zip(d,k)):
            if np.isfinite(dd) and bt[kk,6]<0 and bt[kk,2]>-10: eq((tp[q],),(1,),bt[kk,2],.05)
    for (u,l,g) in act: eq((u,l),(1,-1),g,1.2)
    if it>0:
        for a,p_,q_,t in chev:
            if abs(z[a]-(1-t)*z[p_]-t*z[q_])<2.8: eq((a,p_,q_),(1,t-1,-t),0,9)
    for i in cov: eq((i,),(1,),top[i]-5.2,.35)
    for q,g in steep.items(): eq((sb[q],sa[q]),(1/sl[q]**.5,-1/sl[q]**.5),g*sl[q]**.5,2.5)
    A=sp.csr_matrix((vals,(rows,cols)),(r,N)); z=spsolve((A.T@A+1e-9*sp.eye(N)).tocsc(),A.T@np.array(rhs))
    e=np.abs(z-obs); hub=np.where(state==1,1,1/np.maximum(1,(e/.5)**1.6))
    gr=(z[sb]-z[sa])/sl; steep={q:np.sign(gr[q])*sm[q] for q in np.where(np.abs(gr)>sm*1.02)[0]}|{q:v for q,v in steep.items() if abs(gr[q])>sm[q]*.93}
    na={c for c in con if z[c[0]]-z[c[1]]<c[2]-.05}|{c for c in act if z[c[0]]-z[c[1]]<c[2]+.3}
    nc={i for i in tp if dp[i]>14 and z[i]>top[i]-5.1}
    if na==act and nc==cov: break
    act=na; cov=nc
v=[z[a]-z[b]-g for a,b,g in con]; dz_=np.array([abs(z[a]-(1-t)*z[p_]-t*z[q_]) for a,p_,q_,t in chev]); dz_=dz_[dz_<2.8]; print('marches entre chaussees chevauchantes : p95 %.2f max %.2f, >0,3 m : %d'%(np.percentile(dz_,95),dz_.max(),(dz_>.3).sum())); print('it',it,'gabarit min manquant',min(v),'viol>0.5m',sum(x<-.5 for x in v))
s0=(state==0)&(wt==1); print('ecart surface/LiDAR: median %.3f p95 %.3f p99 %.3f'%tuple(np.percentile(np.abs(z-obs)[s0],[50,95,99])))
# chaussees paralleles etagees (corniche au-dessus d'une autre) : largeurs ramenees a l'espace reel entre les axes
nr_=0
for k,w in enumerate(vw):
    if not w['veh']: continue
    I_=w['idx']; tg_=np.gradient(P[I_],axis=0); tg_/=np.maximum(np.hypot(*tg_.T),1e-6)[:,None]; hw=w['hw'].copy(); pos_={a:n for n,a in enumerate(I_)}
    for n_,a in enumerate(I_):
        for j in KS.query_ball_point(P[a],19):
            o=SW[j]; p_,q_=SA[j],SB[j]
            if o==k and abs(n_-pos_[p_])<5: continue
            d=P[q_]-P[p_]; L2=d@d
            if L2<.01: continue
            t=float((P[a]-P[p_])@d/L2)
            if not -.05<=t<=1.05 or abs(d@tg_[n_])/L2**.5<.8: continue
            dz=abs(z[a]-(1-t)*z[p_]-t*z[q_])
            if not .35<dz<6.5: continue
            e=float(np.hypot(*(P[a]-P[p_]-d*t))); hb=max(HWp[p_],HWp[q_])
            if e<hw[n_]+hb+.2 and e>1.5: hw[n_]=min(hw[n_],max(1.3,e*w['hw'][n_]/(w['hw'][n_]+hb)-.15)); nr_+=1
    if (hw<w['hw']).any():
        from scipy.ndimage import minimum_filter1d,uniform_filter1d
        w['hw_']=uniform_filter1d(minimum_filter1d(hw,3,mode='nearest'),3,mode='nearest')
for w in vw:
    if 'hw_' in w: w['hw']=w.pop('hw_')
print('largeurs ajustees (points)',nr_)
tot=sum(agree.values()); same=sum(v for (a,b),v in agree.items() if a==b); opp=agree[(1,-1)]
print('sens OSM vs BD TOPO: concordance %.1f%% de %.1f km ; opposes %.2f km'%(100*same/tot,tot/1000,opp/1000),dict((k,round(v)) for k,v in agree.items()))
print('km routes',sum(w['len'] for w in ways if w['veh'])/1000,'tunnels',sum(w['len'] for w in ways if w['veh'] and w['tun'])/1000,'ponts',sum(w['len'] for w in ways if w['veh'] and w['bri'])/1000)
pickle.dump(dict(ways=ways,P=P,z=z,state=state,portal=portal,nid=nid,mnt=zs,top=top),open(f'{RAW}/net.pkl','wb'))
for n in ('Tunnel Rocher Palais','Tunnel Rainier III','Tunnel Dorsale','Tunnel Rocher Nice','Boulevard Louis II','Tunnel Serravalle'):
    for w in ways:
        if w['t'].get('name')==n and w['tun']: i=w['idx']; 0 and print(n,round(w['len']),'z',np.round(z[i][::max(1,len(i)//6)],1),'sol',np.round(zs[i][::max(1,len(i)//6)],1))

bad=collections.Counter()
for (a,b,g) in con:
    if z[a]-z[b]-g<-.8:
        n=lambda i:[(w['id'],w['hc'],w['t'].get('name'),w['lay']) for w in vw if i in w['idx']][0]; bad[(n(a),n(b))]=max(bad[(n(a),n(b))],round(-(z[a]-z[b]-g),1))
for k,v in bad.most_common(25): print(v,k)
g=[]
for w in ways:
    if w['veh']:
        i=w['idx']; dz=np.abs(np.diff(z[i])); d=np.hypot(*np.diff(P[i],axis=0).T); q=(d>1)&(dz/np.maximum(d,1)>.22)
        if q.any(): g.append((round(float((dz[q]/d[q]).max()),2),w['id'],w['hc'],w['t'].get('name'),w['lay'],w['tun'],round(w['len'])))
g.sort(key=lambda x:-x[0]); print('pentes>22%',len(g)); [print(x) for x in g[:22]]
