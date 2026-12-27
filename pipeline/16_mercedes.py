"""Mercedes Classe E (W212) conduite : regroupe le modele d'origine par organe mobile et par matiere, isole chaque feu, allege les textures.
   python 16_mercedes.py mercedes_e_class_w212.glb  ->  app/modeles/mercedes_w212.glb
   Repere de sortie : metres, avant = +z, gauche = +x, sol = 0, origine entre les essieux. Noeuds nommes « organe|matiere ».
   Modele : Peter_D (sketchfab.com/better_peter), CC BY 4.0."""
import sys,io,json,struct,os,numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'outils')); from lit_glb import lire
np.seterr(all='ignore')
SRC=sys.argv[1]; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','app','modeles','mercedes_w212.glb')
j,R,img=lire(SRC); DZ=-.0481; F=np.array([-1.,1.,-1.]); MOY=(.8018,.3296,1.4325)
P={'volant':(.3586,.8247,.4862+DZ),'a_vit':(.36127,.94950,.65953+DZ),'a_reg':(.21682,.92922,.65460+DZ),'a_ess':(.50065,.92922,.65868+DZ),'a_tmp':(.50065,.92922,.65868+DZ)}
O={}
def pose(o,m,v,n,uv,t):
    if len(t)==0: return
    c=np.array(P.get(o,(0,0,0))) if o[0] not in 're' or o in P else np.array([MOY[0]*(1 if int(o[1])&1 else -1),MOY[1],MOY[2]*(-1 if int(o[1])&2 else 1)])
    k,i=np.unique(t.ravel(),return_inverse=True); O.setdefault((o,m),[]).append((v[k]-c,n[k],uv[k],i.reshape(-1,3)))
def comps(v,t):
    _,w=np.unique(v.round(4),axis=0,return_inverse=True); w=w.ravel(); q=w[t]; n=w.max()+1
    return connected_components(coo_matrix((np.ones(len(q)*2),(np.r_[q[:,0],q[:,1]],np.r_[q[:,1],q[:,2]])),(n,n)),False)[1][q[:,0]]
for r in R:
    n=r['n']; m=j['materials'][r['m']]['name'][4:]; v=r['v']*F+[0,0,DZ]; nn=r['nn']*F; nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-9)[:,None]; t=r['t']; uv=r['uv']; o='caisse'
    if 'Wheel' in n and 'Steering' not in n or 'BrakeDisk' in n: c=v.mean(0); o='r%d'%((c[0]>0)+2*(c[2]<0))
    elif 'Brake' in n: c=v.mean(0); o='e%d'%((c[0]>0)+2*(c[2]<0))
    elif 'Steering' in n: o='volant'
    for a,b in(('Gauge_Speed','a_vit'),('Gauge_RPM','a_reg'),('Gauge_Fuel','a_ess'),('Gauge_Temp','a_tmp')):
        if a in n: o=b
    if m in('lights','lights_glass','lights_glass2'):
        l=comps(v,t)
        for k in range(l.max()+1):
            s=l==k; p=v[t[s]].reshape(-1,3); lo,hi=p.min(0),p.max(0); c=(lo+hi)/2; g='G' if c[0]>0 else 'D'; av=c[2]>0; pt=(hi-lo).max()
            if m=='lights_glass2': M='verre_rouge'
            elif m=='lights_glass':
                if not av: M='verre_rouge' if False else 'verre_feu'
                elif pt<.05: M='jour'+g                                        # guide lumineux entre les deux optiques
                elif abs(c[0])<.6 and pt<.13 or c[0]*(1 if g=='G' else -1)>.72 and pt<.13: M='projo'  # lentilles de croisement
                else: M='verre_feu'
            else:
                u=(uv[t[s]].mean(1)%1*1023).astype(int); b=np.median(BASE[u[:,1],u[:,0]],axis=0) if 'BASE' in globals() else None
                if b is None:
                    globals()['BASE']=np.array(Image.open(io.BytesIO(img(13))).convert('RGBA')); b=np.median(BASE[u[:,1],u[:,0]],axis=0)
                rouge=b[0]<130 and b[1]<20; blanc=b[:3].min()>250; orange=b[0]>200 and b[1]<140 and b[2]<60
                if 'Door' in n or orange: M='clig'+g
                elif not av and rouge: M='clig'+g if .815<c[1]<.835 else 'feu'
                elif not av and blanc: M='recul'
                elif av and pt<.13 and b[2]>240 and c[1]<.68: M='projo'
                else: M='lampe'
            pose(o,M,v,nn,uv,t[s])
        continue
    if m=='glass':
        c=v[t].mean(1); s=(np.abs(c[:,0])>.9)&(c[:,2]>0); a=(~s)&(np.abs(c[:,2])>1.72)&(c[:,1]<.93); pose(o,'miroir',v,nn,uv,t[s]); pose(o,'verre_feu',v,nn,uv,t[a]); pose(o,'vitre',v,nn,uv,t[~s&~a]); continue
    if m=='inside_gauges' and o=='caisse':
        c=uv[t].mean(1)%1*1024; s=(c[:,0]>425)&(c[:,0]<715)&(c[:,1]>365)&(c[:,1]<655)&(v[t].mean(1)[:,2]>.55); s|=(c[:,0]>5)&(c[:,0]<218)&(c[:,1]>655)&(c[:,1]<868)&(v[t].mean(1)[:,2]>.55); s|=(c[:,0]>680)&(c[:,0]<890)&(c[:,1]>570)&(c[:,1]<785)&(v[t].mean(1)[:,2]>.55)&(v[t].mean(1)[:,1]>.86)
        pose(o,'cadrans',v,nn,uv,t[s]); pose(o,'inside_gauges',v,nn,uv,t[~s]); continue
    if o.startswith('a_'): m='aiguille'
    pose(o,m,v,nn,uv,t)
# ---------- ecriture
B=bytearray(); BV=[]; AC=[]; IM=[]; TX=[]; MA=[]; ME=[]; NO=[]
def bv(d,cible=None):
    while len(B)%4: B.append(0)
    BV.append({'buffer':0,'byteOffset':len(B),'byteLength':len(d),**({'target':cible} if cible else {})}); B.extend(d); return len(BV)-1
def tex(i,t,q=86,gris=False):
    im=Image.open(io.BytesIO(img(i))).convert('RGB').resize((t,t),Image.LANCZOS); f=io.BytesIO(); im.save(f,'WEBP',quality=q,method=6); IM.append({'bufferView':bv(f.getvalue()),'mimeType':'image/webp'}); TX.append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(IM)-1}}}); return {'index':len(TX)-1}
# matiere : couleur, normale, rugosite/metal (indice de texture, taille)
G={'brakes':((0,256),None,None),'rubber':((3,64),None,None),'plastic':((7,512),(9,512),(8,512)),'chrome':((10,512),None,(11,256)),'leather':((18,512),(20,512),None),'inside_panel':((21,512),None,(22,256)),'salon':((24,256),(26,512),None),'wheels':((34,512),(36,512),(35,256)),'tires':((37,256),(39,512),None),'bottom':((40,256),None,None),'inside_gauges':((43,1024),None,None),'cadrans':((43,1024),None,None),'aiguille':((43,1024),None,None)}
memo={}
def T(x): 
    if x not in memo: memo[x]=tex(*x,q=92 if x[0]==43 else 84)
    return memo[x]
ids={}
for (o,m),L in sorted(O.items()):
    if m not in ids:
        d={'name':m,'pbrMetallicRoughness':{}}
        if m in G:
            c,n,r=G[m]; d['pbrMetallicRoughness']['baseColorTexture']=T(c)
            if n: d['normalTexture']=T(n)
            if r: d['pbrMetallicRoughness']['metallicRoughnessTexture']=T(r)
        ids[m]=len(MA); MA.append(d)
    v=[];q=0;I=[]
    for a in L: v.append(np.c_[a[0],a[1],a[2]]); I.append(a[3]+q); q+=len(a[0])
    v=np.concatenate(v).astype('<f4'); I=np.concatenate(I); w,inv=np.unique(np.c_[(v[:,:3]*1e5).round(),(v[:,3:6]*200).round(),(v[:,6:]*4096).round()] if m in G else np.c_[(v[:,:3]*1e5).round(),(v[:,3:6]*200).round()],axis=0,return_index=True,return_inverse=True)[1:]; inv=inv.ravel(); v=v[w]; I=inv[I].astype('<u4'); I=I[(I[:,0]!=I[:,1])&(I[:,1]!=I[:,2])&(I[:,0]!=I[:,2])]
    def ac(x,ty,ct,cb): AC.append({'bufferView':bv(x.tobytes(),cb),'componentType':ct,'count':len(x) if ty!='SCALAR' else x.size,'type':ty,**({'min':x.min(0).tolist(),'max':x.max(0).tolist()} if ty=='VEC3' else {})}); return len(AC)-1
    A={'POSITION':ac(v[:,:3],'VEC3',5126,34962),'NORMAL':ac(v[:,3:6],'VEC3',5126,34962)}
    if m in G: A['TEXCOORD_0']=ac(v[:,6:],'VEC2',5126,34962)
    ME.append({'primitives':[{'attributes':A,'indices':ac(I if len(v)>65535 else I.astype('<u2'),'SCALAR',5125 if len(v)>65535 else 5123,34963),'material':ids[m]}]}); NO.append({'name':o+'|'+m,'mesh':len(ME)-1,'translation':[0,0,0]}); print((o+'|'+m).ljust(24),len(I),'tri',len(v),'sommets',v[:,:3].min(0).round(3),v[:,:3].max(0).round(3))
g={'asset':{'version':'2.0','generator':'16_mercedes.py','copyright':'Peter_D, CC BY 4.0'},'extensionsUsed':['EXT_texture_webp'],'extensionsRequired':['EXT_texture_webp'],'scene':0,'scenes':[{'nodes':list(range(len(NO)))}],'nodes':NO,'meshes':ME,'materials':MA,'textures':TX,'images':IM,'samplers':[{'magFilter':9729,'minFilter':9987}],'accessors':AC,'bufferViews':BV,'buffers':[{'byteLength':len(B)+(-len(B))%4}]}
J=json.dumps(g,separators=(',',':')).encode(); J+=b' '*(-len(J)%4); B+=b'\0'*(-len(B)%4)
open(OUT,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(J)+len(B))+struct.pack('<I4s',len(J),b'JSON')+J+struct.pack('<I4s',len(B),b'BIN\0')+B); print(os.path.getsize(OUT)//1000,'ko',sum(sum(len(a[3]) for a in L) for L in O.values()),'triangles')
