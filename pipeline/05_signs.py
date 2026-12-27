"""Marquages au sol (IISR) et signalisation verticale. src='releve' (present dans OSM) ou 'deduit' (de la reglementation relevee)."""
import pickle, collections, json, re
from common import *; from meshio import Meshes
from scipy.spatial import cKDTree
v=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; D=pickle.load(open(f'{RAW}/net.pkl','rb')); P,nid=D['P'],D['nid']
M=pickle.load(open(f'{RAW}/roadmesh.pkl','rb')); isbld=np.load(f'{RAW}/g_mnt.npy')
RANK={c:i for i,c in enumerate(['motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','service','busway'])}
rk=lambda w:RANK[w['hc'].replace('_link','')]
at_node=collections.defaultdict(list)
for w in v:
    a=np.array(w['idx']); d=np.r_[0,np.cumsum(np.hypot(*np.diff(P[a],axis=0).T))]; w['d']=dict(zip(w['idx'],d*w['L']/max(d[-1],1e-6)))
    for n in w['nodes']: at_node[n].append(w)
def pos(w,s,u=0.,dz=0.):
    s=np.clip(np.asarray(s,'f8'),0,w['L']); q=np.column_stack([np.interp(s,w['s'],w['q'][:,j]) for j in range(3)]); t=np.column_stack([np.interp(s,w['s'],w['tg'][:,j]) for j in range(2)]); t/=np.maximum(1e-6,np.hypot(*t.T))[:,None]
    q[:,:2]+=np.column_stack([-t[:,1],t[:,0]])*np.asarray(u).reshape(-1,1); q[:,2]+=dz; return q,t
hwat=lambda w,s:float(np.interp(s,w['s'],w['h']))
def rect(w,s0,s1,u0,u1,mat='mark'):
    s0,s1,u0,u1=[np.atleast_1d(np.asarray(x,'f8')) for x in(s0,s1,u0,u1)]; k=max(map(len,(s0,s1,u0,u1))); s0,s1,u0,u1=[np.broadcast_to(x,(k,)) for x in(s0,s1,u0,u1)]
    f=lambda s,u:pos(w,s,u,.022)[0]; M.quads(mat,f(s0,u1),f(s0,u0),f(s1,u0),f(s1,u1),n=(0,0,1))
def poly(w,s,sgn,u,pts):
    """polygone convexe (le long, travers) oriente selon sgn"""
    pts=np.array(pts,float); q=pos(w,s+sgn*pts[:,0],u+sgn*pts[:,1],.024)[0]; t=np.stack([np.stack([q[0],q[i],q[i+1]]) for i in range(1,len(q)-1)])
    M.tris('mark',t if np.cross(t[0,1]-t[0,0],t[0,2]-t[0,0])[2]>0 else t[:,::-1],n=(0,0,1))
signs=[]; cnt=collections.Counter()
def sign(k,xyz,t,src,text=None,**kw):
    signs.append(dict(k=k,p=[round(float(xyz[0]-OX),2),round(float(xyz[2]),2),round(float(OY-xyz[1]),2)],h=round(float(np.arctan2(t[0],t[1])),3),s=src,**({'t':text} if text else {}),**kw)); cnt[(k,src)]+=1
tunpos={}
def side(w,s,sgn,extra=.45):
    if w['tun']:      # sur le trottoir du tunnel, contre le parement
        e=float(np.interp(s,w['s'],w['he']))-hwat(w,s); q,t=pos(w,[s],[-sgn*(hwat(w,s)+max(.1,e-.42))]); q=q[0]+[0,0,.16]; tunpos[(round(q[0],1),round(q[1],1))]=e>.6; return q,-sgn*t[0]
    return side_(w,s,sgn,extra)
def side_(w,s,sgn,extra=.45):   # accotement droit pour le sens sgn ; panneau face au conducteur
    q,t=pos(w,[s],[-sgn*(hwat(w,s)+extra)]); return q[0]+[0,0,.12],-sgn*t[0]
nodes=osm('nodes'); xy=np.column_stack(ll2xy([e['lon'] for e in nodes],[e['lat'] for e in nodes])); cross=collections.defaultdict(list); hold=[]
cP0=np.concatenate([w['q'][:,:2] for w in v]); cP0z=np.concatenate([w['q'][:,2] for w in v]); cT0=np.concatenate([w['tg'] for w in v])
def dirs(w,e):
    d=e['tags'].get('direction') or e['tags'].get('traffic_signals:direction') or ''; r=w.get('rev')
    if d in('forward','backward'): f=1 if d=='forward' else -1; return [-f if r else f]
    if w['oneway']: return [1]
    s=w['d'][nid[e['id']]]; return [1] if s>w['L']/2 else [-1]
trim=lambda w,n:max([float(np.max(x['h'][[0,-1]])) for x in at_node[n] if x is not w]+[0.])+.6
for e in nodes:
    t=e['tags']; h=t.get('highway'); i=nid.get(e['id'])
    if i is None or i not in at_node: continue
    ws=sorted(at_node[i],key=rk); w=ws[0]; s=w['d'][i]
    if h=='crossing' or t.get('crossing'):
        if t.get('crossing')=='unmarked' or t.get('crossing:markings')=='no': continue
        s=min(max(s,2.2),max(2.2,w['L']-2.2)); hw=hwat(w,s); n=max(2,int(hw*2/1.05)); u=(np.arange(n)-(n-1)/2)*1.05
        if w['L']>3.5 and w['hc']!='service' or t.get('crossing') in('marked','zebra','uncontrolled','traffic_signals'):
            rect(w,s-1.6,s+1.6,u-.25,u+.25); cross[w['k']].append(s); cnt[('passage pieton','releve')]+=1
    if h in('stop','give_way','traffic_signals') or t.get('crossing')=='traffic_signals':
        if h not in('stop','give_way'): h='traffic_signals'
        for w in ([ws[0]] if len(ws)==1 else [x for x in ws if x['hc']!='service'] if h=='traffic_signals' else [ws[-1]]):
            s=w['d'][i]; 
            for g in (dirs(w,e) if len(ws)==1 else [1] if s>w['L']/2 and True else ([-1] if not w['oneway'] else [])):
                hold.append((h,w,s-g*(trim(w,i) if len(ws)>1 else 0),g))
                if h=='traffic_signals' and len(ws)==1 and not w['oneway'] and not t.get('direction') and not t.get('traffic_signals:direction'): hold.append((h,w,s,-g))
seen=set()
for h,w,s,g in hold:
    key=(h,w['k'],round(s/4),g)
    if key in seen: continue
    seen.add(key)
    c=[x for x in cross[w['k']] if abs(x-s)<5]; 
    if c: s=c[0]-g*2.9
    s=min(max(s,.6),max(.6,w['L']-.6)); hw=hwat(w,s); a,b=(-hw+.1,hw-.1) if w['oneway'] else ((-hw+.1,-.1) if g>0 else (.1,hw-.1))
    if h=='stop': rect(w,s-.25,s+.25,a,b)
    elif h=='give_way': n=max(1,int((b-a)/.75)); u=a+.12+np.arange(n)*.75; rect(w,s-.25,s+.25,u,u+.5)
    else: rect(w,s-.07,s+.08,a,b)
    q,t=side(w,s,g); sign({'stop':'AB4','give_way':'AB3a','traffic_signals':'FEU'}[h],q,t,'releve')
# ---------- axe, voies, fleches
AR={'through':[[(0,-.07),(0,.07),(2.4,.07),(2.4,-.07)],[(2.4,-.3),(2.4,.3),(4,0)]],
 'left':[[(0,-.07),(0,.07),(2.3,.07),(2.3,-.07)],[(2.1,.05),(2.35,.5),(2.6,.5),(2.35,-.05)],[(1.9,.45),(2.9,.45),(2.5,1.05)]]}
AR['right']=[[(x,-y) for x,y in p] for p in AR['left']]
_P=np.concatenate([w['q'] for w in v]); _K=np.concatenate([np.full(len(w['q']),w['k']) for w in v]); _H=np.concatenate([w['h'] for w in v]); _D=np.concatenate([w['tg'] for w in v]); _A=cKDTree(_P[:,:2])
def dans(Q,k):
    """points situes dans la chaussee d'une autre voie, au meme niveau"""
    d,j=_A.query(Q[:,:2],k=40,distance_upper_bound=10); ok=np.isfinite(d); j=np.where(ok,j,0); u=Q[:,None,:2]-_P[j,:2]; al=np.abs((u*_D[j]).sum(-1)); la=np.abs(u[...,0]*_D[j][...,1]-u[...,1]*_D[j][...,0]); return (ok&(_K[j]!=k)&(al<1.)&(la<_H[j]-.05)&(np.abs(_P[j,2]-Q[:,None,2])<1.5)).any(1)
for w in v:
    L,k=w['L'],w['k']; i0,i1=w['idx'][0],w['idx'][-1]; n0=[x for x in at_node[i0] if x is not w]; n1=[x for x in at_node[i1] if x is not w]
    if w['hc']=='service' or L<6: continue
    junc=[]
    for n in w['nodes']:
        o=[x for x in at_node[n] if x is not w and x['hc']!='service']; end=n in(i0,i1)
        if o and not(end and len(o)==1 and n in(o[0]['idx'][0],o[0]['idx'][-1])): junc.append((w['d'][n],max(float(x['h'].mean()) for x in o)+1.2))
    junc+=[(s,3.2) for s in cross[k]]
    free=lambda s,m=0.:np.all([np.abs(s-a)>b+m for a,b in junc],axis=0) if junc else np.ones(np.shape(s),bool)
    hm=float(np.median(w['h'])); ln=w['lanes']; rb=w['t'].get('junction')=='roundabout'
    def dashed(u,on,off,lw=.06):
        f=np.arange(.5+off/2,L-on,on+off); f=f[free(f+on/2,on/2)]
        if len(f): rect(w,f,f+on,u-lw,u+lw)
    def solid(u,lw=.06,rng=None):
        f=np.arange(0,L-1.5,1.5); f=f[free(f+.75)]
        if rng is not None: f=f[rng(f)]
        if len(f): rect(w,f,f+1.5,u-lw,u+lw)
    if not w['oneway'] and hm>=2.5:
        nearj=lambda f:np.any([np.abs(f-a)<b+12 for a,b in junc],axis=0) if junc else np.zeros(len(f),bool)
        if ln>=4: solid(.12); solid(-.12)
        else: solid(0,rng=nearj) if ln>=2 and rk(w)<=4 else None; f=np.arange(1,L-3,8. if rk(w)>4 else 6.); f=f[free(f+1.5,1.5)&(~nearj(f) if rk(w)<=4 else True)]; len(f) and rect(w,f,f+3 if rk(w)>4 else f+3,-.06,.06)
        nf=(ln+1)//2; nb=ln-nf
        for j in range(1,nf): dashed(-hm*j/nf,3,6)
        for j in range(1,nb): dashed(hm*j/nb,3,6)
    elif w['oneway'] and ln>1:
        for j in range(1,ln): dashed(-hm+2*hm*j/ln,3,3 if rb else 6)
    f=np.arange(0,L-1.5,1.5); f=f[free(f+.75)]; h_=lambda s:np.interp(s,w['s'],w['h']); ev=lambda s:np.interp(s,w['s'],w['h']-w['h0'])      # lisere : suit le bord, y compris dans les raccords de largeur
    if not rb and hm>1.6:
        if not((w['tun'] or w['bri'] or rk(w)<=2) and hm>2.4): f=f[(ev(f)>.12)|(ev(f+1.5)>.12)|(np.abs(h_(f+1.5)-h_(f))>.045)]
        for sd in(1,-1):
            if not len(f): break
            f_=f[~dans(pos(w,f,sd*(h_(f)-.18))[0],k)&~dans(pos(w,f+1.5,sd*(h_(f+1.5)-.18))[0],k)]
            if not len(f_): continue
            g_=lambda s,e:pos(w,s,sd*(h_(s)-.18+e),.022)[0]; A,B=(.05,-.05) if sd>0 else (-.05,.05); M.quads('mark',g_(f_,A),g_(f_,B),g_(f_+1.5,B),g_(f_+1.5,A),n=(0,0,1))
    # fleches
    tl=(w['t'].get('turn:lanes') or w['t'].get('turn:lanes:forward')) if not w.get('rev') else None
    if tl and L>14:
        T=tl.split('|'); a,b=(-hm,hm) if w['oneway'] else (-hm,0)
        for j,x in enumerate(T):
            u=b-(b-a)*(j+.5)/len(T)
            for y in x.split(';'):
                y=y.replace('slight_','').replace('sharp_','')
                if y in AR: [poly(w,L-11,1,u,p) for p in AR[y]]; cnt[('fleche','releve')]+=1
    elif w['oneway'] and not rb and L>32 and w['hc'] in('primary','secondary','tertiary','residential','unclassified'):
        for j in range(ln):
            u=-hm+2*hm*(j+.5)/ln
            if free(np.array([10.]),3)[0]: [poly(w,8,1,u,p) for p in AR['through']]; cnt[('fleche','deduit')]+=1
    # ---------- sens unique / sens interdit / vitesse / rond-point
    big=lambda o:[x for x in o if x['hc']!='service']
    if w['oneway'] and not rb and not w['tun'] and not w['hc'].endswith('_link') and L>12:
        cont=lambda o,n,e:any(x['oneway'] and x['idx'][e]==n and (x['t'].get('name')==w['t'].get('name')) for x in o)
        if len(big(n0))>=2 and not cont(n0,i0,-1): q,t=side(w,trim(w,i0)+1,1); sign('C12',q,t,'deduit')
        if len(big(n1))>=2 and not cont(n1,i1,0) and not any(x['t'].get('junction')=='roundabout' and False for x in n1):
            s=L-trim(w,i1)-1; q,t=side(w,max(1,s),-1); sign('B1',q,t,'deduit')
    if w['speed']:
        for n,o,g,s in((i0,n0,1,3.),(i1,n1,-1,L-3.)):
            if g<0 and w['oneway']: continue
            sp=[x['speed'] for x in big(o) if x['speed']]
            if sp and all(x!=w['speed'] for x in sp) and L>15: q,t=side(w,s,g); sign('B14',q,t,'deduit',str(int(w['speed'])))
    if any(x['t'].get('junction')=='roundabout' for x in n1) and not rb: 
        q,t=side(w,max(1,L-trim(w,i1)-9),1); sign('AB25',q,t,'deduit')
        if not any(h=='give_way' and x is w for h,x,_,_ in hold):
            s=L-trim(w,i1); n=int(hm*2/.75) if w['oneway'] else int(hm/.75); u=-hm+.1+np.arange(max(1,n))*.75; rect(w,s-.25,s+.25,u,u+.5); q,t=side(w,s,1); sign('AB3a',q,t,'deduit')
    de=w['t'].get('destination')
    if de and not w.get('rev'): q,t=side(w,min(4,L/2),1,.8); sign('D21',q,t,'releve',de.replace(';','\n')[:60],r=(w['t'].get('destination:ref') or w['t'].get('ref') or '')[:12])
    nm=w['t'].get('name') or w['t'].get('tunnel:name')
    if w['tun'] and nm and L>20 and w['deep'].any():
        f=int(np.argmax(w['deep'])); 
        if f<3 and not any(x['tun'] for x in n0): fc=w.get('fac',{}).get(0); q,t=pos(w,[w['s'][0 if fc else f]],[0.],fc[1]-w['q'][0,2] if fc else w['hcl'][f]+.62); sign('TUNNEL',q[0]-np.r_[t[0]*(fc[0] if fc else .12),0],-t[0],'releve',nm)
        f=len(w['deep'])-1-int(np.argmax(w['deep'][::-1]))
        if not w['oneway'] and f>len(w['deep'])-4 and not any(x['tun'] for x in n1): fc=w.get('fac',{}).get(-1); q,t=pos(w,[w['s'][-1 if fc else f]],[0.],fc[1]-w['q'][-1,2] if fc else w['hcl'][f]+.62); sign('TUNNEL',q[0]+np.r_[t[0]*(fc[0] if fc else .12),0],t[0],'releve',nm)
# ---------- noeuds isoles releves
levees=[]
aP=np.concatenate([w['q'] for w in v]); aK=np.concatenate([np.full(len(w['q']),w['k']) for w in v]); aS=np.concatenate([w['s'] for w in v]); surf=np.array([not v[k]['tun'] and v[k]['hc']!='service' for k in aK]); T=cKDTree(aP[surf][:,:2]); sk,ss=aK[surf],aS[surf]
for e,p in zip(nodes,xy):
    if not(X0+5<p[0]<X1-5 and Y0+5<p[1]<Y1-5): continue
    t=e['tags']; ts=t.get('traffic_sign'); h=t.get('highway'); kind=None
    if h=='bus_stop': kind,tx='BUS',t.get('name','Arret')
    elif ts=='city_limit': kind,tx='EB10',t.get('name') or 'Monaco'
    elif ts=='maxspeed' or ts and 'B14' in ts: kind,tx='B14',re.findall(r'\d+',t.get('maxspeed','') or ts.replace('B14',''))[:1]; tx=tx[0] if tx else '50'
    elif h=='speed_camera': kind,tx='RADAR',None
    elif h=='street_lamp': kind,tx='LAMP',None
    elif t.get('barrier') in('bollard','lift_gate'): kind,tx={'bollard':'BORNE','lift_gate':'BARRIERE'}[t['barrier']],None
    if not kind: continue
    d,j=T.query(p); w=v[sk[j]]; s=ss[j]; q,tt=pos(w,[s]); l=(p-q[0,:2])@np.array([-tt[0,1],tt[0,0]]); g=-1 if l>0 and not w['oneway'] else 1
    if d>25 and kind not in('LAMP','BORNE'): continue
    o=np.array([*p,sample(isbld,[p[0]],[p[1]])[0]]) if d>hwat(w,s)+.2 else pos(w,[s],[np.sign(l or -1)*(hwat(w,s)+.5)])[0][0]
    if kind=='BARRIERE': levees.append((e['id'],p)); continue
    if kind=='BORNE': o=np.array([*p,sample(isbld,[p[0]],[p[1]])[0]])
    if abs(o[2]-q[0,2])<3 and d<12: o[2]=q[0,2]+.12
    sign(kind,o,-g*tt[0],'releve',tx)
# interdictions de tourner (relations OSM)
RS={'no_left_turn':'B2a','no_right_turn':'B2b','no_u_turn':'B2c'}
byid=collections.defaultdict(list); [byid[w['id']].append(w) for w in v]
for e in osm('misc'):
    if e['type']!='relation' or e['tags'].get('type')!='restriction': continue
    k=RS.get(e['tags'].get('restriction')); f=[m for m in e['members'] if m['role']=='from' and m['type']=='way']; vv=[m for m in e['members'] if m['role']=='via' and m['type']=='node']
    if not(k and f and vv): continue
    n=nid.get(vv[0]['ref'])
    for w in byid[f[0]['ref']]:
        if n in w['d']: g=1 if w['d'][n]>w['L']/2 else -1; s=w['d'][n]-g*(trim(w,n)+1); q,t=side(w,min(max(s,.5),w['L']-.5),g); sign(k,q,t,'releve')
# ---------- barrieres levantes : relevees dans OSM, et a l'entree de chaque quai. h : direction du bras ; w : sa longueur
G_=[]
def barriere(w,s,src):
    s=float(np.clip(s,min(1.5,w['L']/2),max(w['L']-1.5,w['L']/2))); hw=hwat(w,s); q,tt=pos(w,[s]); 
    if any(np.hypot(*(q[0,:2]-a))<14 for a in G_): return
    G_.append(q[0,:2]); deux=hw>3.1
    for sd in((1,-1) if deux else(-1,)):
        o,_=pos(w,[s],[sd*(hw+.5)],.13); a=np.array([-tt[0,1],tt[0,0]])*-sd; sign('BARRIERE',o[0],a,src,w=round(hw+.35 if deux else 2*hw+.45,2)); 
        for k in(1.5,3.): o,_=pos(w,[s+k],[sd*(hw+.75)],.13); sign('JARDI',o[0],a,'deduit')
for i_,p in levees:
    w=min((x for x in v if not x['tun']),key=lambda x:np.hypot(*(x['q'][:,:2]-p).T).min()); d=np.hypot(*(w['q'][:,:2]-p).T); j=int(d.argmin())
    if d[j]<1.2: barriere(w,w['s'][j],'releve')      # sur une voie du reseau : en travers de cette voie
    elif w['h'][j]+.8<d[j]<30:      # entree privee hors du reseau : en travers de l'acces, qui part de la rue
        r=(p-w['q'][j,:2])/d[j]; a=np.array([-r[1],r[0]]); z0=float(sample(isbld,[p[0]],[p[1]])[0]); z0=w['q'][j,2] if abs(z0-w['q'][j,2])<1.5 else z0; sign('BARRIERE',[*(p-a*1.7),z0+.13],a,'releve',w=3.3)
quai=lambda w:bool(re.match(r"(Quai|Digue|Jet.e|M.le|Port de)",w['t'].get('name') or ''))
for w in v:
    if not quai(w) or w['tun'] or w['L']<14: continue
    for e in(0,-1):
        i=w['idx'][e]; o=[x for x in at_node[i] if x is not w]
        if o and not any(quai(x) and (x['hc']=='service')==(w['hc']=='service') for x in o) and not(w['hc']!='service' and any(quai(x) and x['hc']=='service' for x in o)): d=trim(w,i)+5; barriere(w,d if e==0 else w['L']-d,'deduit')
# ---------- ronds-points et ilots : fleche bleue face a chaque entree, noms de rue aux sorties, bornes
IL=pickle.load(open(f'{RAW}/ilots.pkl','rb')); RP=[d for d in IL if d['rond']]; SI=[d for d in IL if not d['rond'] and not d['plante']]
def pres_rond(p): 
    d=[(np.hypot(p[0]-r['x'],p[1]-r['y'])-r['r'],k) for k,r in enumerate(RP)]; return min(d) if d else (99,0)
vus=set()
for w in v:
    if w['t'].get('junction')=='roundabout' or w['tun']: continue
    for e,g in((0,-1),(-1,1)):
        an=[x for x in at_node[w['idx'][e]] if x['t'].get('junction')=='roundabout']; c=w['q'][e]
        if not an: continue
        d,k=pres_rond(c)
        if d<16 and not(w['oneway'] and g<0):      # entree : fleche sur l'ilot central
            r=RP[k]; u=c[:2]-[r['x'],r['y']]; u/=max(1e-6,np.hypot(*u)); L=np.array(r['p']); b=L[((L-[r['x'],r['y']])@u).argmax()]; m=(b-[r['x'],r['y']])@u; o=np.array([r['x'],r['y']])+u*max(.5,m-.75); cle=(k,round(np.arctan2(u[1],u[0])/.6))
            if cle not in vus: vus.add(cle); sign('B21',[*o,c[2]+.16],u,'deduit')
        nm=w['t'].get('destination' if not w.get('rev') else 'destination:backward') or w['t'].get('name')
        if nm and not(w['oneway'] and g>0) and w['hc']!='service' and (k,nm) not in vus:      # sortie : direction
            vus.add((k,nm)); s=trim(w,w['idx'][e])+1.2; s=min(s,w['L']/2); s=s if e==0 else w['L']-s; q,t=side(w,s,-g,1.3); x=an[0]; ta=x['tg'][int(np.abs(x['s']-x['d'][w['idx'][e]]).argmin())]; sign('D21',q,-ta,'deduit',nm.split(';')[0][:34],r='>')
for d in SI:      # refuges : balise fleche et bornes a bandes rouges
    L=np.array(d['p']); c=np.array([d['x'],d['y']]); p_=shapely.Polygon(L).buffer(-.42); dr,k=pres_rond(c); j=int(np.argmin(np.hypot(*(cP0-c).T))); zc=float(cP0z[j])
    if d['aire']>4: a=(c-[RP[k]['x'],RP[k]['y']]) if RP and dr<30 else -cT0[j]; a=a/max(1e-6,np.hypot(*a)); b=L[((L-c)@a).argmax()]; o=c+(b-c)*max(0,1-.8/max(.8,np.hypot(*(b-c)))); sign('J5',[*o,zc+.16],a,'deduit')
    for g_ in getattr(p_,'geoms',[p_]):
        if g_.is_empty or g_.length<3: continue
        for s in np.arange(0,g_.length-.8,2.2): o=g_.exterior.interpolate(s); sign('BORNE',[o.x,o.y,zc+.16],[0,1],'deduit')
for k,L in cross.items():      # bornes de part et d'autre des passages pietons
    w=v[k]
    if w['tun']: continue
    for s in L:
        for sd in(1,-1):
            if np.interp(s,w['s'],w['larg%d'%sd])<1: continue
            for u in(-4.6,-3.3,-2.,2.,3.3,4.6):
                if 0<s+u<w['L']: q,t=pos(w,[s+u],[sd*(hwat(w,s+u)+.42)],.14); sign('BORNE',q[0],t[0],'deduit')
# ---------- retrecissements : fleches de rabattement, panneau A3, chevrons et barriere le long du biais
import raccords
_N=raccords.noeuds(v); biais=[]; RAB=[[(0,-.55),(0,-.41),(2.2,-.1),(2.2,-.24)],[(2.2,-.24),(2.2,-.1),(3.3,.42),(3.3,.24)],[(3.05,-.12),(3.05,.72),(4.4,.86)]]
voies=lambda w,g:(w['lanes'] if g>0 else 0) if w['oneway'] else ((w['lanes']+1)//2 if g>0 else w['lanes']//2)
for w in v:      # zones elargies ou resserrees en biais
    if w['hc']=='service' or w['t'].get('junction'): continue
    m=(np.abs(w['h']-w['h0'])>.25); l_=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0]))
    for a,b in zip(l_[::2],l_[1::2]):
        if b-a>=5 and np.abs(w['h']-w['h0'])[a:b].max()>1.: c=w['s'][a+int(np.abs(w['h']-w['h0'])[a:b].argmax())]; biais.append((w,max(w['s'][a],c-18),min(w['s'][b-1],c+18)))
def amont(u,e,d):
    """point a d metres avant le bout e de u, en remontant les troncons"""
    for _ in range(6):
        if d<=u['L']-1: return u,(u['L']-d if e==-1 else d),(1 if e==-1 else -1)
        d-=u['L']; f=0 if e==-1 else -1; o=[(x,k) for x,k in _N[u['idx'][f]] if x is not u and float(raccords.sort(u,f)@raccords.sort(x,k))<-.9 and x['t'].get('name')==u['t'].get('name')]
        if len(o)!=1: return None
        u,e=o[0]
vus_=set(); nr_=0
for u,e in {(w['k'],e):(w,e) for w in v for e in(0,-1)}.values():
    if u['hc']=='service' or u['t'].get('junction') or(u['oneway'] and e==0): continue
    g=1 if e==-1 else -1; lu=voies(u,g); t=raccords.sort(u,e); X=[(x,k) for x,k in _N[u['idx'][e]] if x is not u and x['hc']!='service']
    if not X or lu<1 or any(x['t'].get('junction') for x,k in X): continue
    Y=[(x,k,float(t@raccords.sort(x,k))) for x,k in X if voies(x,1 if k==0 else -1)>0]; C=[(x,k) for x,k,c in Y if c<-.8]; ap=[(x,k) for x,k,c in Y if c<-.3]
    if not C or any(n in u['nodes'] and False for n in()): continue
    lo=sum(voies(x,1 if k==0 else -1) for x,k in ap); lg=lambda x,i:float(x['h0'][i])*(2 if x['oneway'] else 1); pe=lg(u,e)-sum(lg(x,k) for x,k in ap); ch=lu>lo
    if not(ch or pe>1.3): continue
    cl_=tuple(np.round(P[u['idx'][e]]/25)); 
    if cl_ in vus_: continue
    vus_.add(cl_); nr_+=1; hw=float(np.median(u['h0']))
    for d in(50.,25.):
        a=amont(u,e,d)
        if a and not(a[0]['tun'] and d>30): q,t_=side(a[0],a[1],a[2],.6); sign('A3a' if ch else 'A3',q,t_,'deduit'); break
    if ch:
        for d in(12.,28.,44.):
            a=amont(u,e,d)
            if not a: break
            x,s,g_=a; ln=max(1,voies(x,g_)); h__=hwat(x,s); la=(2*h__ if x['oneway'] else h__)/ln
            if ln>=2 and all(abs(c-s)>5 for c in cross[x['k']]): [poly(x,s,g_,-g_*(h__-la/2),p) for p in RAB]; cnt[('rabattement','deduit')]+=1
        x,k=max(C,key=lambda c:c[0]['h'][c[1]]); s=min(4.,x['L']/2); s=s if k==0 else x['L']-s; q,t_=side(x,s,1 if k==0 else -1,.75); sign('K8',q,t_,'deduit')
print('retrecissements signales',nr_,'| biais',len(biais))
# ---------- tunnels : fleche d'obligation sur chaque pointe, balises souples entre les deux sens
import tunnels
_p=tunnels.pointes(v); _s=tunnels.separateurs(v)
for m_,t_,g_,d_ in _p: sign('B21e' if g_ and d_ else 'B21g' if g_ else 'B21d',m_+[0,0,.16],-t_,'deduit',tn=1)
for *m_,t_ in _s:      # ligne continue sous les balises
    sign('BALISE',m_,t_,'deduit',tn=1); t_=t_/max(1e-6,np.hypot(*t_)); a_,l_=np.r_[t_*2.02,0],np.r_[-t_[1],t_[0],0]*.06; m_=np.array(m_)+[0,0,.022]; M.quads('mark',[m_-a_+l_],[m_-a_-l_],[m_+a_-l_],[m_+a_+l_],n=(0,0,1))
print('tunnels : pointes signalees',len(_p),'| balises centrales',len(_s))
# eclairage public deduit
for w in v:
    if rk(w)<=6 and not w['tun'] and w['t'].get('lit')!='no' and w['L']>20 and float(np.median(w['h']))>1.8:
        near=lambda s:True
        for j,s in enumerate(np.arange(12,w['L']-6,26.)): q,t=pos(w,[s],[(-1 if j%2 or w['oneway'] else 1)*(hwat(w,s)+.45)]); sg=(-1 if j%2 or w['oneway'] else 1); sign('LAMP',q[0]+[0,0,.1],np.array([t[0,1],-t[0,0]])*sg,'deduit')
# ---------- aucun panneau dans une chaussee : on le decale vers l'accotement le plus proche, sinon on le retire
cP=np.concatenate([w['q'] for w in v]); cH=np.concatenate([w['h'] for w in v]); cT=np.concatenate([w['tg'] for w in v]); cU=np.concatenate([np.full(len(w['q']),w['tun']) for w in v]); CT=cKDTree(cP[:,:2]); from scipy import ndimage as nd
_b=raster([shapely.force_2d(shape(f['geometry'])) for f in bd('batiment')]); bd_=nd.distance_transform_edt(~_b)*R; del _b
FO=np.load(f'{RAW}/g_fond.npy')
def degag(Q,sol=True):
    r_,c_=rc(Q[:,0],Q[:,1]); fo=FO[np.round(r_).astype(int).clip(0,H-1),np.round(c_).astype(int).clip(0,W-1)]; d,j=CT.query(Q[:,:2],k=64,distance_upper_bound=11); ok=np.isfinite(d); j=np.where(ok,j,0); u=Q[:,None,:2]-cP[j,:2]; al=np.abs((u*cT[j]).sum(-1)); la=np.abs(u[...,0]*cT[j][...,1]-u[...,1]*cT[j][...,0]); return np.where(fo&sol,-.2,np.where(ok&(al<1.1)&(np.abs(cP[j,2]-Q[:,None,2])<3),la-cH[j],9.).min(1))
RY=np.arange(0,7.01,.35); AN=np.linspace(0,2*np.pi,24,endpoint=False); OFF=np.array([(0,0)]+[(r*np.cos(a),r*np.sin(a)) for r in RY[1:] for a in AN]); GR=np.load(f'{RAW}/g_flat.npy'); keep=[]; mv=collections.Counter()
_A=np.array([[q['p'][0]+OX,OY-q['p'][2],q['p'][1]] for q in signs]); _C0=degag(_A); _B0=sample(bd_,_A[:,0],_A[:,1],order=0)
for _n,q in enumerate(signs):
    E0,N0,z0=q['p'][0]+OX,OY-q['p'][2],q['p'][1]; k=q['k']
    if k=='TUNNEL' or q.get('tn'): keep.append(q); continue
    if k in('B21','J5'):      # reste sur son ilot, a l'ecart de la bordure
        Q=np.c_[E0+OFF[:,0],N0+OFF[:,1],np.full(len(OFF),z0)]; c=degag(Q,False); i=int(np.argmax(c>=.38)) if (c>=.38).any() else int(np.argmax(c>=.12))
        if c[i]<.12 or np.hypot(*OFF[i])>2.5: mv[(k,'retire')]+=1; continue
        q['p'][0]=round(float(Q[i,0]-OX),2); q['p'][2]=round(float(OY-Q[i,1]),2); keep.append(q); continue
    if k=='BARRIERE' and q['s']=='releve' and _C0[_n]<.1: mv[(k,'retire')]+=1; continue
    tk=(round(E0,1),round(N0,1)); it_=[a for a in tunpos if abs(a[0]-E0)<.11 and abs(a[1]-N0)<.11] if False else None
    intun=tunpos.get(tk)
    if intun is None: intun=next((tunpos[(round(tk[0]+a*.1,1),round(tk[1]+b*.1,1))] for a in(-1,0,1) for b in(-1,0,1) if (round(tk[0]+a*.1,1),round(tk[1]+b*.1,1)) in tunpos),None)
    need={'D21':1.05,'EB10':1.,'LAMP':.3,'BUS':.35,'BORNE':.12,'BARRIERE':.25,'JARDI':.55}.get(k,.4)
    if intun is not None:
        c=_C0[_n]
        if intun and c>.2: q['tn']=1; keep.append(q)
        else: mv[(k,'retire (tunnel)')]+=1
        continue
    if _C0[_n]>=need and _B0[_n]>.05: keep.append(q); continue
    Q=np.c_[E0+OFF[:,0],N0+OFF[:,1],np.full(len(OFF),z0)]; c=degag(Q); ok=(c>=need)&(c<4.5)&(sample(bd_,Q[:,0],Q[:,1],order=0)>.25)
    if k in('LAMP','BORNE','JARDI') and q['s']=='deduit' or not ok.any() and k!='BARRIERE' or k=='BORNE': mv[(k,'retire')]+=1; continue
    if k=='BARRIERE': keep.append(q); continue
    i=int(np.argmax(ok)); q['p'][0]=round(float(Q[i,0]-OX),2); q['p'][2]=round(float(OY-Q[i,1]),2); q['mv']=round(float(np.hypot(*OFF[i])),1); zg=float(sample(GR,[Q[i,0]],[Q[i,1]])[0]); q['p'][1]=round(zg+.05 if abs(zg-z0)<1.2 else z0,2); mv[(k,'decale')]+=1; keep.append(q)
# barrieres rouges et blanches le long des biais, sur la bordure du trottoir
import place
def barriere_biais():
    G=[]
    for w,a,b in biais:
        if w['tun']: continue
        s=np.arange(max(a,.8),min(b,w['L']-.8),1.); 
        if len(s)<5: continue
        for sd in(1,-1):
            q,_=pos(w,s,sd*(np.interp(s,w['s'],w['h'])+.22),.14); q2,_=pos(w,s,sd*(np.interp(s,w['s'],w['h'])+.9),.14)
            m=(np.interp(s,w['s'],w['larg%d'%sd])>=1.)&(degag(q)>.12)&(degag(q2)>.6)&~place.acces(q[:,0]-OX,OY-q[:,1])&(sample(bd_,q[:,0],q[:,1],order=0)>.6)&np.all([np.abs(s-c)>3.2 for c in cross[w['k']]] or [np.ones(len(s),bool)],0); l_=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0]))
            for i,j in zip(l_[::2],l_[1::2]):
                if j-i<5: continue
                p=q[i:j].copy(); p[:,2]=SF_.z(np.c_[p[:,:2],p[:,2]])+.13; d=np.gradient(p[:,:2],axis=0); d/=np.maximum(np.hypot(*d.T),1e-6)[:,None]; n=np.c_[-d[:,1],d[:,0]]*.035; u=np.arange(len(p))/1.
                k=np.unique(np.r_[np.arange(0,len(p),2),len(p)-1]); M.box('poteau',p[k,:2],d[k],None,.035,.035,p[k,2]-.12,p[k,2]+.98)
                for y0,y1 in((.82,.96),(.42,.52)):
                    A=lambda e,y:np.c_[p[:,:2]+n*e,p[:,2]+y]; uv=lambda c:(np.c_[u[:-1],0*u[1:]+c],np.c_[u[1:],0*u[1:]+c])
                    for L_,R_ in((A(-1,y0),A(-1,y1)),(A(1,y1),A(1,y0)),(A(-1,y1),A(1,y1)),(A(1,y0),A(-1,y0))): u0,u1=uv(0); M.quads('vibreur',L_[:-1],L_[1:],R_[1:],R_[:-1],u0,u1,u1,u0)
                G.append([[round(float(x-OX),2),round(float(OY-y),2),round(float(z),2)] for x,y,z in p[k]])
    return G
from surface import Surface as _Su; SF_=_Su(v); BB=barriere_biais(); print('barrieres',len(BB),'| m',round(sum(np.hypot(*np.diff(np.array(l)[:,:2],axis=0).T).sum() for l in BB)))
# terre-pleins entre deux rues : ce qui est sur la terrasse est a sa hauteur ; rien contre le mur, cote bas
_T=json.load(open(f'{OUT}/terrasses.json')); _P=[shapely.Polygon(d['p']).buffer(0) for d in _T['t']]; _S=shapely.STRtree(_P); _T['b']=BB; json.dump(_T,open(f'{OUT}/terrasses.json','w'),separators=(',',':')); _g=shapely.union_all([shapely.LineString([q[:2] for q in l]).buffer(e) for L_,e in((_T['g'],.28),(BB,.2)) for l in L_]); shapely.prepare(_g); garde=[]
for q in keep:
    if q.get('tn') or q['k'] in('TUNNEL','B21','J5','BARRIERE'): garde.append(q); continue
    o=shapely.Point(q['p'][0],q['p'][2]); y=[]
    for i in _S.query(o,predicate='intersects'): r=np.array(_T['t'][i]['q']); y.append((float(r[np.hypot(*(r[:,:2]-[o.x,o.y]).T).argmin(),2]),_T['t'][i]['h']))
    y=[a for a in y if abs(a[0]-q['p'][1])<7]
    if y and not y[0][1] and q['k'] in('BORNE','JARDI') or shapely.intersects(_g,o): mv[(q['k'],'retire (mur)')]+=1; continue
    if y: q['p'][1]=round(y[0][0]+.13,2)
    garde.append(q)
keep=garde; print('signaux',len(signs),'->',len(keep),dict(mv)); signs=keep
# ---------- graphe de circulation
cl=lambda q:[[round(float(a-OX),2),round(float(c),3),round(float(OY-b),2),round(float(h_),2)]+([round(float(t_),2)] if t_>.05 else []) for a,b,c,h_,t_ in q]      # x, y, z, demi-chaussee, trottoir (tunnels)
E=[]; Nn={}
nn=lambda i:Nn.setdefault(i,len(Nn))
for w in v:
    hg=np.minimum(w['h'],w['lim'].min(0)-.2) if w.get('lim') is not None else w['h']      # cloison entre deux galeries
    cut=[i for i in w['idx'] if i in(w['idx'][0],w['idx'][-1]) or (i in w['nodes'] and len(at_node[i])>1)]
    for a,b in zip(cut,cut[1:]):
        s0,s1=w['d'][a],w['d'][b]
        if s1-s0<.3: s1=s0+.3
        s=np.linspace(s0,s1,max(2,int((s1-s0)/3)+1)); q=np.column_stack([pos(w,s)[0],np.interp(s,w['s'],hg),np.interp(s,w['s'],w['he']-w['h'])])
        E.append(dict(w=w['k'],a=nn(a),b=nn(b),o=w['oneway'],h=round(hwat(w,(s0+s1)/2),2),l=w['lanes'],c=rk(w),v=int(w['speed'] or (50 if rk(w)<6 else 30)),t=int(w['tun']),r=int(w['t'].get('junction')=='roundabout'),n=w['t'].get('name') or w['t'].get('tunnel:name') or '',q=cl(q)))
json.dump(E,open(f'{OUT}/graph.json','w'),separators=(',',':'),ensure_ascii=False) if __import__('os').makedirs(OUT,exist_ok=True) is None else 0
from surface import Surface
SF=Surface(v)       # marquages poses exactement sur la surface commune
for P_,*_ in M.d['mark']: P_[:,2]=SF.z(P_)+.028
json.dump([dict(x=round(d['x']-OX,2),y=round(d['z'],2),z=round(OY-d['y'],2),r=round(d['r'],2),rond=int(d['rond']),pl=int(d['plante']),a=d['aire'],p=[[round(a-OX,2),round(OY-b,2)] for a,b in d['p']]) for d in IL],open(f'{OUT}/ilots.json','w'),separators=(',',':'))
import place; signs=[q for q in signs if not(q['k'] in('BORNE','LAMP','JARDI','BARRIERE') and not q.get('tn') and place.dedans(np.array([q['p'][0]+OX]),np.array([OY-q['p'][2]]),4.)[0])]; signs=[q for q in signs if not(q['k'] in('BORNE','JARDI','BARRIERE') and not q.get('tn') and shapely.contains_xy(place.PLUS,q['p'][0]+OX,OY-q['p'][2]))]
json.dump(signs,open(f'{OUT}/signs.json','w'),separators=(',',':'),ensure_ascii=False); __import__('degage').deux(M,('asphalt','mark','enduit','voussoir','caniveau','vibreur','massif','tunnellight','lampeorange','colonne','baie','tunnelcreme','pool','tunnelwall','tunnelceil'),('stone','massif','kerbtop','grillage','poteau','parapet','steps','rail','paving'),-.03,-.05); M.write('roads')
print('aretes',len(E),'signaux',len(signs)); print(dict(cnt))
