"""Du corps MakeHuman au personnage du jeu : peau, barbe et cheveux en meches, tenue, lunettes, chaine, squelette et animations Mixamo."""
import json,struct,io,os,sys,glob,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,distance_transform_edt
from numba import njit
S=os.path.dirname(os.path.abspath(__file__))+'/donnees/'; OUT=sys.argv[1]; D=S+'data/'; rng=np.random.default_rng(7); np.seterr(all='ignore')
from profils import PROFILS,options,corps
perso=options(sys.argv[2:]).perso
profil=PROFILS[perso]
axel=profil['style']=='axel'
Z=np.load(corps(profil)); norme=lambda n:n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
def pas(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
lin=lambda c:np.where(np.asarray(c)<=.04045,np.asarray(c)/12.92,((np.asarray(c)+.055)/1.055)**2.4); srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
ouvre=lambda f,n=None,m='RGB':np.asarray((lambda i:i.resize((n,n),Image.LANCZOS) if n else i)(Image.open(D+f).convert(m)),'f4')/255
P=[]
def piece(mat,v,t,n,uv,w): P.append((mat,np.asarray(v,'f8'),np.asarray(t),norme(np.asarray(n,'f8')),np.asarray(uv,'f8'),w))
def objet(k):   # un sommet par coin different (position, uv)
    lv,uv,t=Z[k+'_lv'],Z[k+'_uv'],Z[k+'_t']; q=np.c_[lv,np.round(uv*1e5)].astype(int); _,i,r=np.unique(q,axis=0,return_index=True,return_inverse=True); r=r.ravel(); s=lv[i]; return Z[k+'_v'][s],r[t],Z[k+'_n'][s],np.c_[uv[i,0],1-uv[i,1]],Z[k+'_w'][s]
cv,ct,cn,cu,cw=objet('corps'); BV,BN,BW=Z['corps_v'],Z['corps_n'],Z['corps_w']; ARB=cKDTree(BV)
# ---------- zones du visage (metres, visage vers +z)
I=np.interp
def m_chev(p):
    if axel:
        x,y,z=np.abs(p[...,0]),p[...,1],p[...,2]
        # Du dégradé derrière les oreilles aux tempes, puis au front.
        limite=I(z,[-.06,-.02,.02,.045,.06,.076,.085,.098,.12,.145,.17],
                   [1.594,1.601,1.63,1.673,1.678,1.660,1.662,1.715,1.743,1.760,1.769])
        front=1.765-.026*pas(.032,.070,x)+.003*np.sin(37*p[...,0])
        limite+=(front-limite)*pas(.103,.14,z)
        return np.minimum(y-limite,.0855-x+8*np.maximum(0,y-1.688))

    x,y,z=np.abs(p[...,0]),p[...,1],p[...,2]; l=I(z,[-.05,-.01,.02,.036,.044,.068,.072,.083,.095,.115,.135,.15],[1.552,1.552,1.575,1.60,1.668,1.668,1.625,1.630,1.688,1.712,1.724,1.728]); m=y-l; return np.where((x>.0785)&(y<1.668),-1,m)
def m_barbe(p):
    if axel:
        x,y,z=np.abs(p[...,0]),p[...,1],p[...,2]
        return np.minimum(1.593+.26*x-y,z-.105-.45*x)

    x,y,z=np.abs(p[...,0]),p[...,1],p[...,2]; h=I(z,[.066,.085,.11,.13,.145,.16],[1.632,1.614,1.598,1.588,1.584,1.584])-y; b=y-I(z,[.06,.08,.10,.12,.15],[1.548,1.534,1.524,1.522,1.522]); a=np.minimum(h,np.minimum(b,(z-.069)*1.))
    mo=np.minimum(np.minimum(1.6005-.20*x-y,(y-1.5850+.34*np.maximum(0,x-.016))),(.039-x)); mo=np.where(z>.12,mo,-1); lev=(np.sqrt((x/.0275)**2+((y-1.5775)/.0098)**2)-1)*.0098; a=np.where(z>.13,np.minimum(a,lev),a); a=np.where((x>.079)&(y>1.60),-1,a); return np.maximum(a,mo)
# ---------- textures
@njit(cache=True)
def raster(uv,t,A,N):
    k=A.shape[1]; O=np.zeros((N,N,k),np.float32); M=np.zeros((N,N),np.uint8)
    for f in range(len(t)):
        a,b,c=t[f]; x0,y0,x1,y1,x2,y2=uv[a,0]*N-.5,uv[a,1]*N-.5,uv[b,0]*N-.5,uv[b,1]*N-.5,uv[c,0]*N-.5,uv[c,1]*N-.5; d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-12: continue
        for j in range(max(0,int(min(y0,y1,y2))-1),min(N-1,int(max(y0,y1,y2))+2)+1):
            for i in range(max(0,int(min(x0,x1,x2))-1),min(N-1,int(max(x0,x1,x2))+2)+1):
                u=((x1-i)*(y2-j)-(x2-i)*(y1-j))/d; v=((x2-i)*(y0-j)-(x0-i)*(y2-j))/d; w=1-u-v
                if u>-.02 and v>-.02 and w>-.02:
                    M[j,i]=1
                    for q in range(k): O[j,i,q]=u*A[a,q]+v*A[b,q]+w*A[c,q]
    return O,M
N=2048; pos,M=raster(cu,ct,np.c_[cv,cn].astype('f4'),N); L=lin(ouvre('skins/young_caucasian_male/young_lightskinned_male_diffuse.png',N)); K=lin(ouvre('skins/young_african_male/young_darkskinned_male_diffuse.png',N)); k=.04 if axel else .40; peau=np.exp((1-k)*np.log(L+.004)+k*np.log(K+.004)); p=pos[...,:3]; tete=(p[...,1]>1.50)&(np.abs(p[...,0])<.1)&(M>0)
joue=tete&(np.abs(np.abs(p[...,0])-.045)<.012)&(np.abs(p[...,1]-(1.659 if axel else 1.622))<.012)&(p[...,2]>.09); mo=peau[joue].mean(0); peau*=lin(np.array([205,146,137] if axel else [150,101,74])/255)/mo
grain=gaussian_filter(rng.random((N,N)),.8)-gaussian_filter(rng.random((N,N)),.8); grain/=grain.std(); taches=gaussian_filter(rng.random((N,N)),14); taches=(taches-.5)/taches.std(); peau*=(1+.035*grain+.03*taches)[...,None]
if axel:
    # Le grain vient de la peau MakeHuman ; sa teinte jaune au menton est ramenée au teint moyen.
    masque=(tete&(p[...,2]>.02)).astype(float); flou=lambda a:gaussian_filter(a,28)
    basse=np.stack([flou(peau[...,q]*masque) for q in range(3)],-1)/np.maximum(flou(masque),1e-3)[...,None]
    teint=lin(np.array([223,171,154])/255); lum=basse.mean(-1,keepdims=True)/teint.mean()
    corrige=peau*(teint*lum**.25/np.maximum(basse,1e-3)); peau=np.where(masque[...,None]>0,.1*peau+.9*corrige,peau)
POIL=lin(np.array([74,57,45] if axel else [20,16,15])/255.); bruit=gaussian_filter(rng.random((N,N)),1.3); bruit=(bruit-bruit.mean())/bruit.std()
b=np.where(tete,pas(-.0075,.0045,m_barbe(p)+.0009*bruit),0)
if axel:
    # Fondu large au-dessus de l’oreille, racines fines au front.
    x,y,z=np.abs(p[...,0]),p[...,1],p[...,2]
    nuque=pas(.065,.012,z)
    degrade=pas(1.656,1.743,y)*(1-nuque)+pas(1.601,1.725,y)*nuque
    tempe=0*z
    implantation=m_chev(p)+.0005*bruit
    c=np.where(tete,pas(-.006-.021*tempe,.005+.023*tempe,implantation),0)
    hu=np.maximum((.80+.17*degrade)*c,.05*b)
else:
    c=np.where(tete,pas(-.006,.007,m_chev(p)+.0022*bruit),0)
    hu=np.maximum(.95*c,.86*b)
peau=peau*(1-hu[...,None])+POIL*hu[...,None]
if axel:
    # Ombre douce au pli des paupières et à la racine des sourcils.
    pli=1.691-.006*((x-.032)/.016)**2
    arcades=.07*np.exp(-((y-1.700)/.006)**2-((x-.035)/.021)**4)
    paupieres=.26*np.exp(-((y-pli)/.0025)**2-((x-.033)/.017)**6)
    peau*=(1-np.where(tete&(p[...,2]>.115),arcades+paupieres,0))[...,None]
    # Teinte discrète des pommettes et du bord inférieur de l’œil.
    joues=np.exp(-((x-.047)/.019)**2-((y-1.651)/.015)**2)
    dessous=np.exp(-((x-.034)/.017)**2-((y-1.671)/.006)**2)
    visage=tete&(z>.114)
    peau[visage]*=1+joues[visage,None]*[.03,-.12,-.09]+dessous[visage,None]*[-.03,-.09,-.06]
    # Occlusion locale du nez et du sillon qui descend vers la lèvre.
    ailes=np.exp(-((x-.011)/.0048)**2-((y-1.634)/.0040)**2)
    creux=pas(-.2,-.85,pos[...,4])*pas(.186,.181,p[...,2])
    sillon=np.exp(-(x/.005)**2-((y-1.623)/.009)**2)
    peau*=(1-np.where(tete&(p[...,2]>.159),.50*ailes*creux+.08*sillon,0))[...,None]
    # Courbe de la bouche, avec un arc central et des commissures neutres.
    x=np.abs(p[...,0])/.030
    milieu=1.603+.0016*np.exp(-((x-.36)/.24)**2)-.0018*x**2
    arc=.0019*np.exp(-((x-.27)/.18)**2)
    hauteur=np.where(p[...,1]>milieu,.0075+arc,.0100)
    bord=(np.sqrt(x*x+((p[...,1]-milieu)/hauteur)**2)-1)*hauteur
    lv=np.where(tete&(p[...,2]>.14),pas(.002,-.002,bord),0)[...,None]
    peau=peau*(1-.54*lv)+.54*lv*lin(np.array([172,104,106])/255)
    joint=np.exp(-((y-milieu)/.00155)**2)*pas(1.09,.86,x)
    coins=np.exp(-((x-.95)/.083)**2-((y-1.601)/.0025)**2)
    # Atténuer la lumière au creux de la bouche.
    interieur=pas(.172,.168,z+.014*x*x)*np.exp(-((y-1.603)/.003)**2)*pas(1.,.72,x)
    ombre=np.maximum(.42*joint+.12*coins,.55*interieur)
    peau*=(1-np.where(tete&(z>.14),ombre,0))[...,None]
    from visage import GRAINS
    # Grains de beauté relevés sur les photos (x, y de face ; rayon).
    for gx_,gy_,ray in GRAINS:
        d_=np.hypot(p[...,0]-gx_,p[...,1]-gy_)+.00012*bruit
        peau*=1-(np.where((M>0)&(z>.07),pas(ray,ray*.45,d_),0)[...,None]*np.array([.50,.66,.70]))
    # Teinte de fond des sourcils ; les poils sont ajoutés plus bas.
    from visage import sourcil
    peau=peau*(1-.58*(fond:=np.where(tete&(z>.10),pas(-.0022,.0024,sourcil(p)+.0005*bruit)*pas(.0165,.0215,np.abs(p[...,0])),0)[...,None]))+.58*fond*lin(np.array([92,67,51])/255)
else:
    rouge=tete&(p[...,2]>.10); lv=np.where(rouge&(M>0),pas(.0015,-.0015,(np.sqrt((np.abs(p[...,0])/.0262)**2+((p[...,1]-1.5785)/.0095)**2)-1)*.0095),0)[...,None]; peau=peau*(1-.55*lv)+.55*lv*lin(np.array([124,76,68])/255)
idx=distance_transform_edt(M==0,return_distances=False,return_indices=True); peau=peau[idx[0],idx[1]]
def im(a): return Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1'))
TEX={'peau':im(srgb(peau))}
h=gaussian_filter(srgb(peau).mean(-1),1.5 if axel else 1.1)+(.003 if axel else .012)*grain; gx=np.gradient(h,axis=1)-np.gradient(gaussian_filter(h,9),axis=1); gy=np.gradient(h,axis=0)-np.gradient(gaussian_filter(h,9),axis=0); nm=norme(np.stack([-gx*5,gy*5,np.ones_like(gx)],-1)); TEX['peau_n']=im(nm*.5+.5).resize((1024,1024),Image.LANCZOS)
T=lin(ouvre('clothes/male_casualsuit06/male_casualsuit06_diffuse.png')); ao=ouvre('clothes/male_casualsuit06/male_casualsuit06_ao.png',2048,'L')[...,None]; Y=np.arange(2048)[:,None,None]; haut=Y<(.423*N if axel else 840); maille=1+.10*((np.indices((2048,2048)).sum(0)%4<2)*1.-.5)[...,None]+.05*grain[...,None]
jean=T*np.array([.50,.52,.60])
if axel:
    # Îlots UV du T-shirt jusqu’à 0,405, pantalon à partir de 0,442.
    jean=lin(np.array([28,28,31])/255.)*(.46+3*T.mean(-1,keepdims=True))
T=np.where(haut,lin(np.array([248,247,244] if axel else [27,27,30])/255.)*maille,jean)*(.35+.65*ao); TEX['tenue']=im(srgb(T)); TEX['tenue_n']=Image.open(D+'clothes/male_casualsuit06/male_casualsuit06_normal.png').convert('RGB').resize((1024,1024),Image.LANCZOS)
sh=ouvre('clothes/shoes05/shoes05_diffuse.png',1024,'RGB'); TEX['chaussures']=im(np.clip(.34+.68*sh,0,1) if axel else sh)
def alpha(f,teinte,n=None,g=1.): a=ouvre(f,n,'RGBA'); o=a.copy(); o[...,:3]=np.array(teinte)/255.; o[...,3]=np.clip(a[...,3]*g,0,1); return im(o)
TEX['sourcils']=alpha('eyebrows/eyebrow001/eyebrow001.png',(67,50,40) if axel else (20,15,13),512,1.22 if axel else 1.5); TEX['cils']=alpha('eyelashes/eyelashes01/eyelashes01.png',(58,42,29) if axel else (12,10,10),512,.53 if axel else 1.2); TEX['yeux']=Image.open(D+'eyes/materials/'+('blue' if axel else 'brown')+'_eye.png').convert('RGB').resize((512,512),Image.LANCZOS)
if axel:
    # Estomper le départ des sourcils et ombrer le blanc de l’œil sous la paupière.
    sourcils=np.array(TEX['sourcils'])
    iy,ix=np.indices(sourcils.shape[:2])
    sourcils[...,3]=(sourcils[...,3]*pas(14,101,np.where(iy<256,ix,511-ix))).astype('u1')
    TEX['sourcils']=Image.fromarray(sourcils)
    bleu=np.asarray(TEX['yeux'],float)/255
    dx=ix-np.where(ix>256,362,150)
    dy=iy-np.where(ix>256,150,362)
    iris=np.hypot(dx,dy)
    occlusion=(.80+.20*pas(93,56,iris))*(.72+.28*pas(-49,-14,dy))
    couleur=(.20*bleu+.80*bleu.mean(-1,keepdims=True))**.92*occlusion[...,None]
    # Minuscule reflet diffus sur l’iris, visible aussi sous un éclairage ambiant.
    reflet=np.exp(-((dx+7)**2+(dy+9)**2)/38.)
    TEX['yeux']=im(couleur+.50*reflet[...,None])
# meches : 8 colonnes de cheveux longs (haut de l'image), 8 de poils courts (bas)
def meches():
    W,Hh=2048,2048; A=Image.new('L',(W,Hh),0); C=Image.new('RGB',(W,Hh),(48,39,32) if axel else (24,19,17)); da,dc=ImageDraw.Draw(A),ImageDraw.Draw(C); w=W//8
    for col in range(8):
        for bas in(0,1):
            y0,y1=(0,Hh*.75) if not bas else (Hh*.75+6,Hh-4); n=170 if not bas else 60
            for i in range(n):
                a=rng.normal(0,.23) if not bas else rng.uniform(-.40,.40); x0=col*w+w*(.5+np.clip(a,-.42,.42)); conv=rng.normal(0,.05)+(-.55*a if not bas else rng.normal(0,.10)); f=rng.uniform(.6,1.5)*np.pi; ph=rng.random()*6.3; am=rng.uniform(.01,.045)*w*(1 if not bas else .7); L1=rng.uniform(.5,1.) if not bas else rng.uniform(.45,1.); t=np.linspace(0,1,40); x=x0+conv*w*t**1.6+am*(np.sin(ph+f*t*2)-np.sin(ph)); x=np.clip(x,col*w+5,col*w+w-6); y=y0+(y1-y0)*t*L1; g=rng.uniform(.6,1.9); cl=tuple(int(q*g) for q in ((56,46,38) if axel else (34,27,24))); ep=rng.uniform(2.2,4.4) if not bas else rng.uniform(2.6,4.4)
                if axel:
                    # Pointes de longueurs différentes, racines progressivement visibles.
                    y=y0+(y1-y0)*(rng.uniform(0,.19)+t*(.79*L1))
                    ep*=.56
                for j in range(39): e=max(1,int(round(ep*(1-t[j]**2.2*.85)))); q=[(x[j],y[j]),(x[j+1],y[j+1])]; da.line(q,255,e); dc.line(q,cl,e+3)
    o=C.copy(); o.putalpha(A); return o.resize((1024,1024),Image.LANCZOS)
if axel: from cheveux import texture; TEX['meches']=texture(rng)
else: TEX['meches']=meches()
# ---------- objets de base
tv,tn,tt0=Z['tenue_v'],Z['tenue_n'],Z['tenue_lv'][Z['tenue_t']]; ar=np.sort(np.concatenate([tt0[:,[0,1]],tt0[:,[1,2]],tt0[:,[2,0]]]),1); ua,na=np.unique(ar,axis=0,return_counts=True); bord=cKDTree(tv[np.unique(ua[na==1])]); d,i=cKDTree(tv).query(cv); sous=(((tv[i]-cv)*tn[i]).sum(1)>-.012)&(d<.05)&(cv[:,1]<1.52); db=bord.query(cv)[0]
if axel:
    sous=(cv[:,1]<1.55)&(d<.058)&(((tv[i]-cv)*tn[i]).sum(1)>-.017)
cache=sous&(db>(.021 if axel else .028)); gd=~cache[ct].all(1); cp=cv-cn*(.006*(sous&(db>.004)))[:,None]; print('peau cachee',(~gd).sum())
if axel:
    from visage import arrondir
    peau_lisse=arrondir(cp,ct[gd],cn,cu,cw)
    piece('peau',*peau_lisse)
else:
    piece('peau',cp,ct[gd],cn,cu,cw)
for k in('tenue','chaussures','yeux','sourcils','cils'):
    v,t,n,u_,w=objet(k)
    if axel and k=='sourcils': continue   # remplacés par des poils, voir cheveux.py
    if axel and k=='cils':
        # Les cils inférieurs restent courts et discrets.
        v[:,1]+=.003*pas(1.674,1.667,v[:,1])
    if axel and k=='tenue':
        ample=pas(1.54,1.39,v[:,1])*pas(.405,.394,u_[:,1])
        v=v+n*(.011*ample)[:,None]
        v[:,1]-=.025*ample*pas(.20,.29,abs(v[:,0]))
    if k=='yeux': a_=np.asarray(Image.open(D+'eyes/materials/'+('blue' if axel else 'brown')+'_eye.png'))[...,3]; q=np.clip((u_[t].mean(1)*1024).astype(int),0,1023); t=t[a_[q[:,1],q[:,0]]>128]
    piece(k,v,t,n,u_,w)
def poids(v): d,i=ARB.query(v,k=3); q=1/(d+1e-4); q/=q.sum(1,keepdims=True); return (BW[i]*q[...,None]).sum(1)
# ---------- meches en rubans : elles poussent depuis la peau et se posent sur le crane a une hauteur choisie
# Les racines et la projection des pointes suivent la surface effectivement exportée.
crane,tt,normales_crane=peau_lisse[:3] if axel else (cv,ct,cn)
ctr=crane[tt].mean(1); tc=(ctr[:,1]>1.50)&(np.abs(ctr[:,0])<.1); tt=tt[tc]
def seme(f,nb):
    a,b,c=crane[tt[:,0]],crane[tt[:,1]],crane[tt[:,2]]; A=np.linalg.norm(np.cross(b-a,c-a),axis=1)/2; i=rng.choice(len(tt),nb*12,p=A/A.sum()); r=rng.random((nb*12,2)); r=np.where(r.sum(1,keepdims=True)>1,1-r,r); q=a[i]+(b-a)[i]*r[:,:1]+(c-a)[i]*r[:,1:]; return q[rng.random(len(q))<np.clip(f(q),0,1)][:nb]
base,base_n=(crane,normales_crane) if axel else (BV,BN)
zone=(base[:,1]>1.49)&(np.abs(base[:,0])<.11)
CB=base[zone]; CN=norme(base_n[zone]); AC=cKDTree(CB)
def surface(p): d,i=AC.query(p,k=6); q=1/(d+2e-3)**2; q/=q.sum(1,keepdims=True); n=norme((CN[i]*q[...,None]).sum(1)); b=(CB[i]*q[...,None]).sum(1); return ((p-b)*n).sum(1),n
def pousse(r,d,Lg,H,K,grav,onde,frisure,leve=.35):
    n=len(r); C=np.empty((n,K+1,3)); NN=np.empty((n,K+1,3)); C[:,0]=r; s,nn=surface(r); NN[:,0]=nn; ph=rng.random(n)*6.28; d=norme(d)
    for j in range(1,K+1):
        t=j/K; nn=NN[:,j-1]; lat=norme(np.cross(nn,d)); D=norme(d+lat*(onde*np.sin(ph+frisure*t))[:,None]+np.array([0,-1,0])*(grav*t)[:,None]); q=C[:,j-1]+D*(Lg/K)[:,None]; s,m=surface(q); but=H*pas(0,leve,t); q=q+m*np.where(s<but,but-s,(but-s)*.55)[:,None]; q=C[:,j-1]+norme(q-C[:,j-1])*(Lg/K)[:,None]; C[:,j]=q; NN[:,j]=m; d=norme(q-C[:,j-1])
    return C,NN
def rubans(C,NN,lar,court,tour=.35,bomb=.55):
    n,K=C.shape[0],C.shape[1]-1; tg=norme(np.gradient(C,axis=1)); a=rng.normal(0,tour,n)[:,None,None]; lat=norme(np.cross(NN,tg)); up=norme(np.cross(tg,lat)); lat=lat*np.cos(a)+up*np.sin(a); T=np.linspace(0,1,K+1); e=lar[:,None]*np.interp(T,[0,.25,.8,1],[.24,1,.76,.14] if axel else [.75,1,.9,.55])[None]/2; V=np.stack([C-lat*e[...,None],C+lat*e[...,None]],2); nn=np.stack([NN*bomb+up*(1-bomb)-lat*.45,NN*bomb+up*(1-bomb)+lat*.45],2); col=rng.integers(0,8,n); mir=rng.random(n)<.5; u0=np.where(mir,col+.97,col+.03)/8; u1=np.where(mir,col+.03,col+.97)/8; v=(.003+.744*T) if not court else (.757+.238*T); U=np.empty((n,K+1,2,2)); U[:,:,0,0]=u0[:,None]; U[:,:,1,0]=u1[:,None]; U[...,1]=v[None,:,None]
    b=np.arange(n)[:,None]*(K+1)*2; j=np.arange(K)[None]*2; q=b+j; F=np.stack([np.stack([q,q+2,q+1],-1),np.stack([q+1,q+2,q+3],-1)],2).reshape(-1,3); return V.reshape(-1,3),F,nn.reshape(-1,3),U.reshape(-1,2)
def pose(nom,C,NN,lar,court,**k):
    s=np.stack([surface(C[:,j])[0] for j in range(C.shape[1])],1); ok=(s.max(1)<.034)&(s.min(1)>-.006); C,NN,lar=C[ok],NN[ok],lar[ok]; V,F,n,U=rubans(C,NN,lar,court,**k); piece(nom,V,F,n,U,np.repeat(poids(C[:,0]),(C.shape[1])*2,0))
EPI=np.array([.012,1.775,.005]); XX=lambda r:np.abs(r[:,0])
def coiffe(nb,hmin,hmax,l0,l1,larg):   # courte sur la nuque et les tempes, epaisse dessus
    r=seme(lambda q:pas(-.001,.006,m_chev(q)),nb); s,n=surface(r); d=r-EPI; d[:,0]+=-.030*pas(1.70,1.75,r[:,1]); d=d-n*(d*n).sum(1)[:,None]; haut=pas(1.655,1.735,r[:,1]); av=pas(.09,.135,r[:,2])*haut; d=norme(d)+np.array([-.45,0,0])*av[:,None]+rng.normal(0,.20,d.shape); Lg=(l0+(l1-l0)*haut)*rng.uniform(.75,1.2,len(r)); H=(hmin+(hmax-hmin)*rng.random(len(r))**.8)*(.38+.62*haut)
    C,NN=pousse(r-n*.001,d+n*(.45+.35*haut)[:,None],Lg,H,7,.62+.10*(1-haut),.58*rng.uniform(.5,1.3,len(r)),rng.uniform(4,8,len(r))); pose('meches',C,NN,rng.uniform(.8,1.25,len(r))*larg,False)
if axel:
    from cheveux import coiffe_axel,sourcils_axel
    coiffe_axel(seme,surface,m_chev,piece,poids,rng)
    sourcils_axel(seme,surface,piece,poids,rng)
else:
    coiffe(1000,.002,.010,.020,.056,.017); coiffe(1000,.009,.019,.022,.064,.016); coiffe(800,.015,.025,.024,.068,.013)
def frange(nb,h0,h1,l0,l1):   # elle tombe sur le front, en vagues, vers un cote
    x=rng.uniform(-.060,.060,nb); y=1.7315-3.2*x*x+rng.uniform(-.004,.010,nb); z=np.full(nb,.17)
    for _ in range(40): s,n=surface(np.c_[x,y,z]); z=z-np.maximum(0,s)*.8
    r=np.c_[x,y,z]; s,n=surface(r); g_=rng.integers(0,26,nb); gd=np.random.default_rng(3); ga=gd.normal(0,.55,26); gl=gd.uniform(.72,1.16,26); g_=np.clip(((x+.06)/.12*26+rng.normal(0,.35,nb)).astype(int),0,25); d=np.c_[-.42+ga[g_]+rng.normal(0,.14,nb),-.35+0*x,.75-6*np.abs(x)]; C,NN=pousse(r-n*.001,norme(d)+n*.55,rng.uniform(l0,l1,nb)*(1-60*x*x)*gl[g_],rng.uniform(h0,h1,nb),8,np.full(nb,.95),.62*rng.uniform(.5,1.3,nb),rng.uniform(4,8,nb),.45); pose('meches',C,NN,rng.uniform(.010,.016,nb),False)
if not axel:
    frange(210,.003,.009,.062,.084); frange(190,.007,.015,.056,.088); frange(130,.013,.021,.050,.084)
def barbe(nb,l0,l1,h0,h1,larg):
    r=seme(lambda q:pas(-.0005,.004,m_barbe(q)),nb); s,n=surface(r); mo=(r[:,1]>1.5835)&(r[:,2]>.135)&(XX(r)<.036); bas=pas(1.60,1.545,r[:,1]); d=np.where(mo[:,None],np.c_[np.sign(r[:,0])*(.35+22*XX(r)),-.85+0*bas,.15+0*bas],np.c_[-.10*np.sign(r[:,0]),-1+0*bas,.35*bas+.1]); d=norme(d)+rng.normal(0,.22,d.shape); Lg=(l0+(l1-l0)*bas)*rng.uniform(.7,1.2,len(r)); Lg=np.where(mo,.0140*rng.uniform(.8,1.15,len(r)),Lg); H=np.where(mo,.0048,h0+(h1-h0)*bas)*rng.uniform(.5,1.2,len(r))
    C,NN=pousse(r-n*.0006,norme(d-n*(d*n).sum(1)[:,None])+n*.5,Lg,H,3,np.full(len(r),.10),.18*rng.uniform(.3,1.2,len(r)),rng.uniform(2,5,len(r)),.7); pose('poils',C,NN,rng.uniform(.8,1.25,len(r))*larg,True,tour=.5)
if profil['barbe']:
    barbe(2300,.0080,.0150,.0022,.0070,.0090); barbe(1500,.0085,.0190,.0040,.0115,.0080)
# ---------- lunettes rondes, chaine
def boyau(C,a_,b_,ref,ferme=False,S_=10,puiss=.6):
    C=np.array(C); tg=norme(np.roll(C,-1,0)-np.roll(C,1,0)) if ferme else norme(np.gradient(C,axis=0)); l=norme(np.cross(tg,np.broadcast_to(np.array(ref,'f8'),C.shape))); m=np.cross(l,tg); a=np.arange(S_)/S_*2*np.pi; g=lambda x:np.sign(x)*np.abs(x)**puiss; a_=np.broadcast_to(a_,len(C)); b_=np.broadcast_to(b_,len(C)); V=C[:,None]+(g(np.cos(a))[None,:,None]*l[:,None]*a_[:,None,None]+g(np.sin(a))[None,:,None]*m[:,None]*b_[:,None,None]); n=np.cos(a)[None,:,None]*l[:,None]+np.sin(a)[None,:,None]*m[:,None]; k=len(C); j=np.arange(k if ferme else k-1)[:,None]; s=np.arange(S_)[None]; A=j*S_+s; B=j*S_+(s+1)%S_; E=(j+1)%k*S_+s; G=(j+1)%k*S_+(s+1)%S_; F=np.stack([np.stack([A,E,B],-1),np.stack([B,E,G],-1)],2).reshape(-1,3); V=V.reshape(-1,3); n=n.reshape(-1,3); x=V[F]; fl=(np.cross(x[:,1]-x[:,0],x[:,2]-x[:,0])*n[F[:,0]]).sum(1)<0; F[fl]=F[fl][:,::-1]; return V,F,n
plat=lambda mat,V,F,n,uv=None:piece(mat,V,F,n,np.zeros((len(V),2)) if uv is None else uv,poids(V))
if profil['lunettes']:
    OX,OY=.0322,1.6475; a=np.linspace(0,2*np.pi,64,endpoint=False); g=lambda x,q:np.sign(x)*np.abs(x)**q; ex=g(np.cos(a),.86)*.0243; ey=g(np.sin(a),.84)*.0218; ex=ex*(1+.07*ey/.0218); cou=lambda x,y:.1680-3.6*x*x-.10*(1.66-y)
    for sg in(1,-1):
        bx,by=OX+ex,OY+ey; V,F,n=boyau(np.c_[bx*sg,by,cou(bx,by)],.0021,.0024,(0,0,1),True); plat('monture',V,F,n); rs=np.linspace(0,1,8)[1:]; pt=np.r_[[[OX*sg,OY,cou(OX,OY)+.0012]],np.concatenate([np.c_[(OX+ex*q)*sg,OY+ey*q,cou(OX+ex*q,OY+ey*q)+.0012*(1-q*q)] for q in rs])]; j=np.arange(64); F=[np.c_[0*j,1+j,1+(j+1)%64]]
        for q in range(6): A,B=1+q*64+j,1+q*64+(j+1)%64; F+=[np.c_[A,A+64,B],np.c_[B,A+64,B+64]]
        F=np.concatenate(F); F=F if sg>0 else F[:,::-1]; n=norme(np.c_[7.2*np.abs(pt[:,0])*sg+(pt[:,0]-OX*sg)*5,(pt[:,1]-OY)*6-.1,np.ones(len(pt))]); plat('verres',pt,F,n,np.c_[.5+0*pt[:,0],np.clip(.5-(pt[:,1]-OY)/.05,0,1)])
        s=np.linspace(0,1,18); zb=cou(.0585,1.657)-.001; br=np.c_[(.0585+.0225*np.sin(np.minimum(s*2.2,1.57)))*sg,1.6585-.003*s-.024*pas(.80,1.,s),zb+(.040-zb)*s]; V,F,n=boyau(br,I(s,[0,.12,.8,1],[.0036,.0028,.0024,.002]),I(s,[0,.1,1],[.0022,.0015,.0013]),(1,0,0)); plat('monture',V,F,n)
    s=np.linspace(-1,1,15); V,F,n=boyau(np.c_[s*.0080,1.6535+.0030*(1-s*s),cou(.008*s,1.655)+.0012*(1-s*s)],.0019,.0022,(0,0,1)); plat('monture',V,F,n)
    grad=np.linspace(0,1,64)[:,None,None]*np.ones((1,8,1)); vx=lin(np.array([20,32,46])/255.)*(1-pas(.15,.95,grad))+lin(np.array([98,128,150])/255.)*pas(.15,.95,grad); al=.99-.10*pas(.2,1,grad); TEX['verres']=im(np.concatenate([srgb(vx),al],-1))
if profil['chaine']:
    q_=(BV[:,1]>1.40)&(BV[:,1]<1.56)&(np.abs(BV[:,0])<.10); NV=BV[q_]; NN_=BN[q_]; AT=cKDTree(NV)
    m_=260; A=np.linspace(0,2*np.pi,m_,endpoint=False); C=np.c_[np.sin(A)*.12,1.516-.030*(1+np.cos(A))/2,.028+np.cos(A)*.12]; cx=np.array([0,0,.028])
    for _ in range(120): d,i=AT.query(C); s=((C-NV[i])*NN_[i]).sum(1)-.0010; dr=C-np.c_[0*A,C[:,1],0*A+.028]; C=C-norme(dr)*np.clip(s,-.002,.004)[:,None]*.5
    C[:,[0,2]]=np.stack([np.convolve(np.r_[C[-6:,q],C[:,q],C[:6,q]],np.ones(13)/13,'valid') for q in(0,2)],1); e=.00115*(1+.35*np.sin(np.arange(m_)*np.pi*.5)); V,F,n=boyau(C,e,e*.8,(0,1,0),True,6,1.); plat('or',V,F,n)
if axel:
    from visage import remodele
    P=[(m_,*remodele(v,t,n),u_,w) for m_,v,t,n,u_,w in P]
# ---------- squelette Mixamo : orientations du fichier d'origine, articulations du corps
def anim(f): return dict(np.load(f))
R0=anim(S+'anim_running.npz'); NO=[str(x) for x in R0['noms']]; PA=R0['parents']; X=[str(x) for x in Z['noms']]; PT=R0['P0']; RT=R0['R0']; IX={n[10:]:i for i,n in enumerate(NO)}; pA=np.zeros_like(PT)
for i,n in enumerate(NO): pA[i]=Z['tetes'][X.index(n)] if n in X else Z['bouts'][X.index(NO[PA[i]])]
def aligne(a,b,a2=None,b2=None):   # rotation qui amene la direction a sur b (et a2 vers b2)
    def base(u,v): u=norme(u); v=norme(v-u*(u@v)); return np.stack([u,v,np.cross(u,v)],1)
    if a2 is None: a,b=norme(a),norme(b); v=np.cross(a,b); c=a@b; q=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+q+q@q/(1+c)
    return base(b,b2)@base(a,a2).T
AL=[np.eye(3)]*len(NO); dep=lambda P,a,b:P[IX[b]]-P[IX[a]]
for c in('Left','Right'):
    pa,pt=(lambda a,b:dep(pA,c+a,c+b)),(lambda a,b:dep(PT,c+a,c+b)); q=lambda a,b,A=None,B=None:aligne(pa(a,b),pt(a,b),None if A is None else pa(A,B),None if A is None else pt(A,B)); av=np.array([0,0,1.])
    AL[IX[c+'Shoulder']]=q('Shoulder','Arm'); coude=np.cross(pa('Arm','ForeArm'),pa('ForeArm','Hand')); AL[IX[c+'Hand']]=q('Hand','HandMiddle1','HandPinky1','HandIndex1'); hh=AL[IX[c+'Hand']]
    AL[IX[c+'Arm']]=q('Arm','ForeArm'); AL[IX[c+'ForeArm']]=aligne(pa('ForeArm','Hand'),pt('ForeArm','Hand'),pa('HandPinky1','HandIndex1'),pt('HandPinky1','HandIndex1'))
    for d in('Thumb','Index','Middle','Ring','Pinky'):
        for k in(1,2,3): a_,b_=pa(f'Hand{d}{k}',f'Hand{d}{k+1}'),pt(f'Hand{d}{k}',f'Hand{d}{k+1}'); AL[IX[f'{c}Hand{d}{k}']]=aligne(hh@a_,b_)@hh
        AL[IX[f'{c}Hand{d}4']]=AL[IX[f'{c}Hand{d}3']]
    AL[IX[c+'UpLeg']]=q('UpLeg','Leg'); AL[IX[c+'Leg']]=q('Leg','Foot'); a_,b_=pa('Foot','ToeBase'),pt('Foot','ToeBase'); f=aligne(a_*[1,0,1],b_*[1,0,1]); AL[IX[c+'Foot']]=AL[IX[c+'ToeBase']]=AL[IX[c+'Toe_End']]=f
RB=np.array([AL[i].T@RT[i] for i in range(len(NO))]); LOC=np.array([RB[PA[i]].T@(pA[i]-pA[PA[i]]) if PA[i]>=0 else pA[i] for i in range(len(NO))])
def quat(M):
    M=np.asarray(M); o=np.empty(M.shape[:-2]+(4,)); m=M.reshape(-1,3,3); r=np.empty((len(m),4))
    for i,a in enumerate(m):
        t=np.trace(a); j=int(np.argmax([a[0,0],a[1,1],a[2,2],t]))
        if j==3: q=[a[2,1]-a[1,2],a[0,2]-a[2,0],a[1,0]-a[0,1],1+t]
        else: k,l=(j+1)%3,(j+2)%3; q=[0]*4; q[j]=1+2*a[j,j]-t; q[k]=a[k,j]+a[j,k]; q[l]=a[l,j]+a[j,l]; q[3]=a[l,k]-a[k,l]
        r[i]=np.array(q)/np.linalg.norm(q)
    return r.reshape(o.shape)
ECH=(pA[IX['Hips']][1]-pA[IX['LeftFoot']][1])/(PT[IX['Hips']][1]-PT[IX['LeftFoot']][1])
def FK(PP,R,c):   # avant du pied dans le repere du fichier
    p=PP[:,0]; ch=[IX[c+x] for x in('UpLeg','Leg','Foot','ToeBase')]
    for i in ch: p=p+np.einsum('fij,j->fi',R[:,PA[i]],RT[PA[i]].T@(PT[i]-PT[PA[i]]))
    return p
def contact(nom,Q,H,temps,info):
    from scipy.spatial.transform import Rotation,Slerp
    # Intercaler des poses pour contrôler les appuis entre les clés Mixamo.
    if nom!='repos':
        t=np.linspace(0,temps[-1],4*(len(temps)-1)+1)
        H=np.stack([np.interp(t,temps,col) for col in H.T],axis=1)
        Q=np.stack([Slerp(temps,Rotation.from_quat(q))(t).as_quat() for q in Q.transpose(1,0,2)],axis=1)
        temps=t
    R=Rotation.from_quat(Q.reshape(-1,4)).as_matrix().reshape(len(Q),len(NO),3,3)
    for i in range(1,len(NO)):
        R[:,i]=R[:,PA[i]]@R[:,i]

    # Reconstituer la hauteur des semelles avec les poids du nouveau corps.
    v,w=Z['chaussures_v'],Z['chaussures_w']
    w=w/w.sum(1,keepdims=True)
    positions=[H]
    for i in range(1,len(NO)):
        positions.append(positions[PA[i]]+R[:,PA[i]]@LOC[i])
    y=np.zeros((len(H),len(v)))
    z=np.zeros_like(y)
    for j in np.flatnonzero(w.max(0)>0):
        i=NO.index(X[j])
        y+=(positions[i][:,1,None]+R[:,i,1]@RB[i].T@(v-pA[i]).T)*w[:,j]
        z+=(positions[i][:,2,None]+R[:,i,2]@RB[i].T@(v-pA[i]).T)*w[:,j]
    bas=y.min(1)
    # Conserver les phases de suspension de la course et du saut.
    decalage=bas if nom in ('marche','repos') else bas*pas(.038,.013,bas)
    H[:,1]-=decalage
    bas-=decalage

    if 'cycle' in info:
        # Suivre le même point de contact sur deux images consécutives.
        i=np.arange(len(H)-1)
        j=np.argmin(y[:-1]+y[1:],axis=1)
        appui=pas(.026,.012,np.maximum(bas[:-1],bas[1:]))
        pas_z=z[i,j]-z[i+1,j]
        vitesse=np.sum(appui*pas_z)/np.sum(appui*np.diff(temps))
        cycle=round(vitesse*temps[-1],3)
        info.update(cycle=cycle,allure=round(cycle/temps[-1],3))
        correction=np.cumsum(appui*(pas_z-np.diff(temps)*vitesse))
        H[1:,2]+=correction-correction[-1]*temps[1:]/temps[-1]
    return temps,Q,H

def clip(nom,f,a=0,b=None):
    q=anim(f); R=q['R'][a:b]; loc=np.stack([np.einsum('fji,fjk->fik',R[:,PA[i]],R[:,i]) if PA[i]>=0 else R[:,i] for i in range(len(NO))],1); Q=quat(loc)
    for i in range(1,len(Q)): s=(Q[i]*Q[i-1]).sum(-1)<0; Q[i][s]*=-1
    fin=(len(Q)-1)/float(q['fps']); PP=q['P'][a:b].copy(); info={}
    if nom in('marche','course'):   # allure reelle : vitesse du pied pose ; depart du cycle : pose du pied gauche
        der=PP[-1,0,2]-PP[0,0,2]; ti=np.linspace(0,1,len(Q)); PP[...,2]-=der*ti[:,None]
        def pied(c): return FK(PP,R,c)
        g,d=pied('Left'),pied('Right'); vit=[]
        for x in(g,d): y=x[:-1,1]; bas=y<y.min()+.018; w=-np.gradient(np.r_[x[-2:-1,2],x[:-1,2],x[1:2,2]])[1:-1]*float(q['fps']); vit.append(np.median(w[bas&(w>0)]))
        v=abs(der)/fin if abs(der)>.3 else float(np.mean(vit))*ECH; k=int(np.argmax(g[:-1,2])); n_=len(Q)-1; o=[(k+j)%n_ for j in range(n_)]+[k%n_]; Q=Q[o]; PP=PP[o]; info={'allure':round(v,3),'cycle':round(v*fin,3)}
        for i in range(1,len(Q)): s=(Q[i]*Q[i-1]).sum(-1)<0; Q[i][s]*=-1
    h=PP[:,0]; sol=PT[IX['LeftFoot']][1]; H=np.c_[h[:,0]*ECH,(h[:,1]-sol)*ECH+pA[IX['LeftFoot']][1],h[:,2]*ECH]; H[:,1]+=.023
    temps=np.arange(len(Q))/float(q['fps'])
    if axel: temps,Q,H=contact(nom,Q,H,temps,info)
    print(nom,info); return nom,temps,Q,H,info
CL=[clip('course',S+'anim_running.npz')]
for nom,f in(('marche','walking'),('saut','-'),('repos','idle')):
    q=S+f'anim_{f}.npz'; CL.append(clip(nom,q if os.path.exists(q) else S+f'anim_secours_{nom}.npz'))
# ---------- GLB
MAT={'peau':dict(t='peau',n='peau_n',r=.56),'tenue':dict(t='tenue',n='tenue_n',r=.88),'chaussures':dict(t='chaussures',r=.62),'yeux':dict(t='yeux',r=.10),'sourcils':dict(t='sourcils',r=.7,a='BLEND'),'cils':dict(t='cils',r=.7,a='BLEND'),'meches':dict(t='meches',r=.46,a='MASK',s=.42),'poils':dict(t='meches',r=.8,a='MASK',s=.10),'monture':dict(c=lin(np.array([22,21,23])/255.),r=.24),'verres':dict(t='verres',r=.04,m=.25,a='BLEND'),'or':dict(c=lin(np.array([226,176,84])/255.),r=.24,m=1.)}
if axel:
    MAT['peau'].update(r=.68,s=.58)
    MAT['meches'].update(r=.55,s=.42); MAT['poils'].update(r=.8,s=.15,a='BLEND')
B=bytearray(); BVs=[];ACs=[];IM=[];TX=[]
def vue(d,cible=None): B.extend(b'\0'*(-len(B)%4)); BVs.append({'buffer':0,'byteOffset':len(B),'byteLength':len(d),**({'target':cible} if cible else {})}); B.extend(d); return len(BVs)-1
def ac(x,ty,c,cible=None,nrm=False,mm=False): ACs.append({'bufferView':vue(x.tobytes(),cible),'componentType':c,'count':x.size if ty=='SCALAR' else len(x),'type':ty,**({'normalized':True} if nrm else {}),**({'min':np.atleast_1d(x.min(0)).tolist(),'max':np.atleast_1d(x.max(0)).tolist()} if mm else {})}); return len(ACs)-1
def tex(k):
    for i,q in enumerate(IM):
        if q['name']==k: return i
    f=io.BytesIO(); TEX[k].save(f,'WEBP',quality=90,method=5,exact=True); IM.append({'name':k,'mimeType':'image/webp','bufferView':vue(f.getvalue())}); TX.append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(IM)-1}}}); return len(IM)-1
nodes=[{'name':n,'translation':LOC[i].round(6).tolist(),'rotation':quat(RB[PA[i]].T@RB[i] if PA[i]>=0 else RB[i]).round(7).tolist()} for i,n in enumerate(NO)]
for i in range(len(NO)):
    k=[j for j in range(len(NO)) if PA[j]==i]
    if k: nodes[i]['children']=k
IB=np.zeros((len(NO),4,4),'<f4')
for i in range(len(NO)): M4=np.eye(4); M4[:3,:3]=RB[i]; M4[:3,3]=pA[i]; IB[i]=np.linalg.inv(M4).T
mats=[];mes=[];tot={}; ORD=[NO.index(n) for n in X]
for m,o in MAT.items():
    q=[p for p in P if p[0]==m and len(p[2])]
    if not q: continue
    of=np.cumsum([0]+[len(p[1]) for p in q]); v,t,n,uv,w=[np.concatenate(x) for x in([p[1] for p in q],[p[2]+a for p,a in zip(q,of)],[p[3] for p in q],[p[4] for p in q],[p[5] for p in q])]; j=np.argsort(-w,1)[:,:4]; g=np.take_along_axis(w,j,1); g/=g.sum(1,keepdims=True); g8=np.round(g*255).astype(int); g8[:,0]+=255-g8.sum(1); j=np.where(g8>0,np.array(ORD)[j],0); assert np.isfinite(v).all() and np.isfinite(n).all(),m
    pb={'metallicFactor':o.get('m',0.),'roughnessFactor':o['r'],**({'baseColorTexture':{'index':tex(o['t'])}} if 't' in o else {'baseColorFactor':[*map(float,o['c']),1]})}; mats.append({'name':m,'pbrMetallicRoughness':pb,**({'normalTexture':{'index':tex(o['n'])}} if 'n' in o else {}),**({'alphaMode':o['a']} if 'a' in o else {}),**({'extensions':{'KHR_materials_specular':{'specularFactor':o['s']}}} if 's' in o else {}),**({'alphaCutoff':.35} if o.get('a')=='MASK' else {}),'doubleSided':m in('meches','poils','verres','sourcils','cils','tenue')})
    mes.append({'name':m,'primitives':[{'attributes':{'POSITION':ac(v.astype('<f4'),'VEC3',5126,34962,mm=True),'NORMAL':ac(n.astype('<f4'),'VEC3',5126,34962),'TEXCOORD_0':ac(uv.astype('<f4'),'VEC2',5126,34962),'JOINTS_0':ac(j.astype('u1'),'VEC4',5121,34962),'WEIGHTS_0':ac(g8.astype('u1'),'VEC4',5121,34962,True)},'indices':ac(t.astype('<u4').ravel(),'SCALAR',5125,34963),'material':len(mats)-1}]}); nodes.append({'name':m,'mesh':len(mes)-1,'skin':0}); tot[m]=len(t)
an=[]
for nom,ti,Q,H,info in CL:
    e=ac(ti.astype('<f4'),'SCALAR',5126,mm=True); sm=[];ch=[]
    for i in range(len(NO)):
        if NO[i][-1]=='4' or 'End' in NO[i]: continue
        sm.append({'input':e,'output':ac(Q[:,i].astype('<f4'),'VEC4',5126),'interpolation':'LINEAR'}); ch.append({'sampler':len(sm)-1,'target':{'node':i,'path':'rotation'}})
    sm.append({'input':e,'output':ac(H.astype('<f4'),'VEC3',5126),'interpolation':'LINEAR'}); ch.append({'sampler':len(sm)-1,'target':{'node':0,'path':'translation'}}); an.append({'name':nom,'samplers':sm,'channels':ch,'extras':info})
sk={'joints':list(range(len(NO))),'inverseBindMatrices':ac(IB.reshape(-1,16),'MAT4',5126),'skeleton':0}; B.extend(b'\0'*(-len(B)%4))
J=json.dumps({'asset':{'version':'2.0','generator':'Monaco 3D'},'extensionsUsed':['EXT_texture_webp','KHR_materials_specular'],'extensionsRequired':['EXT_texture_webp'],'scene':0,'scenes':[{'nodes':[0,*range(len(NO),len(nodes))]}],'nodes':nodes,'meshes':mes,'skins':[sk],'materials':mats,'images':IM,'textures':TX,'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}],'animations':an,'accessors':ACs,'bufferViews':BVs,'buffers':[{'byteLength':len(B)}]},separators=(',',':')).encode(); J+=b' '*(-len(J)%4)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B)); print(os.path.getsize(OUT),'octets',sum(tot.values()),'triangles',tot,'clips',[(c[0],round(float(c[1][-1]),2)) for c in CL])
