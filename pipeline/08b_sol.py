"""Nature du sol : la photo aerienne n'est plus affichee, elle sert seulement a classer chaque metre carre
(vegetation / revetement / sable-terre battue / terre). Sorties : sol.png (1 m) et sol_loin.png (4 m), un canal par matiere."""
import glob, os, sys
PART=sys.argv[1:] or ["pres","loin"]
from PIL import Image
from scipy import ndimage as nd
from common import *
if "pres" in PART:
    g=np.load(f'{RAW}/g_flat.npy'); land=np.load(f'{RAW}/g_land.npy'); road=np.load(f'{RAW}/g_road.npy'); O=np.load(f'{RAW}/ortho04.npy',mmap_mode='r')
    r=np.clip((np.arange(H)*R/.4).astype(int),0,O.shape[0]-1); c=np.clip((np.arange(W)*R/.4).astype(int),0,O.shape[1]-1)
    C=np.stack([nd.uniform_filter(O[...,k][r][:,c].astype('f4'),5) for k in range(3)],-1); lum=C.mean(-1); vi=(2*C[...,1]-C[...,0]-C[...,2])/np.maximum(20,C.sum(-1)); del O
    pm=lambda t:raster([p for e,p in osm_polys(osm('misc'),t)]); P=lambda n:[shapely.force_2d(shape(f['geometry'])) for f in bd(n)]
    bld=raster(P('batiment')); db=nd.distance_transform_edt(~bld)*R; dr=nd.distance_transform_edt(~road)*R
    bois=raster([p for f,p in zip(bd('zone_de_vegetation'),P('zone_de_vegetation')) if f['properties']['nature']!='Haie'])|pm(lambda t:t.get('natural') in('wood','scrub','heath') or t.get('landuse') in('forest','orchard','meadow'))
    herbe=pm(lambda t:t.get('landuse') in('grass','flowerbed') or t.get('natural')=='shrubbery'); parc=pm(lambda t:t.get('leisure') in('garden','park','golf_course') or t.get('landuse')=='cemetery'); plage=pm(lambda t:t.get('natural')=='beach'); nu=pm(lambda t:t.get('natural') in('bare_rock','scree') or t.get('landuse') in('quarry',))
    mare=raster([shapely.Polygon(np.column_stack(ll2xy([7.4298,7.4318,7.4352,7.4362,7.4345,7.4312,7.4303,7.4300],[43.7438,43.7443,43.7432,43.7415,43.7393,43.7385,43.7397,43.7418])))])
    flou=lambda m,s=3:nd.gaussian_filter(m.astype('f4'),s)>.5
    vert=flou(vi>.035); gy=np.hypot(*[nd.gaussian_filter(x,2) for x in np.gradient(nd.gaussian_filter(g,1),R)]); clair=(lum>150)&(vi<.02)
    urb=((db<13)|(dr<4))&~bois&(gy<.7)|((g<7)&(gy<.35)&~bois)
    K=np.zeros((H,W),'u1')                      # 0 terre, 1 vegetation, 2 revetement, 3 sable / terre battue
    K[urb]=2; K[vert]=1; K[bois&~vert&(db>4)]=0; K[parc&~flou(clair,2)]=1; K[herbe]=1; K[nu]=0; K[mare]=np.where(herbe|parc,1,2)[mare]; K[plage&(g<6)]=3
    n={}
    for f,p in list(zip(bd('terrain_de_sport'),P('terrain_de_sport')))+[(None,p) for e,p in osm_polys(osm('misc'),lambda t:t.get('leisure') in('pitch','track'))]:
        x,y=p.representative_point().coords[0]; rr,cc=rc(x,y); rr,cc=int(rr),int(cc)
        if not(20<rr<H-20 and 20<cc<W-20): continue
        q=np.median(C[rr-12:rr+12,cc-12:cc+12].reshape(-1,3),0); v=3 if q[0]>q[1]*1.12 and q[0]>q[2]*1.15 else 1 if q[1]>=q[0]*.99 and q[1]>q[2]*1.02 else 2; n.setdefault(v,[]).append(p)
    for v,q in n.items(): K[raster(q)]=v
    print('terrains de sport',{v:len(q) for v,q in n.items()})
    # contours lisses : la classe dominante apres flou
    Wt=np.stack([nd.gaussian_filter((K==k).astype('f4'),2.2) for k in range(4)]); K=Wt.argmax(0).astype('u1'); del Wt; ab=np.load(f'{RAW}/g_abord.npy'); K=np.where(ab>0,ab,K).astype('u1'); import place; _m=place.mont(.5); K[_m]=(nd.gaussian_filter(np.random.default_rng(8).random(K.shape).astype('f4'),5)>.4985)[_m]; K[place.mont(1.5)&~place.mont(-7.)]=0      # jardins et places (abords.py)
    print('part des sols (terre, vegetation, revetement, sable) %',np.round([100*(K[land]==k).mean() for k in range(4)],1))
    o=np.zeros((H//2,W//2,3),'u1')
    for k,ch in((1,0),(2,1),(3,2)):
        m=(K==k).astype('f4');
        if k==1: m=np.where((K==0)&bois&(ab==0),.45,m)   # sous-bois : melange terre / vegetation
        o[...,ch]=np.round(nd.gaussian_filter(m,.8).reshape(H//2,2,W//2,2).mean((1,3))*255)
    Image.fromarray(o).save(f'{OUT}/sol.png',optimize=False,compress_level=7)
if "loin" in PART:
    # ---------- lointain, 4 m
    F=Image.new('RGB',(4000,4000))
    for f in glob.glob(f'{RAW}/farortho/*.jpg'): x,y=map(int,os.path.basename(f)[:-4].split('_')); F.paste(Image.open(f),((x-FX0)//4,(FY1-y-4000)//4))
    A=np.asarray(F).astype('f4'); l=A.mean(-1); v=(2*A[...,1]-A[...,0]-A[...,2])/np.maximum(20,A.sum(-1)); sat=(A.max(-1)-A.min(-1))/np.maximum(20,A.max(-1)); s=lambda m,q=1.3:nd.gaussian_filter(m.astype('f4'),q)
    tex=nd.generic_gradient_magnitude(l,nd.sobel); ub=s((l>125)&(tex>90),4)>.33; vg=s(np.clip((104-nd.gaussian_filter(l,1.2))/42,0,1)*.62+np.clip(v*9,0,.4),.7); q=np.zeros((4000,4000,3),'u1'); q[...,0]=np.round(np.where(ub,vg*.75,vg)*255); q[...,1]=np.round(s(ub&(vg<.6),1)*255); Image.fromarray(q).save(f'{OUT}/sol_loin.png',compress_level=7)
    print('Mo',round(os.path.getsize(f'{OUT}/sol_loin.png')/1e6,1))
