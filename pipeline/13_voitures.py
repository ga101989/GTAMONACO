"""Voitures du trafic : cinq modeles GLB -> version legere.
1. les faces jamais vues de l'exterieur (moteur, chassis) sont retirees : rendu de profondeur sous 56 directions. De pres, les vitres sont
   transparentes et l'habitacle visible est garde ; de loin, vitres opaques ;
2. de pres, les textures d'origine sont gardees, une couche de 512 px par matiere (app/modeles/trafic_*.webp, cadree sur la partie utile) ; de loin,
   une couleur par sommet ; 3. 13_voitures.mjs simplifie en cinq niveaux de detail.
Usage : 13_voitures.py dossier_des_glb   (ecrit $MONACO_RAW/auto_*.bin, puis lancer node 13_voitures.mjs)"""
import sys,os,io,re,json,numpy as np,numba as nb
from concurrent.futures import ProcessPoolExecutor
from PIL import Image
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'outils'))
from lit_glb import lire
RAW=os.environ.get('MONACO_RAW','../raw')
# fichier, longueur reelle (m), avant du modele cote +z, carrosserie, vitres, optiques, roues
M=[dict(f='2021_tata_safari',L=4.661,av=0,peinture='^primary$',verre='^glass',opt='right_front_light|right_rear_light',roue='^(wheel_|hub_)'),
   dict(f='mersedes-benz_s-class_w221',L=5.226,av=1,peinture='^sw221_paint$',verre='glass_tint|sw221_glass$|tinted_glass',opt='lights_lod0|runninglight|lowbeam|redglass|foglight',roue='^(3_Wheel|sw221_wheel)'),
   dict(f='2023_audi_q5_quattro_s_line_premium_plus_45_tfsi',L=4.682,av=1,peinture='dummy_material_1_166',verre='^Windows|^Glass_Light|Dark_glass',opt='Light_Map',roue='^(Audi:[Ww][1-4]_|polySurface|Audi:polySurface)'),
   dict(f='2016_volkswagen_polo',L=3.972,av=0,peinture='^primary',verre='^glass',opt='front_light|Imvlm_lighting',roue='^wheel'),
   dict(f='2019_skoda_karoq',L=4.382,av=0,peinture='^primary$',verre='^glass$',opt='right_front_light|^body.001$',roue='^wheel',rouge=1)]
@nb.njit(cache=True)
def _vue(P,T,n,vu,sens):
    """tampon de profondeur orthographique ; P : (x,y en pixels, profondeur vers l'oeil)"""
    Z=np.full((n,n),-1e9); I=np.full((n,n),-1,np.int64)
    for i in range(len(T)):
        a,b,c=T[i]; ax,ay,bx,by,cx,cy=P[a,0],P[a,1],P[b,0],P[b,1],P[c,0],P[c,1]; d=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
        if abs(d)<1e-9: continue
        for y in range(max(0,int(np.ceil(min(ay,by,cy)))),min(n-1,int(np.floor(max(ay,by,cy))))+1):
            for x in range(max(0,int(np.ceil(min(ax,bx,cx)))),min(n-1,int(np.floor(max(ax,bx,cx))))+1):
                u=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/d; v=((bx-ax)*(y-ay)-(by-ay)*(x-ax))/d
                if u<-1e-6 or v<-1e-6 or u+v>1.000001: continue
                z=P[a,2]+(P[b,2]-P[a,2])*u+(P[c,2]-P[a,2])*v
                if z>Z[y,x]: Z[y,x]=z; I[y,x]=i
    for y in range(n):
        for x in range(n):
            i=I[y,x]
            if i>=0:
                a,b,c=T[i]; d=(P[b,0]-P[a,0])*(P[c,1]-P[a,1])-(P[b,1]-P[a,1])*(P[c,0]-P[a,0]); vu[i]+=1; sens[i]+=1 if d>0 else -1
def lin(c): return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def un(m,dos):
    np.seterr(all='ignore')      # fausses alertes de la bibliotheque de calcul du Mac
    j,R,img=lire(f"{dos}/{m['f']}.glb"); al=np.concatenate([r['v'] for r in R]); lo,hi=al.min(0),al.max(0); k=m['L']/(hi-lo)[2]; c0=(lo+hi)/2; sg=1 if m['av'] else -1; tex={}
    def transf(tx,r):
        e=tx.get('extensions',{}).get('KHR_texture_transform',{}); uv=r['uv1'] if e.get('texCoord',tx.get('texCoord',0))==1 and r['uv1'] is not None else r['uv']
        if uv is None: return None
        uv=np.nan_to_num(uv.astype(float))
        if e: sc,ro,of=np.array(e.get('scale',[1,1])),e.get('rotation',0),np.array(e.get('offset',[0,0])); uv=uv*sc; uv=np.c_[uv[:,0]*np.cos(ro)+uv[:,1]*np.sin(ro),-uv[:,0]*np.sin(ro)+uv[:,1]*np.cos(ro)]+of
        return uv
    def lis(a,uv): h,w=a.shape[:2]; uv=uv%1; return a[np.minimum((uv[:,1]*h).astype(int),h-1),np.minimum((uv[:,0]*w).astype(int),w-1)]
    def image(i):
        if i not in tex:
            im=Image.open(io.BytesIO(img(j['textures'][i]['source']))).convert('RGBA'); im.thumbnail((256,256),Image.BOX); a=np.asarray(im)/255.; tex[i]=np.dstack([lin(a[...,:3]),a[...,3]])
        return tex[i]
    V=[];N=[];C=[];K=[];W=[];T=[];U=[];Q=[];Y=[];G_=[];o=0
    for r in R:
        mt=j['materials'][r['m']] if r['m']>=0 else {}; nm=mt.get('name',''); pb=mt.get('pbrMetallicRoughness',{}); fc=np.array(pb.get('baseColorFactor',[1,1,1,1]),float); n=len(r['v']); t=r['t'][:,::-1] if r['flip'] else r['t']
        v=(r['v']-[c0[0],lo[1],c0[2]])*k*[sg,1,sg]
        nn=r['nn']*[sg,1,sg] if r['nn'] is not None else np.zeros((n,3)); nn=nn/np.maximum(np.linalg.norm(nn,axis=1),1e-12)[:,None]
        col=np.tile(fc,(n,1))
        if r['cl'] is not None and not re.search('leather|interior',nm): col[:,:3]*=np.clip(r['cl'][:,:3],0,1)
        fac=col[:,:3].copy(); uv=np.zeros((n,2)); cou=-1; nu=False
        if 'baseColorTexture' in pb:
            u_=transf(pb['baseColorTexture'],r)
            if u_ is not None: uv=u_; cou=r['m']; col=col*lis(image(pb['baseColorTexture']['index']),uv)
        rug=np.full(n,pb.get('roughnessFactor',1. if 'metallicRoughnessTexture' in pb else .6)); met=np.full(n,pb.get('metallicFactor',1. if 'metallicRoughnessTexture' in pb else 0.))
        if 'metallicRoughnessTexture' in pb:
            u_=transf(pb['metallicRoughnessTexture'],r); a=image(pb['metallicRoughnessTexture']['index'])
            if u_ is not None: c_=lis(a,u_)[:,:3]; c_=np.where(c_<=.0031308,c_*12.92,1.055*c_**(1/2.4)-.055); rug=rug*c_[:,1]; met=met*c_[:,2]
        verre=bool(re.search(m['verre'],nm)); opt=bool(re.search(m['opt'],nm)); roue=bool(re.search(m['roue'],r['n'])); kd=np.full(n,5)
        if re.search(m['peinture'],nm): kd[:]=0
        if opt: kd=np.where(v[:,2]>0,3,4); fac[(kd==4)&(cou<0)]=[.3,.006,.006]; fac[kd==4]=fac[kd==4]*([1,.04,.04] if m.get('rouge') else [1,1,1]); col[kd==4]=np.where((col[kd==4,:1]<.12),[[.22,.006,.006,1]],col[kd==4])
        if verre: kd[:]=1; col[:]=[.012,.015,.018,1]; fac[:]=[.014,.018,.02]; cou=-1
        ce=v[t].mean(1); bout=np.abs(ce[:,2])>m['L']*.36; bas=ce[:,1]<1.18
        gl=verre&bout&bas; g=np.ones(len(t),bool)      # gl : glace des optiques, claire de pres, absente de loin
        if not verre and mt.get('alphaMode') in('BLEND','MASK'): g&=col[t][:,:,3].mean(1)>.45
        if opt: g&=bout
        if not g.any(): continue
        Q.append(np.c_[fac,np.clip(rug,.05,1),np.clip(met,0,1),np.full(n,cou)]);U.append(uv);Y.append(gl[g]);G_.append(np.full(int(g.sum()),verre));V.append(v);N.append(nn);C.append(col[:,:3]);K.append(kd);W.append(np.full(n,roue));T.append(t[g]+o); o+=n
    V,N,C,K,W,T,U,Q,Y,G_=map(np.concatenate,(V,N,C,K,W,T,U,Q,Y,G_)); n0=len(T); n=1500; vues=[np.flatnonzero(~Y),np.flatnonzero(~G_),np.arange(len(T))]; vu=np.zeros((3,len(T)),np.int64); se=np.zeros((3,len(T)),np.int64); e=n/(m['L']*1.12)
    for el,na in((-4,16),(12,16),(32,12),(58,11),(90,1)):
        for q in range(na):
            a=2*np.pi*(q+.37)/na; b=np.radians(el); d=np.array([np.cos(b)*np.sin(a),np.sin(b),np.cos(b)*np.cos(a)]); x=np.array([np.cos(a),0,-np.sin(a)]); y=np.cross(d,x); ct=np.array([0,.8,0]); P=np.c_[(V-ct)@x*e+n/2,(V-ct)@y*e+n/2,(V-ct)@d]
            for q_,k_ in enumerate(vues): a_=np.zeros(len(k_),np.int64); b_=np.zeros(len(k_),np.int64); _vue(P,T[k_],n,a_,b_); vu[q_,k_]+=a_; se[q_,k_]+=b_
    # un anneau de voisins autour des faces vues, pour ne pas laisser de trous entre les pixels
    _,pi=np.unique(np.round(V*2000).astype(np.int64),axis=0,return_inverse=True); pi=pi.ravel(); ar=np.linalg.norm(np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),axis=1)/2; se=np.where(vu[0]>0,se[0],np.where(vu[1]>0,se[1],se[2]))
    def garde(k,m_):
        a=(vu[k]>0)&m_; f=np.zeros(pi.max()+1,bool); f[pi[T[a]].ravel()]=True; return a|(m_&f[pi[T]].all(1)&(ar<4e-4))
    sets=[garde(0,~Y),garde(1,~G_),garde(2,G_)]; g=sets[0]|sets[1]|sets[2]; T=T[g]; se=se[g]; sets=[x[g] for x in sets]; Y=Y[g]
    T=np.where((se<0)[:,None],T[:,::-1],T); fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]])
    # sommets propres a chaque coin, normale remise du bon cote, puis fusion
    X=V[T].reshape(-1,3); Nn=N[T].reshape(-1,3); fn=np.repeat(fn/np.maximum(np.linalg.norm(fn,axis=1),1e-12)[:,None],3,0); s=(Nn*fn).sum(1); Nn=np.where((np.abs(s)<.15)[:,None],fn,Nn*np.sign(s)[:,None]); Cc=C[T].reshape(-1,3); Kk=np.repeat(K[T].max(1),3); Ww=W[T].reshape(-1)
    Qq=Q[T].reshape(-1,6); Uu=U[T].reshape(-1,2); Yy=np.repeat(Y,3); Vv=np.repeat(sets[2]&~sets[1],3); couches=[]; pres=np.repeat(sets[1],3); at=ar[g]; bilan=[]
    cle={}      # une seule couche pour les matieres qui partagent une image
    for mi in sorted(set(Qq[:,5].astype(int))-{-1}): mt=j['materials'][mi]; Qq[Qq[:,5]==mi,5]=cle.setdefault((j['textures'][mt['pbrMetallicRoughness']['baseColorTexture']['index']]['source'],mt.get('alphaMode') in('BLEND','MASK')),mi)
    for mi in sorted(set(Qq[pres,5].astype(int))-{-1}):
        a=(Qq[:,5]==mi)&pres; mt=j['materials'][mi]; ti=mt['pbrMetallicRoughness']['baseColorTexture']['index']; im=Image.open(io.BytesIO(img(j['textures'][ti]['source']))).convert('RGBA'); f3=Uu.reshape(-1,3,2); q3=np.flatnonzero(a.reshape(-1,3).all(1)); de=np.floor(f3[q3].min(1)+1e-6); f3[q3]-=de[:,None]
        lo_,hi_=f3[q3].min((0,1)),f3[q3].max((0,1)); b_=(Qq[:,5]==mi)&~pres
        if (hi_<=1.0001).all():      # la piece n'emploie qu'une partie de l'image : on cadre dessus
            w_,h_=im.size; mg=np.maximum(2/np.array([w_,h_]),.004); lo_=np.maximum(0,lo_-mg); hi_=np.minimum(1,hi_+mg); bx=[int(np.floor(lo_[0]*w_)),int(np.floor(lo_[1]*h_)),int(np.ceil(hi_[0]*w_)),int(np.ceil(hi_[1]*h_))]; bx[2]=max(bx[2],bx[0]+1); bx[3]=max(bx[3],bx[1]+1); im=im.crop(bx); f3[q3]=(f3[q3]-[bx[0]/w_,bx[1]/h_])/[(bx[2]-bx[0])/w_,(bx[3]-bx[1])/h_]
        if mt.get('alphaMode') not in('BLEND','MASK'): im.putalpha(255)
        x_=np.asarray(im.resize((64,64),Image.BOX)).reshape(-1,4)/255.; bilan.append((mt.get('name'),im.size,round(float(at[q3].sum()),2)))
        if x_.std(0).max()<.012: Qq[a,:3]*=lin(x_[:,:3].mean(0)); Qq[a,5]=-1; continue      # image unie : une couleur suffit
        Qq[a,5]=1000+len(couches); couches.append(im.resize((512,512),Image.LANCZOS))
    Qq[:,5]=np.where(Qq[:,5]>=1000,Qq[:,5]-1000,-1); Uu[Qq[:,5]<0]=0
    if couches:
        A_=Image.new('RGBA',(2048,512*((len(couches)+3)//4))); [A_.paste(c_,(q_%4*512,q_//4*512)) for q_,c_ in enumerate(couches)]; A_.save(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../app/modeles',f"trafic_{m['f']}.webp"),quality=90,method=5,exact=True)
    Cc=.5*Cc+.5*np.repeat(C[T].mean(1),3,0); Cc[Kk==0]=1
    rs=X[Ww]; hub=[]; ra=(rs[:,1].max())/2
    for s_ in(1,-1): z=rs[rs[:,2]*s_>0,2]; hub.append((z.min()+z.max())/2)
    X[:,2]-=(hub[0]+hub[1])/2; em=(hub[0]-hub[1])/2; hz=np.where(Ww,np.where(X[:,2]>0,em,-em),0.); rr=np.hypot(X[:,1]-ra,X[:,2]-hz); pn=Ww&(((rr>.74*ra)&(Cc.max(1)<.35))|((rr>.82*ra)&(Cc.max(1)<.7))); Kk[pn]=2; Kk[Vv&Yy]=6
    q=np.c_[np.round(X*5000),np.round(Nn*60),np.round(Cc**.45*24),np.round(Qq*[60,60,60,20,20,1]),np.round(Uu*2048),Kk,Ww].astype(np.int64); _,fi,iv=np.unique(q,axis=0,return_index=True,return_inverse=True); I=iv.reshape(-1,3); ok=(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2]); LI=[I[x&ok] for x in sets]
    D=np.c_[X,Nn,np.clip(Cc,0,1),Kk,hz,Qq,Uu][fi].astype('<f4'); nom=m['f']; ex=j['asset'].get('extras',{})
    with open(f'{RAW}/auto_{nom}.bin','wb') as F: F.write(np.array([len(D),*map(len,LI)],'<u4').tobytes()+D.tobytes()+b''.join(x.astype('<u4').tobytes() for x in LI))
    print(nom[:28].ljust(28),'faces',n0,'-> loin, pres, vitres',[len(x) for x in LI],'couches',len(couches),'| taille',np.round(X.max(0)-X.min(0),2),'empattement %.2f rayon %.3f'%(2*em,ra),'| genres',np.bincount(Kk.astype(int),minlength=7).tolist(),'\n   ',sorted(bilan,key=lambda x:-x[2]),flush=True)
    return dict(f=nom,titre=ex.get('title'),auteur=ex.get('author'),licence=ex.get('license'),source=ex.get('source'),em=round(em,4),r=round(ra,4),L=m['L'],n0=n0,couches=len(couches))
if __name__=='__main__':
    np.seterr(all='ignore')
    with ProcessPoolExecutor(4) as E: json.dump(list(E.map(un,M,[sys.argv[1]]*len(M))),open(f'{RAW}/auto.json','w'),indent=1)
