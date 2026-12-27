"""Mosaique orthophoto 0,4 m + estimation du devers (deplacement des toits proportionnel a la hauteur)."""
import glob, os, pickle
from PIL import Image
from scipy import ndimage as nd
from common import *
O=np.zeros((int((Y1-Y0)/.4),int((X1-X0)/.4),3),'u1')
for f in glob.glob(f'{RAW}/ortho/*.jpg'):
    x,y=map(int,os.path.basename(f)[:-4].split('_')); a=np.asarray(Image.open(f).convert('RGB').resize((1000,1000),Image.BOX)); r=int((Y1-y-400)/.4); c=int((x-X0)/.4)
    a=a[:O.shape[0]-r,:O.shape[1]-c]; O[r:r+a.shape[0],c:c+a.shape[1]]=a
np.save(f'{RAW}/ortho04.npy',O)
G=O.mean(2).astype('f4'); G=nd.gaussian_filter(G,1.); gx=nd.sobel(G,1); gy=-nd.sobel(G,0); mg=np.hypot(gx,gy)+12; gx/=mg; gy/=mg
def smp(A,x,y): return A[np.clip(((Y1-y)/.4).astype(int),0,A.shape[0]-1),np.clip(((x-X0)/.4).astype(int),0,A.shape[1]-1)]
mnt=np.load(f'{RAW}/g_mnt.npy'); mns=np.load(f'{RAW}/g_mns.npy')
C=[]
st=.8
for f in bd('batiment'):
    p=shapely.force_2d(shape(f['geometry'])); 
    if p.area<120: continue
    p=max(getattr(p,'geoms',[p]),key=lambda g:g.area); c=p.representative_point(); 
    L=p.exterior.length; s=np.arange(0,L,1.); a=shapely.get_coordinates(shapely.line_interpolate_point(p.exterior,s)); t=np.roll(a,-1,0)-a; t/=np.maximum(1e-6,np.hypot(*t.T))[:,None]
    ins=shapely.get_coordinates(shapely.line_interpolate_point(p.buffer(-2).exterior if p.buffer(-2).geom_type=='Polygon' and not p.buffer(-2).is_empty else p.exterior,s[::3])); h=float(np.median(sample(mns,*ins.T)-sample(mnt,*ins.T)))
    if h<14: continue
    m=int(min(.45*h,24)/st); d=np.arange(-m,m+1)*st; best=(-1,0,0); nx,ny=t[:,1],-t[:,0]
    sc=np.zeros((len(d),len(d)))
    for i,dx in enumerate(d):
        for j,dy in enumerate(d): sc[i,j]=np.abs(smp(gx,a[:,0]+dx,a[:,1]+dy)*nx+smp(gy,a[:,0]+dx,a[:,1]+dy)*ny).mean()
    i,j=np.unravel_index(sc.argmax(),sc.shape); C.append((c.x,c.y,h,d[i]/h,d[j]/h,sc.max()/sc.mean()))
C=np.array(C); print(len(C),'batiments; ratio median',np.median(C[:,5]))
from scipy.spatial import cKDTree
T=cKDTree(C[:,:2]); 
def field(x,y,k=25): _,i=T.query([x,y],k=k); w=C[i]; return np.median(w[:,3]),np.median(w[:,4]),np.median(np.abs(w[:,3:5]-np.median(w[:,3:5],0)))
for x in range(1055200,1058200,500): print([tuple(np.round(field(x,y),2)) for y in range(6302000,6304800,500)])
pickle.dump(C,open(f'{RAW}/lean.pkl','wb'))
