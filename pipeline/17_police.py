"""Fourgon de police (VW Transporter belge) : roues separees, lampes bleues isolees, textures allegees.
   python 17_police.py police_car_-_belgian_vw_transporter.glb  ->  app/modeles/police.glb
   Repere de sortie : metres, avant = +z, gauche = +x, sol = 0, origine entre les essieux. Noeuds nommes « organe|matiere ».
   Modele : Mickael Boitte (sketchfab.com/boittemike1), CC BY-NC 4.0."""
import sys,io,json,struct,os,numpy as np
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(D,'outils')); from lit_glb import lire
np.seterr(all='ignore'); OUT=os.path.join(D,'..','app','modeles','police.glb'); j,R,img=lire(sys.argv[1]); DZ=-.0945; SOL=.016; MOY=(.82,.3755,1.4645)
NOM={2:'logo',3:'interieur',4:'noir',5:'balise',6:'verre',7:'gyro',8:'noir',9:'vitre',10:'feu',11:'reflet',12:'dessous',13:'caisse',14:'parechoc',15:'roue'}
# matiere : couleur (texture, taille), rugosite/metal
TEX={'logo':((4,128),None),'balise':((5,128),None),'gyro':((6,256),None),'feu':((8,256),None),'dessous':((9,256),None),'caisse':((10,1024),(11,512)),'parechoc':((12,512),(13,256)),'roue':((14,512),(15,256))}
O={}; IMG={}
def ajoute(o,m,v,n,uv,t,c=(0,0,0)):
    if len(t): k,i=np.unique(t.ravel(),return_inverse=True); O.setdefault((o,m),[]).append((v[k]-np.array(c),n[k],uv[k],i.reshape(-1,3)))
def bleu(i,uv,t):   # triangles dont la texture est bleu fonce : les cabochons
    a=IMG.setdefault(i,np.array(Image.open(io.BytesIO(img(i))).convert('RGB')).astype(int)); u=(uv[t].mean(1)%1*(a.shape[0]-1)).astype(int); c=a[u[:,1],u[:,0]]; return (c[:,2]>60)&(c[:,2]>c[:,0]*2+20)
for r in R:
    if r['m'] in(0,1): continue
    m=NOM[r['m']]; v=r['v'][:,[2,1,0]]*[1,1,-1]+[0,SOL,DZ]; n=r['nn'][:,[2,1,0]]*[1,1,-1]; n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]; t=r['t']; uv=r['uv']; c=v[t].mean(1)
    if m=='roue':
        for k in range(4):
            s=((c[:,0]>0)*1+(c[:,2]<0)*2)==k; ajoute('r%d'%k,m,v,n,uv,t[s],(MOY[0]*(1 if k&1 else -1),MOY[1],MOY[2]*(-1 if k&2 else 1)))
    elif m in('gyro','parechoc'):
        b=bleu(6 if m=='gyro' else 12,uv,t)
        if m=='parechoc': b&=(c[:,2]>1.9)&(c[:,1]>.4)
        ajoute('corps',m,v,n,uv,t[~b]); ajoute('corps','bleuG',v,n,uv,t[b&(c[:,0]>0)]); ajoute('corps','bleuD',v,n,uv,t[b&(c[:,0]<=0)])
    else: ajoute('corps',m,v,n,uv,t)
B=bytearray(); BV=[]; AC=[]; IM=[]; TX=[]; MA=[]; ME=[]; NO=[]; memo={}; ids={}
def bv(d,cible=None):
    while len(B)%4: B.append(0)
    BV.append({'buffer':0,'byteOffset':len(B),'byteLength':len(d),**({'target':cible} if cible else {})}); B.extend(d); return len(BV)-1
def T(x):
    if x not in memo:
        f=io.BytesIO(); Image.open(io.BytesIO(img(x[0]))).convert('RGB').resize((x[1],)*2,Image.LANCZOS).save(f,'WEBP',quality=86,method=6); IM.append({'bufferView':bv(f.getvalue()),'mimeType':'image/webp'}); TX.append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(IM)-1}}}); memo[x]={'index':len(TX)-1}
    return memo[x]
def ac(x,ty,ct,cb): AC.append({'bufferView':bv(x.tobytes(),cb),'componentType':ct,'count':len(x) if ty!='SCALAR' else x.size,'type':ty,**({'min':x.min(0).tolist(),'max':x.max(0).tolist()} if ty=='VEC3' else {})}); return len(AC)-1
nt=0
for (o,m),L in sorted(O.items()):
    if m not in ids:
        d={'name':m,'doubleSided':True,'pbrMetallicRoughness':{}}
        if m in TEX:
            d['pbrMetallicRoughness']['baseColorTexture']=T(TEX[m][0])
            if TEX[m][1]: d['pbrMetallicRoughness']['metallicRoughnessTexture']=T(TEX[m][1])
        ids[m]=len(MA); MA.append(d)
    q=0; V=[]; I=[]
    for a in L: V.append(np.c_[a[:3]]); I.append(a[3]+q); q+=len(a[0])
    V=np.concatenate(V).astype('<f4'); I=np.concatenate(I); cle=np.c_[(V[:,:3]*1e4).round(),(V[:,3:6]*100).round()]
    if m in TEX: cle=np.c_[cle,(V[:,6:]*4096).round()]
    w,inv=np.unique(cle,axis=0,return_index=True,return_inverse=True)[1:]; V=V[w]; I=inv.ravel()[I]; I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]; g=len(V)>65535; nt+=len(I)
    A={'POSITION':ac(V[:,:3],'VEC3',5126,34962),'NORMAL':ac(V[:,3:6],'VEC3',5126,34962)}
    if m in TEX: A['TEXCOORD_0']=ac(V[:,6:],'VEC2',5126,34962)
    ME.append({'primitives':[{'attributes':A,'indices':ac(I.astype('<u4' if g else '<u2'),'SCALAR',5125 if g else 5123,34963),'material':ids[m]}]}); NO.append({'name':o+'|'+m,'mesh':len(ME)-1}); print((o+'|'+m).ljust(18),len(I),V[:,:3].min(0).round(3),V[:,:3].max(0).round(3))
g={'asset':{'version':'2.0','generator':'17_police.py','copyright':'Mickael Boitte, CC BY-NC 4.0'},'extensionsUsed':['EXT_texture_webp'],'extensionsRequired':['EXT_texture_webp'],'scene':0,'scenes':[{'nodes':list(range(len(NO)))}],'nodes':NO,'meshes':ME,'materials':MA,'textures':TX,'images':IM,'samplers':[{'magFilter':9729,'minFilter':9987}],'accessors':AC,'bufferViews':BV,'buffers':[{'byteLength':len(B)+(-len(B))%4}]}
J=json.dumps(g,separators=(',',':')).encode(); J+=b' '*(-len(J)%4); B+=b'\0'*(-len(B)%4)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+B); print(os.path.getsize(OUT)//1000,'ko',nt,'triangles')
