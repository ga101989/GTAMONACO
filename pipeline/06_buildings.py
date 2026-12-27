"""Batiments LoD2 : emprise BD TOPO (+OSM), toits segmentes en plans sur le MNS LiDAR HD, facades metriques."""
import pickle, json, sys, collections, numpy as np, numba as nb, colorsys, re
from multiprocessing import Pool
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import mapbox_earcut as ec
from common import *
TILE=200; np.seterr(all="ignore")
G={}
def load():
    for k in('g_mnt','g_mns','g_flat','ortho04'): G[k]=np.load(f'{RAW}/{k}.npy',mmap_mode='r')
    C=pickle.load(open(f'{RAW}/lean.pkl','rb')); G['lean']=C; G['lt']=cKDTree(C[:,:2])
    V=pickle.load(open(f'{RAW}/veh.pkl','rb'))['V']; G['road']=[]
    for w in V:
        i=np.arange(len(w['q']))
        for run in np.split(i,np.where(np.diff(i)>1)[0]+1):
            if len(run)>1: G['road'].append((LineString(w['q'][run][:,:2]),w['q'][run],w['h'][run],w['hc'],bool(w['tun'])))
    G['rt']=shapely.STRtree([r[0] for r in G['road']])
@nb.njit(cache=True)
def grow(z,mask,tol,sl):
    H,W=z.shape; lab=np.zeros((H,W),np.int32); pa=np.full((H,W),np.nan); pb=pa.copy(); pr=np.full((H,W),1e9)
    for r in range(H):
        for c in range(W):
            if not mask[r,c]: continue
            n=0;sx=sy=sz=sxx=syy=sxy=sxz=syz=0.
            for i in range(-2,3):
                for j in range(-2,3):
                    a,b=r+i,c+j
                    if 0<=a<H and 0<=b<W and mask[a,b] and abs(z[a,b]-z[r,c])<2.2:
                        n+=1;sx+=j;sy+=i;sz+=z[a,b];sxx+=j*j;syy+=i*i;sxy+=i*j;sxz+=j*z[a,b];syz+=i*z[a,b]
            if n<8: continue
            cxx=sxx-sx*sx/n;cyy=syy-sy*sy/n;cxy=sxy-sx*sy/n;cxz=sxz-sx*sz/n;cyz=syz-sy*sz/n;dt=cxx*cyy-cxy*cxy
            if dt<1e-6: continue
            A=(cxz*cyy-cyz*cxy)/dt;B=(cyz*cxx-cxz*cxy)/dt;C=(sz-A*sx-B*sy)/n;e=0.
            for i in range(-2,3):
                for j in range(-2,3):
                    a,b=r+i,c+j
                    if 0<=a<H and 0<=b<W and mask[a,b] and abs(z[a,b]-z[r,c])<2.2: e+=(z[a,b]-A*j-B*i-C)**2
            pa[r,c]=A;pb[r,c]=B;pr[r,c]=e/n
    od=np.argsort(pr.ravel()); k=0; st=np.empty(H*W,np.int64)
    for q in od:
        r,c=q//W,q%W
        if pr[r,c]>1e8: break
        if lab[r,c]!=0: continue
        k+=1; lab[r,c]=k; st[0]=q; top=1; n=1.;A=pa[r,c];B=pb[r,c];C=z[r,c]-A*c-B*r
        sx=c*1.;sy=r*1.;sz=z[r,c];sxx=c*c*1.;syy=r*r*1.;sxy=r*c*1.;sxz=c*z[r,c];syz=r*z[r,c]; nxt=24
        while top>0:
            top-=1; p=st[top]; a,b=p//W,p%W
            for i,j in((0,1),(0,-1),(1,0),(-1,0)):
                u,v=a+i,b+j
                if 0<=u<H and 0<=v<W and mask[u,v] and lab[u,v]==0 and abs(z[u,v]-(A*v+B*u+C))<tol and (np.isnan(pa[u,v]) or abs(pa[u,v]-A)+abs(pb[u,v]-B)<sl or pr[u,v]>.05):
                    lab[u,v]=k; st[top]=u*W+v; top+=1; n+=1;Z=z[u,v];sx+=v;sy+=u;sz+=Z;sxx+=v*v;syy+=u*u;sxy+=u*v;sxz+=v*Z;syz+=u*Z
                    if n>=nxt:
                        nxt=nxt*1.5;cxx=sxx-sx*sx/n;cyy=syy-sy*sy/n;cxy=sxy-sx*sy/n;cxz=sxz-sx*sz/n;cyz=syz-sy*sz/n;dt=cxx*cyy-cxy*cxy
                        if dt>1e-3*n: A=(cxz*cyy-cyz*cxy)/dt;B=(cyz*cxx-cxz*cxy)/dt;C=(sz-A*sx-B*sy)/n
    return lab,k
@nb.njit(cache=True)
def modef(lab,mask):
    H,W=lab.shape; o=lab.copy()
    for r in range(H):
        for c in range(W):
            if not mask[r,c]: continue
            best=0;bl=lab[r,c]
            for i in range(-1,2):
                for j in range(-1,2):
                    a,b=r+i,c+j
                    if 0<=a<H and 0<=b<W and lab[a,b]>0:
                        n=0
                        for x in range(-1,2):
                            for y in range(-1,2):
                                u,v=r+x,c+y
                                if 0<=u<H and 0<=v<W and lab[u,v]==lab[a,b]: n+=1
                        if n>best or (n==best and lab[a,b]==lab[r,c]): best=n;bl=lab[a,b]
            o[r,c]=bl
    return o
def segment(z,m,minpx):
    lab,k=grow(z,m,.32,.38)
    if k==0: return np.where(m,1,0).astype('i4')
    n=np.bincount(lab.ravel(),minlength=k+1); n[0]=0; keep=n>=minpx
    if not keep.any(): keep[np.argmax(n)]=True
    lab[~keep[lab]]=0
    # rattachement par altitude : dilatation iterative vers la region la plus proche en z
    i=nd.distance_transform_edt(lab==0,return_distances=False,return_indices=True); lab=np.where(m,lab[tuple(i)],0).astype('i4')
    for _ in range(3): lab=modef(lab,m)
    return lab
def arcs(lab,m,x0,y1):
    """frontieres interieures entre etiquettes, en aretes de pixels"""
    L=[]
    a,b=lab[:,:-1],lab[:,1:]; r,c=np.where((a!=b)&(a>0)&(b>0))
    L+=[((x0+(j+1)*R,y1-i*R),(x0+(j+1)*R,y1-(i+1)*R)) for i,j in zip(r,c)]
    a,b=lab[:-1],lab[1:]; r,c=np.where((a!=b)&(a>0)&(b>0))
    L+=[((x0+j*R,y1-(i+1)*R),(x0+(j+1)*R,y1-(i+1)*R)) for i,j in zip(r,c)]
    if not L: return []
    from shapely.ops import linemerge
    g=linemerge([LineString(l) for l in L]); return list(getattr(g,'geoms',[g]))
def colinear(ring):
    c=np.array(ring.simplify(.12).coords)[:-1]; return c
def solve(job):
    bi,poly,attr=job
    try: return build(bi,poly,attr)
    except Exception as e: return ('ERR',bi,repr(e)[:120])
PAL={0:['#f0e6d2','#e9dcc4','#f3ecdd','#dfd3bd','#ecdcc2','#e0cdb0','#f2e3cb','#e8d2b8'],1:['#f0dfbf','#ecd3a8','#f3e3c9','#e9c9a4','#f2d8b8','#efe2cb','#e6c6a8','#f4e8d2','#e8bfa0','#f1d9a8'],2:['#f0dcc0','#e8c8a4','#ebd0b0','#f3e6d0','#e2b998','#efd3a4','#f4ede0'],3:['#e8b48a','#eec48f','#e3a37c','#f0d29c','#dfa184','#f1c9a2','#e9bb74','#eed8b0','#dc9a7a'],4:['#cfd4d6','#d8d8d4','#c2cacd','#e2e0da'],5:['#cfc9bd','#d8d2c6','#c4bfb4','#ded5c5'],6:['#ece2cc','#e6dac2','#efe8d8']}
hexc=lambda h:tuple(int(h[i:i+2],16) for i in(1,3,5))
def lean_of(c,h,p):
    d,i=G['lt'].query(c,k=25); w=G['lean'][i]; kx,ky=np.median(w[:,3]),np.median(w[:,4]); return kx*h,ky*h
def oc(x,y):
    O=G['ortho04']; return O[np.clip(((Y1-y)/.4).astype(int),0,O.shape[0]-1),np.clip(((x-X0)/.4).astype(int),0,O.shape[1]-1)].astype('f4')
def plane_z(p,x,y): return p[0]*x+p[1]*y+p[2]
def build(bi,poly,A):
    poly=poly.simplify(.15)
    if poly.area<4: return None
    a,b,c,d=poly.bounds; pad=2; x0=np.floor((a-X0)/R)*R+X0-pad*R; y1=np.ceil((d-Y0)/R)*R+Y0+pad*R
    r0=int(round((Y1-y1)/R)); c0=int(round((x0-X0)/R)); h=int((y1-b)/R)+pad+1; w=int((c-x0)/R)+pad+1
    if r0<0 or c0<0 or r0+h>H or c0+w>W: return None
    Z=np.array(G['g_mns'][r0:r0+h,c0:c0+w],'f8'); D=np.array(G['g_flat'][r0:r0+h,c0:c0+w],'f8'); M0=np.array(G['g_mnt'][r0:r0+h,c0:c0+w],'f8')
    yy,xx=np.mgrid[0:h,0:w]; X=x0+(xx+.5)*R; Y=y1-(yy+.5)*R; m=shapely.contains_xy(poly,X,Y)
    if m.sum()<8: return None
    ring=np.array(poly.exterior.coords)[:,:2]; ex=shapely.get_coordinates(shapely.line_interpolate_point(poly.exterior,np.arange(0,poly.exterior.length,1.)))
    gz=sample(G['g_flat'],ex[:,0],ex[:,1]); gmin=float(np.percentile(gz,2)); gmed=float(np.median(gz)); wl=0.35
    core=nd.binary_erosion(m,iterations=1); zz=Z.copy()
    if core.sum()>12:   # les pixels de rive melangent toit et sol
        i=nd.distance_transform_edt(~core,return_distances=False,return_indices=True); zz=np.where(m&~core,Z[tuple(i)],Z)
    zz=np.where(m,zz,0); 
    zf=nd.median_filter(np.where(m,zz,np.median(zz[m])),3); zz=np.where(m,zf,0)
    flat=A.get('flat')
    if flat=='med': flat=float(np.clip(np.median(zz[m])-A['base'],4,32))
    if flat: zz=np.where(m,A.get('base',gmed)+flat,0); 
    hmed=float(np.median(zz[m]))-gmed
    if hmed<1.8:
        if A['h'] and A['h']>2.5 and A['src']=='bd' and A.get('light')!=True and float(np.percentile(zz[m],75))-gmed<1.2: return None   # demoli/absent du LiDAR
        if hmed<1.2 : return None
    # vegetation debordant sur les toits bas : ecretage robuste
    hi=np.percentile(zz[m],50)+max(9,2.5*hmed); 
    if poly.area<400 and hmed<14: zz=np.where(m&(zz>hi),np.median(zz[m]),zz)
    big=poly.area
    lab=segment(zz,m,int(max(14,min(60,big/18))/ (R*4*.5)) if big>60 else 20) if not flat and big>14 else np.where(m,1,0).astype('i4')
    # plan par etiquette
    pl={}
    for l in np.unique(lab[lab>0]):
        q=(lab==l)&m; q2=q&nd.binary_erosion(q); q=q2 if q2.sum()>9 else q
        x,y,v=X[q]-x0,Y[q]-y1,zz[q]
        if len(v)>=9:
            B=np.column_stack([x,y,np.ones(len(x))]); k=np.linalg.lstsq(B,v,rcond=None)[0]; e=np.abs(B@k-v); o=e<=np.percentile(e,80)+1e-6; k=np.linalg.lstsq(B[o],v[o],rcond=None)[0]
            if np.hypot(k[0],k[1])<.06 or np.hypot(k[0],k[1])>(2.2 if A['nat'] in('Eglise','Chapelle') else 1.25): k=np.array([0,0,np.median(v)])
        else: k=np.array([0,0,np.median(v)])
        pl[l]=(k,v.min()-.6,v.max()+.6)
    pz=lambda l,x,y:np.clip(pl[l][0][0]*(np.asarray(x)-x0)+pl[l][0][1]*(np.asarray(y)-y1)+pl[l][0][2],pl[l][1],pl[l][2])
    # fusion des plats quasi coplanaires
    # passages de voirie sous le batiment
    cor=[];cz=[]
    for ri in G['rt'].query(poly):
        ln,q,hh,hc,tn=G['road'][ri]; it=ln.intersection(poly.buffer(-.3))
        if it.is_empty or it.length<(.6 if tn else 2.5): continue
        lo=np.median(q[shapely.contains_xy(poly,q[:,0],q[:,1])][:,2]) if shapely.contains_xy(poly,q[:,0],q[:,1]).any() else None
        if lo is None: lo=np.median(q[np.argsort(np.hypot(q[:,0]-poly.centroid.x,q[:,1]-poly.centroid.y))[:3],2]) if tn else None
        cl=(5.4 if hc!='service' else 3.8) if tn else 4.6 if hc!='service' else 3.1
        if lo is None or lo+cl<gmin-1.6: continue
        if lo+cl>gmed+hmed and hmed>4 and lo>gmed+hmed-1.5: continue
        it=ln.intersection(poly.buffer(2.5))
        for ls in getattr(it,'geoms',[it]):
            if ls.length>.6: cor.append(ls.buffer(float(np.max(hh))+.55,cap_style='flat').buffer(.01)); cz.append((ls,q,cl))
    lines=[a.simplify(.75) for a in arcs(lab,m,x0,y1)]
    corU=unary_union(cor) if cor else None
    # prolonger les arcs jusqu'a l'emprise
    ext=[]
    for l in lines:
        c_=np.array(l.coords)
        if len(c_)>1 and not l.is_ring:
            for e,f in((0,1),(-1,-2)):
                if poly.exterior.distance(shapely.Point(c_[e]))<1.2:
                    u=c_[e]-c_[f]; u/=max(1e-6,np.hypot(*u)); c_=np.vstack([c_[0]+u*1.3,c_]) if e==0 else np.vstack([c_,c_[-1]+u*1.3])
        ext.append(LineString(c_))
    P0=[poly.exterior]+list(poly.interiors)
    U=unary_union([shapely.set_precision(g,.01) for g in ext+P0+([corU.boundary] if corU else [])]); faces=[f for f in polygonize(U) if f.area>.05 and poly.contains(f.representative_point())]
    F=[]
    for f in faces:
        x,y=X[m],Y[m]; rp=f.representative_point(); in_=shapely.contains_xy(f,x,y)
        if in_.any(): l=np.bincount(lab[m][in_]).argmax()
        else: l=lab[m][np.argmin((x-rp.x)**2+(y-rp.y)**2)]
        if l==0 or l not in pl: l=max(pl,key=lambda k:(lab==k).sum())
        base=None
        if corU is not None and corU.contains(rp):
            j=min(range(len(cz)),key=lambda i:cz[i][0].distance(rp)); q=cz[j][1]; base=float(q[np.argmin((q[:,0]-rp.x)**2+(q[:,1]-rp.y)**2),2]+cz[j][2])
            if float(pz(l,rp.x,rp.y))<base+.4: base='open'
        F.append([f,l,base])
    if not F: return None
    # aretes partagees
    E=collections.defaultdict(list); key=lambda p:(round(p[0],2),round(p[1],2))
    for fi,(f,l,bs) in enumerate(F):
        for rg,sg in[(f.exterior,1)]+[(q,-1) for q in f.interiors]:
            c_=np.array(rg.coords)[:,:2]; ar=np.sum(c_[:-1,0]*c_[1:,1]-c_[1:,0]*c_[:-1,1]); 
            if (ar>0)!=(sg>0): c_=c_[::-1]
            for p,q in zip(c_[:-1],c_[1:]): 
                k1,k2=key(p),key(q)
                if k1!=k2: E[(k1,k2)].append(fi)
    walls=[]  # x0,y0,x1,y1, zb0,zb1,zt0,zt1, exterieur
    done=set(); lowg=gmin-1.5
    hz=lambda fi,p:(None if F[fi][2]=='open' else float(pz(F[fi][1],p[0],p[1])))
    def add(p,q,b0,b1,t0,t1,e):
        if max(t0-b0,t1-b1)<.02: return
        walls.append((p[0],p[1],q[0],q[1],b0,b1,max(t0,b0),max(t1,b1),e))
    for (k1,k2),fs in list(E.items()):
        fi=fs[0]; o=E.get((k2,k1)); fj=o[0] if o else None
        A0,A1=hz(fi,k1),hz(fi,k2); bs=F[fi][2]; bf=bs if isinstance(bs,float) else None
        if A0 is None: continue
        if fj is None: add(k1,k2,bf or lowg,bf or lowg,A0,A1,1); continue
        B0,B1=hz(fj,k1),hz(fj,k2); bj=F[fj][2]
        if B0 is None: add(k1,k2,bf or lowg,bf or lowg,A0,A1,1); continue
        # partie de fi au dessus de fj
        if A0>B0+.02 or A1>B1+.02: add(k1,k2,max(min(A0,B0),bf or -99),max(min(A1,B1),bf or -99),A0,A1,0)
        if isinstance(bj,float) and bf is None: add(k1,k2,lowg,lowg,min(bj,A0),min(bj,A1),2)
    # ------------- facades
    hb=float(np.percentile(np.concatenate([[min(w_[6],w_[7])] for w_ in walls]),60))-gmed if walls else hmed
    htop=float(np.max([max(w_[6],w_[7]) for w_ in walls]))-gmed
    # toiture : couleur, nature
    sx,sy=lean_of((poly.centroid.x,poly.centroid.y),max(0,hmed),poly); q=nd.binary_erosion(m,iterations=2) if m.sum()>80 else m; q=q if q.any() else m
    col=oc(X[q]+sx,Y[q]+sy); med=np.median(col,0); rr,gg,bb=med/255; hh_,ss,vv=colorsys.rgb_to_hsv(rr,gg,bb); red=((col[:,0]-col[:,2])>22)&(col[:,0]>col[:,1]*1.08); tile=red.mean()>.42 and A['area']<4000
    pitched=sum((lab==l).sum() for l in pl if np.hypot(*pl[l][0][:2])>.12)/max(1,(lab>0).sum())
    rnd=np.random.default_rng(int(abs(poly.centroid.x*7+poly.centroid.y*13))%2**31); us=A['use']; nat=A['nat']; Hh=max(hmed,2)
    rock=A['rock']
    if nat in('Eglise','Chapelle','Château','Tour, donjon','Fort, blockhaus, casemate') or us=='Religieux': st=6
    elif nat=='Tribune' : st=5
    elif rock and Hh>4: st=3
    elif us=='Annexe' or big<35 or Hh<3.4: st=5
    elif (us=='Commercial et services' or nat.startswith('Indus') and False) and not tile and Hh<40 and Hh>6: st=4
    elif tile and Hh<12.5: st=2
    elif Hh>30 or (not tile and Hh>12 and pitched<.3 and rnd.random()<.62): st=0
    elif not tile and Hh<8: st=2 if rnd.random()<.5 else 0
    else: st=1
    if A.get('style') is not None: st=A['style']
    colr=hexc(A['col']) if A.get('col') else hexc(PAL[st][rnd.integers(len(PAL[st]))]); colr=tuple(int(np.clip(v+rnd.integers(-6,7),0,255)) for v in colr)
    fh=A.get('fh') or (3.05 if st in(0,2,5) else 3.35 if st in(1,3) else 3.7 if st==4 else 5.5); nf=max(1,round(max(hb,2.4)/fh)); fh=max(hb,2.4)/nf
    bay={0:3.4,1:2.9,2:3.4,3:2.6,4:3.,5:4.,6:5.}[st]
    rings=[colinear(r_) for r_ in P0]; SA=np.concatenate([r_ for r_ in rings]); SB=np.concatenate([np.roll(r_,-1,0) for r_ in rings]); SL=np.hypot(*(SB-SA).T); SD=(SB-SA)/np.maximum(SL,1e-6)[:,None]
    VP,VN,VU,VA,VC=[],[],[],[],[]; balc=[]
    for (xa,ya,xb,yb,b0,b1,t0,t1,e) in walls:
        L=np.hypot(xb-xa,yb-ya)
        if L<.03: continue
        n=((yb-ya)/L,-(xb-xa)/L,0); mx,my=(xa+xb)/2,(ya+yb)/2; u0,u1,tot=0,L,L
        if e==1:
            v=np.array([mx,my])-SA; al=(v*SD).sum(1); pe=np.abs(v[:,0]*SD[:,1]-v[:,1]*SD[:,0]); ok=(al>-.3)&(al<SL+.3)&(np.abs(SD@np.array([xb-xa,yb-ya]))/L>.94); 
            if ok.any():
                j=np.where(ok,pe,99).argmin()
                if pe[j]<.35: u0=float(np.array([xa-SA[j,0],ya-SA[j,1]])@SD[j]); u1=float(np.array([xb-SA[j,0],yb-SA[j,1]])@SD[j]); tot=SL[j]
        nb_=max(1,round(tot/bay)) if tot>1.5 else 0; k=nb_/tot if nb_ else 0; s_=st
        hwall=max(t0-b0,t1-b1); blank=(nb_==0) or (e==0 and hwall<2.3) or e==2
        vs=[(b0-gmed)/fh,(b1-gmed)/fh,(t1-gmed)/fh,(t0-gmed)/fh]
        if e==0 and not blank: z0=min(b0,b1); vs=[1+(z-z0)/max(2.6,min(fh,hwall)) for z in(b0,b1,t1,t0)]
        VP.append([(xa,ya,b0),(xb,yb,b1),(xb,yb,t1),(xa,ya,t0)]); VN.append(n); VU.append([(u0*k,vs[0]),(u1*k,vs[1]),(u1*k,vs[2]),(u0*k,vs[3])]); VA.append((s_,1 if blank else 0,int(rnd.integers(256)) if e!=1 else bi%256,min(255,nf) if e==1 else 99)); VC.append(colr)
        if e==1 and st==0 and hb>15 and L>5.5 and tot>7 and not blank and A['urb']:
            ox,oy=mx+n[0]*2.2,my+n[1]*2.2; r_,c_=rc(ox,oy); r_=int(np.clip(r_,0,H-1)); c_=int(np.clip(c_,0,W-1)); op=(G['g_flat'] if A.get('flat') else G['g_mns'])[r_,c_]
            if op<gmed+hb*.5 and (n[0]*.6-n[1]*.8)>-.25 and rnd.random()<.96: balc.append((xa,ya,xb,yb,n[0],n[1],max(b0,b1),min(t0,t1),L,op))
    # toits
    RP,RN,RU,RT,RC=[],[],[],[],[]
    for fi,(f,l,bs) in enumerate(F):
        if bs=='open': continue
        k=pl[l][0]; slope=np.hypot(k[0],k[1]); nn=np.array([-k[0],-k[1],1.]); nn/=np.linalg.norm(nn); hf=float(pz(l,f.centroid.x,f.centroid.y))-gmed; dx,dy=(sx/max(hmed,1)*hf,sy/max(hmed,1)*hf) if hmed>1 else (0,0)
        fx0,fy0,fx1,fy1=f.bounds; ce=[]
        for tx in range(int((fx0+dx-X0)//TILE),int((fx1+dx-X0)//TILE)+1):
            for ty in range(int((fy0+dy-Y0)//TILE),int((fy1+dy-Y0)//TILE)+1): ce.append((tx,ty))
        q=shapely.contains_xy(f.buffer(-.3) if f.area>4 else f,X,Y)&m; q=q if q.any() else m; fc=np.median(oc(X[q]+dx,Y[q]+dy),0); rf=((fc[0]-fc[2])>20 and fc[0]>fc[1]*1.06)
        for tx,ty in ce:
            p=f if len(ce)==1 else f.intersection(shapely.box(X0+tx*TILE-dx,Y0+ty*TILE-dy,X0+(tx+1)*TILE-dx,Y0+(ty+1)*TILE-dy))
            for g_ in getattr(p,'geoms',[p]):
                if g_.geom_type!='Polygon' or g_.area<.02: continue
                rs=[np.array(r_.coords)[:-1,:2] for r_ in [g_.exterior]+list(g_.interiors)]; v=np.concatenate(rs); T=ec.triangulate_float64(v,np.cumsum([len(r_) for r_ in rs]).astype('u4')).reshape(-1,3)
                if not len(T): continue
                t=v[T]; s_=(t[:,1,0]-t[:,0,0])*(t[:,2,1]-t[:,0,1])-(t[:,2,0]-t[:,0,0])*(t[:,1,1]-t[:,0,1]); T[s_<0]=T[s_<0][:,::-1]
                t=v[T]; zt=pz(l,t[...,0],t[...,1]); RP.append(np.dstack([t,zt])); RN.append(np.repeat(nn[None],len(T),0)); RU.append(np.dstack([t[...,0]+dx-OX,t[...,1]+dy-OY])); RT.append(np.full(len(T),tx*100+ty)); RC.append(np.repeat([[*fc,(255 if rf and slope>.1 else 128 if rf else 0)]],len(T),0))
                if isinstance(bs,float): 
                    w_=T[:,::-1]; t=v[w_]; z_=np.full(t.shape[:2],bs)
                    for tt,zq in zip(t,z_): VP.append([(*tt[0],bs),(*tt[1],bs),(*tt[2],bs),(*tt[2],bs)]); VN.append((0,0,-1)); VU.append([(0,0)]*4); VA.append((5,1,0,1)); VC.append((205,200,190))
    if not RP: return None
    return dict(bi=bi,P=np.array(VP,'f8').reshape(-1,4,3),N=np.array(VN,'f8').reshape(-1,3),U=np.array(VU,'f8').reshape(-1,4,2),A=np.array(VA,int).reshape(-1,4),C=np.array(VC,int).reshape(-1,3),RP=np.concatenate(RP),RN=np.concatenate(RN),RU=np.concatenate(RU),RT=np.concatenate(RT),RC=np.concatenate(RC),balc=balc,col=colr,fh=fh,g=gmed,hb=hb,meta=dict(n=A['name'],h=round(htop,1),z=round(gmed,1),f=nf,s=st,u=us,src=A['src'],id=A['id'],a=round(big),r=len(pl)))
def main():
    O=[]; osmP=[]
    for e,p in osm_polys(osm('bld'),lambda t:'building' in t or 'building:part' in t): osmP.append((e,p))
    ob=[(e,p) for e,p in osmP if 'building' in e['tags'] and p.area>3]; oT=shapely.STRtree([p for _,p in ob])
    J=[]; B=[]
    rockP=shapely.Polygon(np.column_stack(ll2xy([7.4183,7.4200,7.4225,7.4250,7.4278,7.4275,7.4245,7.4215,7.4185],[43.7318,43.7326,43.7323,43.7325,43.7322,43.7297,43.7283,43.7297,43.7300])))
    num=lambda s:(lambda m:float(m[0]) if m else None)(re.findall(r'\d+\.?\d*',str(s or '')))
    def tags(p):
        r=p.representative_point(); 
        for i in oT.query(p,predicate='intersects'):
            if ob[i][1].contains(r) or ob[i][1].intersection(p).area>.5*p.area: return ob[i][0]['tags']
        return {}
    def attr(t,**k):
        c=t.get('building:colour'); c=c if c and re.match('#[0-9a-fA-F]{6}$',c) else None
        return dict(name=t.get('name') or t.get('addr:housename') or '',col=c,**k)
    mare=shapely.Polygon(np.column_stack(ll2xy([7.4298,7.4318,7.4352,7.4362,7.4345,7.4312,7.4303,7.4300],[43.7438,43.7443,43.7432,43.7415,43.7393,43.7385,43.7397,43.7418])))
    for f in bd('batiment'):
        g=shapely.force_2d(shape(f['geometry'])); pr=f['properties']
        if (pr['etat_de_l_objet'] or '')!='En service': continue
        for p in getattr(g,'geoms',[g]):
            if not p.is_valid: p=p.buffer(0)
            for p in getattr(p,'geoms',[p]):
                if p.area<6 or mare.contains(p.representative_point()): continue
                c=p.centroid; B.append(p); J.append((p,attr(tags(p),h=pr['hauteur'],src='bd',id=pr['cleabs'],use=pr['usage_1'] or '',nat=pr['nature'] or '',light=pr['construction_legere'],area=p.area,rock=rockP.contains(c),urb=True)))
    bT=shapely.STRtree(B); extra=0
    parts=[(e,p) for e,p in osmP if 'building:part' in e['tags']]
    for e,p in ob:
        t=e['tags']; c=p.representative_point(); inm=mare.contains(c)
        cov=0 if inm else sum(B[i].intersection(p).area for i in bT.query(p,predicate='intersects'))/p.area
        if cov>.3 or t.get('building') in('roof','construction','no') and not inm: continue
        lv=num(t.get('building:levels')); ht=num(t.get('height')) or (lv*3.4 if lv else None)
        ps=[(q,num(x['tags'].get('building:levels'))) for x,q in parts if inm and p.buffer(1).contains(q.representative_point())]
        for q,l in ([(q,l) for q,l in ps if l] or [(p,None)]):
            for q in getattr(q,'geoms',[q]):
                J.append((q,attr(t,h=ht,src='osm',id=f"{e['type']}/{e['id']}",use='Résidentiel',nat='',area=q.area,rock=False,urb=True,flat=(l*3.4 if l else ht or 'med') if inm else None,base=5.0 if inm else None,style=0 if inm else None) if True else None)); extra+=1
                if not inm: J[-1][1].pop('style'); J[-1][1].pop('flat')
    import place      # facades de la place du Casino : modelisees dans app/casino.js et app/hotels.js
    for i in range(len(J)-1,-1,-1):
        k=J[i][1]['id'][-6:]
        if k in place.MODELES and J[i][1]['src']=='bd':
            r_=J[i][0].difference(place.MODELES[k]).buffer(-.3).buffer(.3); q=[p for p in getattr(r_,'geoms',[r_]) if p.area>25]; a=J.pop(i)[1]; print('  modele a la main :',k,'reste',[round(p.area) for p in q])
            for p in q: J.append((p,dict(a,area=p.area)))
    print('emprises',len(J),'dont OSM',extra)
    MON=[(r'Casino de Monte|Opéra','#efe0bd',6),(r'Oc[ée]anographique','#e9e4d6',6),(r'Cath[ée]drale','#eee9dd',6),(r'Palais Princier','#f1dfae',6),(r'H[ôo]tel de Paris','#ece4d0',0),(r'Hermitage','#f2e3c4',1),(r'Louis II','#dda27c',4),(r'Grimaldi Forum','#c9d3d6',4),(r'Od[ée]on','#c7d0d4',4),(r'Sainte-D[ée]vote','#efe3cd',6),(r'Yacht Club','#f4f3ee',0),(r'One Monte','#eceae4',0)]
    for _,a in J:
        for rx,c,s in MON:
            if re.search(rx,a['name']): a['col']=c; a['style']=s; print('  remarquable:',a['name'],round(a['area']))
    PT=[('Casino de Monte-Carlo',7.42802,43.73916,'#efdfb8',6),('Hôtel de Paris Monte-Carlo',7.4272,43.7391,'#ece4d0',0),('Café de Paris',7.42786,43.73959,'#ecd9a2',6),('Stade Louis II',7.4155,43.72755,'#e0b48c',6),('One Monte-Carlo',7.42629,43.73936,'#eceae4',0)]
    jt=shapely.STRtree([p for p,_ in J])
    for n,lo,la,c,s in PT:
        q=shapely.Point(ll2xy(lo,la)); L=sorted((J[i][0].distance(q),-J[i][0].area,i) for i in jt.query(q.buffer(60)) if J[i][0].area>(9000 if 'Stade' in n else 700)); 
        if L: a=J[L[0][2]][1]; a.update(name=n,col=c,style=s); print('  par position:',n,round(L[0][0]),round(-L[0][1]))
    N_=[(p,dict(name=n['nom'],col=n['col'],h=n['h'],src='neuf',id='neuf/%d'%i,use=n['use'],nat='',light=False,area=p.area,rock=False,urb=True,flat=n['h'],base=n['base'],style=n['style'])) for i,(p,n) in enumerate(zip(place.neufs(),place.NEUFS))]
    if sys.argv[1:]==['neufs']:      # seulement les immeubles inventes, ajoutes au resultat deja calcule
        load(); B=[b for b in pickle.load(open(f'{RAW}/bld.pkl','rb')) if b['meta']['src']!='neuf']; k=max(b['bi'] for b in B)+1; q=[solve((k+i,*n)) for i,n in enumerate(N_)]; print([r if not isinstance(r,dict) else r['meta'] for r in q]); pickle.dump(B+q,open(f'{RAW}/bld.pkl','wb'),protocol=4); return
    J+=N_
    if len(sys.argv)>1: J=J[::int(sys.argv[1])]
    with Pool(8,initializer=load) as p: res=p.map(solve,[(i,q,a) for i,(q,a) in enumerate(J)],chunksize=40)
    er=[r for r in res if isinstance(r,tuple)]; print('erreurs',len(er),er[:3]); ok=[r for r in res if isinstance(r,dict)]; print('construits',len(ok),'ecartes',sum(r is None for r in res))
    pickle.dump(ok,open(f'{RAW}/bld.pkl','wb'),protocol=4)
    print('faces mur',sum(len(r['P']) for r in ok),'tri toit',sum(len(r['RP']) for r in ok),'pans',sum(r['meta']['r'] for r in ok),'balcons',sum(len(r['balc']) for r in ok)); print(collections.Counter(r['meta']['s'] for r in ok))
if __name__=='__main__': main()
