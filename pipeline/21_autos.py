"""Abarth 500 (2014), Cupra Born (2022), Volkswagen Polo Plus (2021) et Porsche 911 GT3 Touring (992, 2022) conduites : regroupe chaque modele par organe mobile et par matiere, isole les feux, allege.
   python 21_autos.py abarth 2014_abarth_500_1.4_16v.glb   ->  app/modeles/abarth_500.glb   (Ddiaz Design, CC BY-NC-SA 4.0)
   python 21_autos.py born   2022-2024_cupra_born.glb      ->  app/modeles/cupra_born.glb   (BloxBloger, CC BY-NC 4.0)
   python 21_autos.py polo   2021_volkswagen_polo_plus.glb           ->  app/modeles/polo_plus.glb     (Ddiaz Design, CC BY-NC-SA 4.0)
   python 21_autos.py porsche 2022_porsche_911_gt3_touring_992.glb   ->  app/modeles/porsche_992.glb   (Ddiaz Design, CC BY-NC-SA 4.0)
   Repere de sortie : metres, avant = +z, gauche = +x, sol = 0, origine entre les essieux. Noeuds nommes « organe|matiere » :
   caisse, volant, r0..r3 (roues : 0 avant droite, 1 avant gauche, 2 arriere droite, 3 arriere gauche), e0..e3 (etriers)."""
import sys,io,json,struct,os,subprocess,tempfile,numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
ICI=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(ICI,'outils')); from lit_glb import lire
np.seterr(all='ignore')
AUTO,SRC=sys.argv[1:3]
# fichier, auteur, longueur, sol, recalage en z (origine entre les essieux), moyeux avant et arriere (x, y, z), textures gardees
DD='Ddiaz Design, CC BY-NC-SA 4.0'
FIC,AUTEUR,LONG,DY,DZ,MOYEUX,TEXTURE={
 'abarth':('abarth_500.glb',DD,3.657,.0215,.095,((.695,.2965,1.15),(.695,.2965,-1.15)),True),
 'born':('cupra_born.glb','BloxBloger, CC BY-NC 4.0',4.322,.0005,.015,((.75,.3645,1.38),(.75,.3645,-1.38)),False),
 'polo':('polo_plus.glb',DD,4.053,-.0152,.055,((.745,.305,1.28),(.745,.305,-1.28)),True),
 'porsche':('porsche_992.glb',DD,4.573,.0015,-.014,((.79,.348,1.227),(.7725,.3655,-1.227)),True)}[AUTO]
ab=AUTO=='abarth'; OUT=os.path.join(ICI,'..','app','modeles',FIC)
j,R,img=lire(SRC); A=np.concatenate([r['v'] for r in R]); lo,hi=A.min(0),A.max(0); K=LONG/(hi[2]-lo[2]); ORI=np.array([(lo[0]+hi[0])/2,-DY/K,(lo[2]+hi[2])/2-DZ/K])
O={}; SM={}        # (organe, matiere) -> morceaux ; matiere de sortie -> matiere d'origine
def comps(v,t):
    _,w=np.unique(v.round(4),axis=0,return_inverse=True); q=w.ravel()[t]; n=q.max()+1
    return connected_components(coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),(n,n)),False)[1][q[:,0]]
def roue(c): return int(c[0]>0)+2*int(c[2]<0)
def moyeu(i): x,y,z=MOYEUX[i>>1]; return np.array([x*(1 if i&1 else -1),y,z])
VOL=[]
def pose(o,m,r,t):
    if not len(t): return
    if o=='volant': VOL.append(r['v'][t].reshape(-1,3))
    O.setdefault((o,m),[]).append((r['v'],r['nn'],r['uv'],t)); SM.setdefault(m,r['m'])
def texture(i):
    b=j['materials'][i].get('pbrMetallicRoughness',{}).get('baseColorTexture'); return np.array(Image.open(io.BytesIO(img(j['textures'][b['index']]['source']))).convert('RGB')).astype(int) if b else None
COUL={}
def couleur(r,t):
    T=COUL.setdefault(r['m'],texture(r['m'])); u=(r['uv'][t].mean(1)%1*[T.shape[1]-1,T.shape[0]-1]).astype(int); return T[u[:,1],u[:,0]]
def transparent(r,t):
    b=j['materials'][r['m']]['pbrMetallicRoughness']['baseColorTexture']; T=COUL.setdefault(('a',r['m']),np.array(Image.open(io.BytesIO(img(j['textures'][b['index']]['source']))).convert('RGBA'))[...,3]); u=r['uv'][t]; u=np.concatenate([u,u.mean(1)[:,None]],1)%1; u=(u*[T.shape[1]-1,T.shape[0]-1]).astype(int); return T[u[...,1],u[...,0]].min(1)<200
def abarth(r,m,t,n):
    v=r['v']; C=v[t].mean(1); G=lambda x:'G' if x>0 else 'D'
    if 'EngineA' in m or 'ManufacturerPlate' in m: return
    if 'Wheel' in n: return pose('r%d'%roue(C.mean(0)),'jante',r,t)
    if 'Calliper' in m or m=='phong5': return pose('e%d'%roue(C.mean(0)),'etrier',r,t)
    l=comps(v,t)
    for k in range(l.max()+1):
        s=t[l==k]; p=v[s].reshape(-1,3); a,b=p.min(0),p.max(0); c=(a+b)/2; g=G(c[0]); x=abs(c[0]); d=b-a
        if 'Paint_Material1' in m: M='body'
        elif m=='red_paint': M='bande'
        elif 'Window' in m: M='vitre'
        elif m=='glass_light': M='verre_feu'
        elif m=='orange_glass': M='verre_orange'
        elif m=='red_glass': M='verre_rouge'
        elif 'LightA' in m:
            if c[2]>1.4+DZ and c[1]>.56:                                                   # optique ronde du haut : clignotant sous la paupiere, croisement au centre
                if len(s)>500: o_=couleur(r,s); f=o_[:,0]>1.5*o_[:,2]; pose('caisse','clig'+g,r,s[f]); pose('caisse','bol',r,s[~f]); continue
                M='clig'+g if a[1]>.7+DY-.01 and x<.6 else 'projo' if x<.56 and c[1]<.69 else 'bol'
            elif c[2]>1.4+DZ and c[1]>.42 and x>.5: M='jour'+g                             # optique du bas : feux de jour et de position
            elif abs(c[0])<.02 and c[1]>1.2: M='feu'                                       # troisieme feu stop
            elif c[2]<-1.3 and c[1]>.6 and x>.4:
                if x>.6 or len(s)>640: 
                    o_=couleur(r,s); w=v[s].mean(1); f=(o_[:,0]>1.5*o_[:,2]); q=(~f)&(w[:,1]<.735+DY)&(np.abs(w[:,0])<.562)
                    if len(s)>640: pose('caisse','clig'+g,r,s[f]); pose('caisse','recul',r,s[q]); pose('caisse','lampe',r,s[~f&~q]); continue
                M='feu' if x>.57 else 'lampe'
            elif abs(c[2]-.833-DZ)<.05 and x>.7: M='clig'+g                                # repetiteur d'aile
            else: M='lampe'
        elif 'Coloured' in m:
            if len(s)>400 and d[0]<.36 and c[2]>1.7+DZ and c[1]<.42: continue              # support de plaque americain
            if len(s)<80 and x<.17 and c[2]>1.8+DZ-.02 and c[1]<.35: continue              # ses vis
            M='miroir' if len(s) in (28,30) and (c[1]>.9) else 'chromes' if couleur(r,s).mean()>150 else 'plastique'
        else: M={'BadgeA':'badges','Grille1A':'grille1','Grille2A':'grille2','Grille3A':'grille3','InteriorColourZone':'cuir_rouge','Base_':'fond','InteriorTillingColour':'surpique_rouge','InteriorTillingA':'surpique','InteriorA':'salon'}[next(q for q in('BadgeA','Grille1A','Grille2A','Grille3A','InteriorColourZone','Base_','InteriorTillingColour','InteriorTillingA','InteriorA') if q in m)]
        o='caisse'
        if M=='salon' and len(s)!=4 and a[0]>.215 and b[0]<.445 and a[1]>.82 and b[1]<1.0 and a[2]>.60 and b[2]<.70: continue      # compteur fige : redessine en direct (autos.js)
        if M=='salon' and abs(c[0]-.4665)<.02 and abs(c[1]-.9055)<.02 and a[2]>.53 and b[2]<.565: continue                    # manometre de turbo, idem
        if M in('salon','surpique','surpique_rouge','cuir_rouge') and a[2]>.17+DZ and b[2]<.40+DZ and a[0]>.13 and b[0]<.54 and a[1]>.70 and b[1]<1.10 and c[2]<.33+DZ: o='volant'
        if M=='salon':                                                                     # pictogrammes : triangles ou la texture est transparente
            f=transparent(r,s); pose(o,'decal',r,s[f]); s=s[~f]
        pose(o,M,r,s)
def born(r,m,t,n):
    v=r['v']; l=comps(v,t); G=lambda x:'G' if x>0 else 'D'; N=len(t); bb=v[t].reshape(-1,3); obj=bb.min(0)
    hab=N==24445
    for k in range(l.max()+1):
        s=t[l==k]; p=v[s].reshape(-1,3); a,b=p.min(0),p.max(0); c=(a+b)/2; g=G(c[0]); i=roue(c); h=moyeu(i); ray=np.hypot(p[:,1]-h[1],p[:,2]-h[2]).max()
        if abs(c[0])>.6 and ray<.378:
            if m in('brake','chrome') or N==5664: pose('e%d'%i,'etrier' if m=='brake' else 'metal',r,s)
            else: pose('r%d'%i,'pneu' if m=='toyo' and ray>.33 else 'cuivre' if m=='logo' else 'disque' if m=='04___Default' or N==45312 else 'jante',r,s)
            continue
        if m=='04___Default': continue                                                     # plaques du modele
        if m=='body': M='body'
        elif m=='wire_115115115': M='miroir'
        elif m=='glasss': M='verre_feu' if abs(c[2])>1.55 and b[1]<1.02 and abs(c[0])>.2 else 'vitre'
        elif m=='GlassRed': M='verre_rouge'
        elif m=='Red_Light': M='feu'
        elif m=='white_Light223': M='jour'+g
        elif m=='material': M='reflecteur' if N==1408 else 'feu' if N==576 else 'clig'+g
        elif m=='chrome': M='projo' if N==9560 else 'lampe' if N==16192 else 'chromes'
        elif m=='logo': M='cuivre'
        elif m=='refl_black': M='laque'
        else: M='siege' if hab and c[2]<.1 and c[1]>.3 and len(s)>200 else 'salon' if hab or (abs(c[0])<.72 and .3<c[1]<1.45 and -1.3<c[2]<1.0 and np.abs(p[:,0]).max()<.78) else 'plastique'
        o='volant' if hab and a[0]>.15 and b[0]<.49 and a[1]>.8 and b[2]<.5+DZ else 'caisse'
        pose(o,M,r,s)
def coupe(r,s,axe,val):
    """Partage les triangles le long de la ligne de texture u ou v = val : la limite d'un feu devient une vraie arete."""
    A=[np.asarray(r['v'],float),r['nn'],np.asarray(r['uv'],float)]; N=[[],[],[]]; T=[]; n=len(A[0])
    for t in s:
        d=A[2][t][:,axe]-val
        if (d>=0).all() or (d<=0).all(): T.append(t); continue
        k=next(k for k in range(3) if (d[k]>0)!=(d[k-1]>0) and (d[k]>0)!=(d[k-2]>0)); a,b,c=t[k],t[(k+1)%3],t[(k+2)%3]; I=[]
        for q,e in((b,d[(k+1)%3]),(c,d[(k+2)%3])):
            w=d[k]/(d[k]-e); [N[i].append(A[i][a]*(1-w)+A[i][q]*w) for i in range(3)]; I.append(n+len(N[0])-1)
        T+=[[a,I[0],I[1]],[I[0],b,c],[I[0],c,I[1]]]
    return {**r,**dict(zip(('v','nn','uv'),[np.concatenate([x,np.array(y)]) if y else x for x,y in zip(A,N)]))},np.array(T)
def polo(r,m,t,n):
    v=r['v']; G=lambda x:'G' if x>0 else 'D'; q=n.split('_')[0]+'_'+n.split('_')[1]
    if 'Warm_box' in n or q in('06_inner','83_phone') or 'map_c_1_inner' in n: return           # glaciere du coffre, support de telephone, ecran fige
    l=comps(v,t)
    for k in range(l.max()+1):
        s=t[l==k]; p=v[s].reshape(-1,3); a,b=p.min(0),p.max(0); c=(a+b)/2; g=G(c[0]); o='caisse'
        if '_tire_' in n or '_hub_' in n: pose('r%d'%roue(c),'pneu' if '_tire_' in n else 'logo_roue' if m=='tyre' else 'jante_alu' if '5_hub_metal' in n or '6_hub_metal' in n else 'jante',r,s); continue
        if m=='breaks': pose(*('e%d'%roue(c),'etrier') if len(s)>300 else ('r%d'%roue(c),'disque'),r,s); continue
        if m=='BAD_L':
            if len(s) in(40,28): continue                                                  # plaques publicitaires du modele
            U=lambda r,s:r['uv'][s].mean(1)%1*1024
            if len(s)==597:                                                                # feu arriere : la bande claire du bas porte le clignotant (dehors) et le recul (dedans)
                for x,w in((1,426),(1,461),(0,567),(0,765),(0,888)): r2,s=coupe(r if x==1 and w==426 else r2,s,x,w/1024)
                u=U(r2,s); f=(u[:,1]>426)&(u[:,1]<461)&(u[:,0]>567)&(u[:,0]<888); h=u[:,0]<765; pose(o,'clig'+g,r2,s[f&h]); pose(o,'recul',r2,s[f&~h]); pose(o,'feu',r2,s[~f]); continue
            if len(s)==33:                                                                 # antibrouillard : cinq diodes de jour sur le cote
                r2,s=coupe(r,s,0,866/1024); f=U(r2,s)[:,0]>866; pose(o,'jour'+g,r2,s[f]); pose(o,'optique',r2,s[~f]); continue
            M={184:'feu',180:'projo',136:'bol',63:'clig'+g}.get(len(s),'calandre')
        elif m=='inner_car':
            M='salon'
            if a[0]>.14 and b[0]<.535 and a[1]>.725 and b[1]<1.07 and a[2]>.2+DZ and b[2]<.40+DZ and c[1]>.785: o='volant'
        elif m=='Default_OBJ.012': M='verre_feu' if c[2]>1.5 and c[1]<.8 else 'vitre'
        else: M={'carpaint_C1':'body','car_paint_c2':'laque','plaslic_SH':'laque','plastic':'plastique','black_glass':'toit','tapete':'tapis','chrome':'chromes','mirror':'miroir','chairs':'siege','inner_door':'porte','inner_door_2':'porte_ar','chassis':'fond'}[m]
        if '_trunk_' in n and len(t)>30000: M='logo_noir' if M=='plastique' else 'logo'
        pose(o,M,r,s)
def porsche(r,m,t,n):
    v=r['v']; C=v[t].mean(1); G=lambda x:'G' if x>0 else 'D'; m=m.split('_2022')[-1].strip('_')
    if 'LicensePlate' in m or 'ManufacturerPlate' in m or 'WindowInside' in n: return
    if 'Wheel' in m:
        i=roue(C.mean(0)); h=moyeu(i); ra=np.hypot(C[:,1]-h[1],C[:,2]-h[2]); T=couleur(r,t); br=T[:,0]>1.25*T[:,2]; f=(~br)&(ra>(.25 if i<2 else .262)); e=(~br)&~f&(np.abs(C[:,0])<.84); pose('r%d'%i,'pneu',r,t[f]); pose('r%d'%i,'disque',r,t[e]); pose('r%d'%i,'jante',r,t[~f&~e]); return
    if 'Calliper' in m: return pose('e%d'%roue(C.mean(0)),'etrier',r,t)
    l=comps(v,t)
    for k in range(l.max()+1):
        s=t[l==k]; p=v[s].reshape(-1,3); a,b=p.min(0),p.max(0); c=(a+b)/2; g=G(c[0]); N=len(s); o='caisse'
        if m.startswith('Paint'): M='body'
        elif m=='RED_GLASS': M='verre_rouge'
        elif m.startswith('Window'): M='verre_feu' if c[2]>1.4 or (c[2]<-1.6 and c[1]<.85) else 'vitre'
        elif m.startswith('LightA'):
            if N in(1282,102): M='feu'                                                     # bandeau et troisieme feu stop
            elif N==29 or N in(135,156,474): M='clig'+g                                    # lignes sous le bandeau, lames du pare-chocs, repetiteurs d'aile
            elif N==39: M='recul'
            elif N==240: M='projo'
            elif N==3148: u=r['uv'][s].mean(1)*512; f=(u[:,0]<113)&(u[:,1]<312)&(u[:,1]>202); pose(o,'jour'+g,r,s[f]); s=s[~f]; M='optique'      # quatre points de jour autour du projecteur
            else: M='optique'
        elif m.startswith('Coloured'): M='miroir' if N==118 and a[1]>.84 and abs(c[0])>.8 else 'garniture'
        else: M={'BadgeB':'badges','Base':'fond','Carbon1':'carbone','Grille1A':'grille1','Grille2A':'grille2','Grille3A':'grille3','Grille4A':'grille4','Grille5A':'grille5','Grille8A':'grille8','InteriorTillingB':'siege','InteriorB':'salon'}[m.replace('_Material','')]
        if a[2]>.165 and b[2]<.342 and a[0]>.155 and b[0]<.527 and a[1]>.59 and b[1]<.95 and c[1]>.62 and M!='garniture': o='volant'
        pose(o,M,r,s)
for r in R:
    r['v']=(r['v']-ORI)*K; n=r['nn']; r['nn']=n/np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
    if r['flip']: r['t']=r['t'][:,::-1]
    {'abarth':abarth,'born':born,'polo':polo,'porsche':porsche}[AUTO](r,j['materials'][r['m']]['name'],r['t'],r['n'])
# volant : axe et centre de la couronne
V=np.concatenate(VOL); c=(V.min(0)+V.max(0))/2; L=V[np.linalg.norm(V-c,axis=1)>.15]; c=L.mean(0); w=np.linalg.svd(L-c,full_matrices=False)[2][2]; w*=-np.sign(w[2]); VC=(L.min(0)+L.max(0))/2; print('VOLANT centre',VC.round(4),'axe vers le conducteur',w.round(4))
# ---------- simplification (Cupra : 961 000 triangles au depart)
CIBLE={'pneu':(4200,.004),'jante':(5000,.002),'disque':(900,.003),'r|cuivre':(1400,.002),'cuivre':(9000,.0008),'etrier':(1500,.002),'metal':(500,.002),'body':(42000,.0005),'salon':(22000,.0012),'siege':(9000,.0012),'plastique':(32000,.0012),'laque':(22000,.0012),'chromes':(9000,.0008),'lampe':(4500,.001),'projo':(4000,.001),'vitre':(9000,.0005),'verre_feu':(6000,.0008),'verre_rouge':(3000,.0008),'feu':(2600,.0006),'jourG':(4200,.0006),'jourD':(4200,.0006),'cligG':(2600,.001),'cligD':(2600,.001)}
if AUTO in('polo','porsche'): CIBLE={'logo':(7000,.0004),'logo_noir':(5000,.0004)}      # deja legers : seules les lettres du coffre (74 000 triangles) sont simplifiees
def reduit(v,I,n,e):
    if len(I)<=n: return I
    f=tempfile.mktemp('.bin'); open(f,'wb').write(np.array([len(v),I.size],'<u4').tobytes()+v[:,:3].astype('<f4').tobytes()+np.c_[v[:,3:6],np.zeros((len(v),3))].astype('<f4').tobytes()+I.astype('<u4').tobytes())
    subprocess.run(['node',os.path.join(ICI,'outils','reduit.mjs'),f,str(n),str(e)],check=True); q=np.fromfile(f,'<u4').reshape(-1,3); os.remove(f); return q
# ---------- ecriture
B=bytearray(); BV=[]; AC=[]; IM=[]; TX=[]; MA=[]; ME=[]; NO=[]
def bv(d,cible=None):
    while len(B)%4: B.append(0)
    BV.append({'buffer':0,'byteOffset':len(B),'byteLength':len(d),**({'target':cible} if cible else {})}); B.extend(d); return len(BV)-1
memo={}; GRAND={j['textures'][x['pbrMetallicRoughness']['baseColorTexture']['index']]['source'] for x in j['materials'] if x['name'] in('inner_car','BAD_L','inner_door','inner_door_2','chairs','tapete')}
def tex(info,alpha,mx=512):
    i=j['textures'][info['index']]['source']
    # Garder les détails d'origine de l'habitacle, vus de très près en conduite.
    habitacle=AUTO=='polo' and i in GRAND
    if habitacle: mx=4096
    if (i,alpha) in memo: return memo[i,alpha]
    im=Image.open(io.BytesIO(img(i))); im=im.convert('RGBA' if alpha else 'RGB')
    if alpha: q=np.array(im); q[q[...,3]<6,:3]=200; im=Image.fromarray(q)
    t=min(mx,max(im.size)); k=t/max(im.size); im=im if k==1 else im.resize((max(1,round(im.size[0]*k)),max(1,round(im.size[1]*k))),Image.LANCZOS)
    f=io.BytesIO(); im.save(f,'WEBP',**({'lossless':True} if t<=256 or habitacle else {'quality':88,'method':6})); IM.append({'bufferView':bv(f.getvalue()),'mimeType':'image/webp'}); TX.append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(IM)-1}}}); memo[i,alpha]={'index':len(TX)-1}; return memo[i,alpha]
UVS=set(); ids={}; tot=0
for (o,m),Lm in sorted(O.items()):
    if m not in ids:
        s=j['materials'][SM[m]]; p=s.get('pbrMetallicRoughness',{}); d={'name':m,'pbrMetallicRoughness':{'baseColorFactor':p.get('baseColorFactor',[1,1,1,1])[:3]+[1],'metallicFactor':p.get('metallicFactor',1),'roughnessFactor':p.get('roughnessFactor',1)}}
        if TEXTURE and m not in('body','bande','vitre','verre_feu','verre_rouge','verre_orange','fond','miroir','chromes') and not(ab and m=='etrier'):
            if 'baseColorTexture' in p: d['pbrMetallicRoughness']['baseColorTexture']=tex(p['baseColorTexture'],m in('decal','badges')); UVS.add(m)
            if 'normalTexture' in s: d['normalTexture']=tex(s['normalTexture'],False); UVS.add(m)
        ids[m]=len(MA); MA.append(d)
    uvs=m in UVS; org=moyeu(int(o[1])) if o[0] in 're' else VC if o=='volant' else np.zeros(3); v=[];I=[];q=0
    for a in Lm:
        k,i=np.unique(a[3].ravel(),return_inverse=True); v.append(np.c_[a[0][k]-org,a[1][k],a[2][k] if uvs and a[2] is not None else np.zeros((len(k),2))]); I.append(i.reshape(-1,3)+q); q+=len(k)
    v=np.concatenate(v).astype('<f4'); I=np.concatenate(I); w,inv=np.unique(np.c_[(v[:,:3]*1e5).round(),(v[:,3:6]*60).round(),(v[:,6:]*4096).round()],axis=0,return_index=True,return_inverse=True)[1:]; v=v[w]; I=inv.ravel()[I]; I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]; n0=len(I)
    c_=CIBLE.get(o[0]+'|'+m) or CIBLE.get(m)
    if not ab and c_ and m not in UVS: I=reduit(v,I,*c_)
    k,i=np.unique(I.ravel(),return_inverse=True); v=v[k]; I=i.reshape(-1,3).astype('<u4'); tot+=len(I)
    def ac(x,ty,ct,cb): AC.append({'bufferView':bv(x.tobytes(),cb),'componentType':ct,'count':len(x) if ty!='SCALAR' else x.size,'type':ty,**({'min':x.min(0).tolist(),'max':x.max(0).tolist()} if ty=='VEC3' else {})}); return len(AC)-1
    At={'POSITION':ac(v[:,:3],'VEC3',5126,34962),'NORMAL':ac(v[:,3:6],'VEC3',5126,34962)}
    if uvs: At['TEXCOORD_0']=ac(v[:,6:],'VEC2',5126,34962)
    ME.append({'primitives':[{'attributes':At,'indices':ac(I if len(v)>65535 else I.astype('<u2'),'SCALAR',5125 if len(v)>65535 else 5123,34963),'material':ids[m]}]}); NO.append({'name':o+'|'+m,'mesh':len(ME)-1}); print((o+'|'+m).ljust(24),str(n0).rjust(7),'->',str(len(I)).rjust(6),v[:,:3].min(0).round(3),v[:,:3].max(0).round(3))
g={'asset':{'version':'2.0','generator':'21_autos.py','copyright':AUTEUR},'scene':0,'scenes':[{'nodes':list(range(len(NO)))}],'nodes':NO,'meshes':ME,'materials':MA,'accessors':AC,'bufferViews':BV,'buffers':[{'byteLength':len(B)+(-len(B))%4}]}
if TX: g.update(extensionsUsed=['EXT_texture_webp'],extensionsRequired=['EXT_texture_webp'],textures=TX,images=IM,samplers=[{'magFilter':9729,'minFilter':9987}])
J=json.dumps(g,separators=(',',':')).encode(); J+=b' '*(-len(J)%4); B+=b'\0'*(-len(B)%4)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+B); print(os.path.getsize(OUT)//1000,'ko',tot,'triangles')
