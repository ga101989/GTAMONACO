"""Place du Casino : esplanade dallee d'un seul tenant devant le Casino, sans rue au milieu (le modele 3D de la facade, du bassin et
des palmiers est dans app/casino.js). Contour releve sur la photo aerienne ; la chaussee, les trottoirs et les immeubles en sont retires."""
import json, numpy as np
from common import *
_px=[(400,262),(432,282),(470,262),(530,262),(560,250),(660,270),(770,365),(790,370),(835,385),(808,452),(650,675),(640,690),(600,650),(540,590),(470,530),(395,470),(365,420),(350,370),(345,340),(365,290),(385,260)]
ZONE=shapely.Polygon([(65+a*.17+OX,OY-(-245+b*.17)) for a,b in _px])      # deborde sur la rue : ce qui est chaussee est retire
# le meme dallage devant l'aile gauche du Cafe de Paris et tout le long de l'Hotel de Paris (coordonnees du jeu ; deborde sur la rue)
PLUS=shapely.union_all([shapely.Polygon([(a+OX,OY-b) for a,b in q]) for q in(
    [(126,-194),(146,-234),(156,-228),(158,-205),(172,-197),(165,-190)],[(131,-165),(145,-151.5),(158,-141.5),(160,-146),(147,-157),(136,-166)],
    [(103,-185.5),(103,-179),(106,-173),(112,-166.5),(108,-162.5),(112,-158),(130,-146),(158,-123),(164,-117),(166,-114.5),(170.5,-117),(165.5,-127),(163,-133),(150,-146),(128,-166),(122,-187),(117,-188.5),(110,-186)])])
PAVE=shapely.union_all([ZONE,PLUS])
VOIES={809470168,809470170}      # voies d'acces reservees, dallees : l'esplanade est pietonne
CENTRE=np.array([188.25+OX,OY+149.25]); U=np.array([-.5522,-.8337]); N=np.array([-.8337,.5522])      # facade : milieu, droite de celui qui la regarde, vers la place
CLAIRES={'Place du Casino'}
_f=lambda u,d:CENTRE+u*U+d*N
FACADE=shapely.Polygon([_f(-23.4,2.),_f(23.4,2.),_f(23.4,-11.),_f(-23.4,-11.)])      # corps d'entree, modelise a part
def _bande(C,Ux,R4):      # rectangles (u0,u1,d0,d1) dans le repere d'une facade : C et Ux en (x,z) du jeu
    u=np.array([Ux[0],-Ux[1]])/np.hypot(*Ux); n=np.array([-Ux[1],-Ux[0]])/np.hypot(*Ux); c=np.array([C[0]+OX,OY-C[1]]); return shapely.union_all([shapely.Polygon([c+a*u+b*n for a,b in((u0,d0),(u1,d0),(u1,d1),(u0,d1))]) for u0,u1,d0,d1 in R4])
HOTEL=_bande((133.49,-142.62),(-.8285,-.56),[(-43,38,-11,4),(31.2,38,-69,4)]); CAFE=_bande((172.4,-197.2),(.834,.551),[(-29,29,-12,4)])      # Hotel de Paris et Cafe de Paris (app/hotels.js)
MODELES={'070299':FACADE,'013201':HOTEL,'013188':HOTEL.buffer(3),'070358':CAFE,'035404':CAFE,'070381':CAFE}      # fin d'identifiant BD TOPO : partie modelisee a la main
def interdit(t,hc,xy,i):
    """voie du reseau a ignorer : acces reserve, ou allee pietonne deja couverte par l'esplanade"""
    return i in VOIES or hc in('pedestrian','footway','path','steps') and shapely.contains_xy(PAVE,*np.asarray(xy).T).mean()>.55
def claire(w): return w['t'].get('name') in CLAIRES or shapely.LineString(w['q'][:,:2]).distance(ZONE)<2 and not w['tun']
def dedans(x,y,marge=0.): return shapely.contains_xy(ZONE.buffer(marge) if marge else ZONE,x,y)
def bandes(g,mat):
    """trottoir (forme, revetement) : la part qui longe le dallage prend le meme revetement"""
    if g.is_empty or not g.intersects(PLUS): return [(g,mat)]
    return [(shapely.union_all([p for p in getattr(q,'geoms',[q]) if p.geom_type=='Polygon']),m) for q,m in((g.intersection(PLUS),'parvis'),(g.difference(PLUS),mat)) if q.area>.01]
def _emprise(M,mats):
    T=[]
    for m in mats:
        for P,_,_,_,C,k in M.d.get(m,[]):
            s=shapely.contains_xy(PAVE.buffer(14),C[:,0],C[:,1]); Q=P.reshape(-1,k,3)[s][...,:2]
            if len(Q): T.append(shapely.polygons(Q))
    T=np.concatenate(T) if T else np.array([]); T=T[shapely.is_valid(T)&(shapely.area(T)>1e-4)]; return shapely.union_all(shapely.buffer(T,.012,join_style='mitre')).buffer(-.008)
def garder(f,g,K,occ,bordS,M):
    """etat juste avant la pose du dallage, pour la mettre au point sans refaire la voirie"""
    import pickle
    d={}
    for m in('asphalt','caniveau','brique','sidewalk','parvis','kerbtop','vibreur'):
        for P,*r,C,k in M.d.get(m,[]):
            s=shapely.contains_xy(PAVE.buffer(20),C[:,0],C[:,1])
            if s.any(): d.setdefault(m,[]).append((P.reshape(-1,k,3)[s].reshape(-1,3),None,None,None,C[s],k))
    pickle.dump((g,K,occ,bordS,d),open(f,'wb'))
def amenager(g,K,occ,bordS,M):
    """aplanit g dans l'esplanade, pose le dallage, renvoie la surface ; occ : chaussee, trottoirs et immeubles ; bordS : altitude au bord des trottoirs (nan ailleurs)"""
    import abords, trottoirs
    from scipy import ndimage as nd
    bat=shapely.union_all([shapely.force_2d(shape(f['geometry'])).buffer(0) for f in bd('batiment') if shapely.force_2d(shape(f['geometry'])).intersects(PAVE)])
    rue=_emprise(M,('asphalt','caniveau')); tro=_emprise(M,('brique','sidewalk','parvis','kerbtop','vibreur')); P=PAVE.difference(shapely.union_all([rue,tro,bat.buffer(-.05)])); P=P.buffer(-.1).buffer(.1); p0=shapely.Point(65+560*.17+OX,OY-(-245+480*.17)); P=[q for q in getattr(P,'geoms',[P]) if q.contains(p0) or q.area>4 and q.intersection(PLUS).area>.6*q.area]; P.sort(key=lambda q:not q.contains(p0)); main=P[0]; P=shapely.MultiPolygon(P)
    F=raster([P.buffer(.3)])&~occ; S=np.isfinite(bordS)&~F; b=nd.binary_dilation(F,iterations=2)&~F&~occ
    # la ou le dallage touche la chaussee sans trottoir entre les deux, c'est la chaussee qui donne la hauteur
    from scipy.spatial import cKDTree
    def pts(*mats):      # sommets, milieux des cotes et centres : (E, N, altitude)
        Q=np.concatenate([P_.reshape(-1,k_,3)[shapely.contains_xy(PAVE.buffer(14),C_[:,0],C_[:,1])][:,:3] for m in mats for P_,*_,C_,k_ in M.d.get(m,[])]); return np.concatenate([Q.reshape(-1,3),((Q+np.roll(Q,1,1))/2).reshape(-1,3),Q.mean(1)])
    A=pts('asphalt','caniveau'); KA=cKDTree(A[:,:2]); B_=pts('brique','sidewalk','parvis','kerbtop','vibreur'); KB=cKDTree(B_[:,:2]); bordS=np.where(S,np.nan,bordS); v_=nd.binary_dilation(F,iterations=2)&occ; S=np.zeros_like(F)
    for lieu,V_,KV,e_ in((tro.buffer(.6),B_,KB,-.03),(rue.buffer(1.),A,KA,.11)):
        i_=np.nonzero(raster([lieu])&v_&~S); bordS[i_]=V_[KV.query(np.c_[X0+(i_[1]+.5)*R,Y1-(i_[0]+.5)*R])[1],2]+e_; S[i_]=True
    T=abords.tendre(np.where(S,bordS,g),F,S|b,1500); g[F]=T[F]; K[nd.binary_dilation(F,iterations=3)&~occ]=2
    # altitude hors du sol aplani : celle de la case connue la plus proche, cherchee une fois pour toutes autour de la place
    x0,y0,x1,y1=PAVE.buffer(25).bounds; w=np.s_[int((Y1-y1)/R):int((Y1-y0)/R)+1,int((x0-X0)/R):int((x1-X0)/R)+1]; k=(F|S|b)[w]; Z=T.copy(); Z[w]=np.where((occ&~S&~F)[w],T[w][tuple(nd.distance_transform_edt(~k,return_distances=False,return_indices=True))],T[w])
    z=lambda q:sample(Z,q[:,0],q[:,1])
    a,b_,c,d=P.bounds; aire=0
    for x in np.arange(np.floor(a),c,2.):
        for y in np.arange(np.floor(b_),d,2.):
            t=trottoirs.triangule(shapely.intersection(P,shapely.box(x,y,x+2,y+2)))
            if len(t): v=t.reshape(-1,2); M.tris('parvis',np.c_[v,z(v)+.03].reshape(-1,3,3),n=(0,0,1)); aire+=float(np.abs(np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0])).sum()/2)
    # bordure de pierre entre le dallage et la chaussee
    l=shapely.line_merge(P.boundary.intersection(rue.union(tro).buffer(.15))); q=[np.array(shapely.segmentize(k,1.).coords) for k in getattr(l,'geoms',[l]) if k.geom_type=='LineString' and k.length>.05]; a_,b_=np.concatenate([k[:-1] for k in q]),np.concatenate([k[1:] for k in q]); h=lambda p,e:np.c_[p,z(p)+e]; v=lambda p:np.c_[p,np.minimum(z(p)-.05,A[KA.query(p)[1],2]-.12)]
    for i,j in((a_,b_),(b_,a_)): M.quads('kerb',v(i),v(j),h(j,.03),h(i,.03))
    print('  bordure',round(float(np.hypot(*(b_-a_).T).sum())),'m, dalle au-dessus de la chaussee %.2f a %.2f'%(lambda e:(e.min(),e.max()))(z(a_)+.03-A[KA.query(a_)[1],2]))
    # potelets d'acier entre la rue et l'esplanade
    B=[]; l=rue.buffer(.62).boundary.intersection(PAVE.buffer(1.)).difference(bat.buffer(1.2)); l=shapely.line_merge(l)
    for q in getattr(l,'geoms',[l]):
        if q.geom_type!='LineString' or q.length<4: continue
        for s in np.arange(1.1,q.length,2.3):
            o=q.interpolate(s)
            if P.distance(o)<4 and shapely.shortest_line(o,P).intersection(rue).length<.05: B.append((o.x,o.y))
    _c=lambda q:[[round(float(x-OX),2),round(float(OY-y),2)] for x,y in np.array(q.simplify(.1).exterior.coords)[:-1]]; B=np.array(B); zb=z(B); al=lambda q:float(np.ravel(z(np.array([q],float)))[0])
    json.dump(dict(bornes=[[round(float(x-OX),2),round(float(h)+.02,2),round(float(OY-y),2)] for (x,y),h in zip(B,zb)],contour=_c(main),contours=[_c(q) for q in P.geoms],facade=round(al(_f(0,8.)),2)),open(f'{OUT}/place.json','w'),separators=(',',':'))
    print('place du Casino : dallage',round(aire),'m2, potelets',len(B),'altitudes %.2f a %.2f'%(T[F].min(),T[F].max())); return P
STATION=[(-14,-158),(1,-158),(1,-148),(3,-138),(13,-122),(-5.1,-128.3),(-9,-129.3),(-14,-133.2),(-24,-133.5)]      # station-service, avenue Princesse Alice (app/station.js)
def _dalle(zone,nom,extra=None):
    """dalle : la part de la zone libre entre les immeubles et les trottoirs deja construits ; ecrit <nom>.json, renvoie sa forme. extra(P,V,xy) : altitudes imposees"""
    import trottoirs; _mt=shapely.Polygon([(a+OX,OY-b) for a,b in MONT])      # l'immeuble absent, remplace par la montagne, ne compte pas
    z=shapely.Polygon([(a+OX,OY-b) for a,b in zone]); f=np.memmap(f'{OUT}/roads.bin','u1','r'); T=[]
    for r in json.load(open(f'{OUT}/roads.json')):
        if r['m'] in('brique','asphalt','caniveau','kerbtop','sidewalk') and r['n']:
            v=np.frombuffer(f[r['p']:r['p']+r['n']*12].tobytes(),'<f4').reshape(-1,3)[np.frombuffer(f[r['ix']:r['ix']+r['i']*4].tobytes(),'<u4')].reshape(-1,3,3)[...,[0,2,1]]*[1,-1,1]+[OX,OY,0]
            v=v[shapely.contains_xy(z.buffer(6),*v.mean(1)[:,:2].T)]
            if len(v): T.append(v[shapely.area(shapely.polygons(v[...,:2]))>1e-4])
    T=np.concatenate(T); P=z.difference(shapely.union_all([shapely.union_all(shapely.buffer(shapely.polygons(T[...,:2]),.012)).buffer(-.012),*[b for b in(shapely.force_2d(shape(q['geometry'])).buffer(.02) for q in bd('batiment')) if b.intersects(z) and b.intersection(_mt).area<400]])).buffer(-.05).buffer(.05); P=max(getattr(P,'geoms',[P]),key=lambda q:q.area)
    a,b,c,d=P.bounds; t=np.concatenate([trottoirs.triangule(shapely.intersection(P,shapely.box(x,y,x+1,y+1))) for x in np.arange(np.floor(a),c) for y in np.arange(np.floor(b),d)]).reshape(-1,2); xz=lambda q:[[round(float(x-OX),3),round(float(OY-y),3)] for x,y in q]
    J=dict(contour=xz(P.simplify(.05).exterior.coords[:-1]),tri=xz(t)); z_=None
    if extra: z_=extra(P,T.reshape(-1,3)); J['y']=[round(float(v),3) for v in z_(t)]
    json.dump(J,open(f'{OUT}/{nom}.json','w'),separators=(',',':')); print(nom,': dalle %.0f m2'%P.area); return P,z_
def station(): return _dalle(STATION,'station')[0]
# stations de lavage (app/lavage.js) : zone ; altitudes admises du trottoir auquel la dalle se raccorde ; acces, ou rien ne barre le trottoir
LAVAGES=[dict(zone=[(-1024,212),(-1012.6,211.6),(-1007.8,215.6),(-1004.6,218),(-1000,219.8),(-997.6,222.2),(-992.6,224.2),(-990,227.5),(-989,233),(-999,240),(-1006,238)],alt=(165.6,166.9),plat=1,acces=[(-1022,211),(-1012,211),(-992,240),(-1002,244)]),      # avenue Prince Rainier III
         dict(zone=[(-598.6,692.6),(-591.9,695.3),(-582.2,702.4),(-588,705),(-598,714),(-606,711),(-603,700)],alt=(22.8,23.25),acces=[(-601,716),(-600,708),(-584,700),(-584,707)]),      # pointe de la place du Canton
         # poste de douane (app/douane.js), boulevard du General Leclerc
         dict(nom='douane',zone=[(-63.6,-373.2),(-66,-374.6),(-62.6,-380.2),(-60.2,-383.6),(-55.4,-383.2),(-50,-384.5),(-50,-364.5),(-54.6,-364.5),(-54.6,-368.4),(-57.6,-370.6),(-61.8,-371.9)],alt=(62.2,63.6),acces=[(0,0),(0,1),(1,1)]),
         # second poste de douane, boulevard du Jardin Exotique, adosse a la montagne prolongee (MONT)
         dict(nom='douane2',zone=[(-950.3,757),(-964.4,745.8),(-956,735.2),(-947,726.5),(-940,726.5),(-938.3,745),(-937.6,752),(-935.5,757.5),(-939.5,764.5),(-943,763.6)],alt=(124,127),acces=[(0,0),(0,1),(1,1)]),
         # grande douane et sa fourriere, boulevard Charles III, avant les tunnels
         dict(nom='douane3',zone=[(-949.1,1037.1),(-944.5,1030),(-944.5,991),(-956,991),(-959.8,1005),(-966,1026),(-972,1045),(-980.6,1069),(-981.4,1077),(-960.1,1072.5)],alt=(23.4,26.6),plat=1,acces=[(0,0),(0,1),(1,1)]),
         # petit poste, boulevard d'Italie : terrasse batie au-dessus du vallon, a la place d'un massif
         dict(nom='douane4',zone=[(915.7,-1568.6),(922.1,-1557.7),(914.9,-1552.6),(913.9,-1552.4),(906.8,-1564.6),(908.2,-1565)],alt=(52.9,53.75),plat=1,acces=[(0,0),(0,1),(1,1)],vide=[(916.5,-1569.5),(923,-1557),(915.4,-1552.4),(914.6,-1551.9),(907.3,-1564),(907.8,-1566)])]
# stations-service (app/stations.js) : repere (origine, axe u) commun avec le jeu ; d vers la rue
def _rep(o,a): c,s=a; return lambda L:[(round(o[0]+c*u-s*d,2),round(o[1]+s*u+c*d,2)) for u,d in L]
_S1,_S2,_S3,_S4=_rep((252.5,-840),(-.217,.976)),_rep((-360,178.7),(-.622,.783)),_rep((-1025.6,1094.4),(.449,-.893)),_rep((-1897,1846.5),(.994,-.11))
LAVAGES+=[dict(nom='essence0',dense=1,zone=[(258,-866.8),(266.6,-866.4),(263.5,-855),(258.5,-840),(255.5,-830),(252.5,-818),(250.2,-810.2),(247,-811),(243,-817),(241.5,-824),(243,-834),(246,-848),(250,-859)],alt=(53.2,55.2),plat=1),      # terre-plein de la place des Moulins
          dict(nom='essence1',dense=1,zone=[(-359,178.5),(-357.6,186.4),(-349.6,188.3),(-349.6,196.8),(-358.7,194.5),(-360.5,202.4),(-364,202.2),(-370,202.2),(-377.6,197.6),(-371,192),(-364,183)],alt=(4.2,7),plat=1),      # rue Grimaldi
          dict(nom='essence2',dense=1,zone=_S3([(.1,0),(19.4,0),(19.4,9),(10,9),(.1,10.5)]),alt=(26.1,27.1),plat=1),      # boulevard Charles III, cote sortie
          dict(nom='essence3',dense=1,zone=_S4([(-1,0),(18.1,0),(28.6,-1.6),(28.3,11.4),(-1,11.4)]),alt=(72.3,75),plat=1)]      # avenue du 3 Septembre, Cap-d'Ail
for L,v in zip(LAVAGES[-4:],(_S1([(-28.8,-8.6),(-17.5,-8.5),(-7.1,-7.5),(9.1,-6.1),(21.5,-5.7),(29.3,-5),(29.3,-.5),(26,3),(20,5),(9,5.4),(-16,4.5),(-24,2.4),(-28,-1.5)]),None,_S3([(-.2,-.5),(23.9,-.5),(23.9,4.9),(20.2,5.2),(20.2,6),(13,7.2),(-.2,7.2)]),_S4([(-1.5,-.4),(17.6,-.4),(17.6,9.6),(-1.5,9.6)]))):
    L['acces']=[(0,0),(0,1),(1,1)]
    if v: L['vide']=v
# immeubles inventes autour de la grande douane : contour (coordonnees du jeu), altitude du pied, hauteur, style et couleur de facade (06_buildings.py)
def _pd(u,d): return (-950-.296*u-.955*d,1040+.955*u-.296*d)      # repere du poste (app/douane.js)
def _le(s,o): return (-955-.342*s-.94*o,1066+.94*s-.342*o)        # le long de l'immeuble du sud
NEUFS=[dict(nom='Hôtel des douanes',p=[_pd(2,-2),_pd(22,-2),_pd(22,-9),_pd(2,-9)],base=24.3,h=10.6,style=1,col='#f0e6d2',use='Commercial et services'),
       dict(nom='',p=[(-943,996),(-932.6,996),(-932.6,1031),(-943,1031)],base=24.2,h=16.8,style=1,col='#ecd3a8',use='Résidentiel'),
       dict(nom='',p=[_le(14,1.6),_le(37,1.6),_le(37,12.4),_le(14,12.4)],base=24.7,h=19.2,style=0,col='#e9dcc4',use='Résidentiel'),
       dict(nom='',p=[_le(41,1.6),_le(58,1.6),_le(58,11),_le(41,11)],base=24.6,h=13.4,style=1,col='#e6c6a8',use='Résidentiel')]
def neufs(): return [shapely.Polygon([(a+OX,OY-b) for a,b in n['p']]) for n in NEUFS]
def nettoie():
    """retire des routes et des obstacles le massif que remplace un poste (LAVAGES, cle 'vide') ; relu a chaque passage de 07_terrain.py"""
    V=shapely.union_all([shapely.Polygon(L['vide']) for L in LAVAGES if 'vide' in L]); b=bytearray(open(f'{OUT}/roads.bin','rb').read()); n=0
    for r in json.load(open(f'{OUT}/roads.json')):
        if r['m'] in('asphalt','caniveau','brique','mark','kerb') or not r['n']: continue
        v=np.frombuffer(b,'<f4',r['n']*3,r['p']).reshape(-1,3); i=np.frombuffer(b,'<u4',r['i'],r['ix']).reshape(-1,3).copy(); c=v[i].mean(1); m=shapely.contains_xy(V,c[:,0],c[:,2])
        if m.any(): i[m]=i[m][:,:1]; b[r['ix']:r['ix']+r['i']*4]=i.astype('<u4').tobytes(); n+=int(m.sum())
    open(f'{OUT}/roads.bin','wb').write(b); T=json.load(open(f'{OUT}/terrasses.json')); k=0
    for c in 'gbm':
        S=[]
        for l in T.get(c,[]):
            if not shapely.LineString([p[:2] for p in l]).intersects(V): S.append(l); continue
            k+=1; q=[]
            for a,z in zip(l[:-1],l[1:]):
                if shapely.LineString([a[:2],z[:2]]).intersects(V):
                    if len(q)>1: S.append(q)
                    q=[]
                else: q=q+[z] if q else [a,z]
            if len(q)>1: S.append(q)
        if c in T: T[c]=S
    json.dump(T,open(f'{OUT}/terrasses.json','w'),separators=(',',':')); a=np.fromfile(f'{OUT}/plantes.bin','<f4').reshape(-1,6); m=degage(a[:,0],a[:,2],.6); a[~m].tofile(f'{OUT}/plantes.bin'); print('  massif retire : triangles',n,'obstacles',k,'plantes',int(m.sum()))
# montagne ajoutee a la place d'un immeuble absent : la falaise continue de la Moyenne Corniche jusqu'au boulevard du Jardin Exotique
MONT=[(-1012,768),(-1000,742),(-978,737),(-972,741),(-966.5,745.2),(-949.2,758.8),(-943,764),(-938.5,770),(-937.6,775),(-939.8,780.5),(-944,786),(-950,790.4),(-957,793.4),(-966,794.6),(-992,794.9),(-1012,793.4)]
# jardins au pied des immeubles inventes : contour, arbres
JARDINS=[([(-972.9,1076.4),(-980.7,1078.4),(-983.2,1096),(-986,1116),(-985.6,1116.5),(-980.6,1100.5),(-980.2,1096.5)],[(-978.2,1082),(-981,1090),(-983.6,1104),(-985.2,1111.5)]),
         ([(-943.4,1032.2),(-934.4,1032.2),(-939,1039.4),(-946,1041.6),(-947,1036.8)],[(-940,1034.6),(-943.6,1038.4)]),
         ([(-348.7,189.3),(-339.9,191.4),(-339.4,198.2),(-348.7,196)],[(-342.6,194.8)])]      # au pied du mur de la station de la rue Grimaldi
def jardins(g):
    """massifs d'arbustes et de fleurs ; relu a chaque passage de 07_terrain.py"""
    a=np.fromfile(f'{OUT}/plantes.bin','<f4').reshape(-1,6); R_=np.random.default_rng(7)
    for P,_ in JARDINS:
        P=shapely.Polygon(P); a=a[~shapely.contains_xy(P.buffer(.1),a[:,0],a[:,2])]; x0,z0,x1,z1=P.bounds; x,z=[q.ravel() for q in np.meshgrid(np.arange(x0,x1,.95),np.arange(z0,z1,.95))]; x=x+R_.uniform(-.3,.3,len(x)); z=z+R_.uniform(-.3,.3,len(z)); m=shapely.contains_xy(P.buffer(-.3),x,z); x,z=x[m],z[m]; n=len(x)
        t=np.where(np.sin(x*.9)+np.sin(z*.7)>.9,R_.integers(2,5,n),R_.integers(0,2,n)); a=np.r_[a,np.c_[x,sample(g,x+OX,OY-z),z,R_.uniform(.45,.8,n),R_.uniform(.4,1.05,n),t].astype('<f4')]; print('  jardin : plantes',n)
    a.astype('<f4').tofile(f'{OUT}/plantes.bin')
def arbres_jardins(g):
    p=np.array([q for _,A in JARDINS for q in A],float); n=len(p); x,y=p[:,0]+OX,OY-p[:,1]; return x,y,sample(g,x,y),np.linspace(5.6,7.2,n),np.full(n,1.9),np.full(n,4),np.tile([74,96,56],(n,1))
def _fen(m=6):
    a,b,c,d=shapely.Polygon(MONT).bounds; c0,c1=int((a-m+OX-X0)/R),int((c+m+OX-X0)/R); r0,r1=int((Y1-OY+b-m)/R),int((Y1-OY+d+m)/R); y,x=np.mgrid[r0:r1,c0:c1]; return slice(r0,r1),slice(c0,c1),X0+(x+.5)*R-OX,OY-Y1+(y+.5)*R
def _bruit(f,g,t):
    from scipy.ndimage import gaussian_filter
    n=gaussian_filter(np.random.default_rng(g).random(f).astype('f8'),t/R); return (n-n.mean())/n.std()
def montagne(g):
    """releve g : paroi raide au pied, bord decoupe, sommet bossele qui descend vers l'est ; se fond dans la falaise existante"""
    r,c,x,z=_fen(); P=shapely.Polygon(MONT); q=shapely.points(x,z); d=np.where(shapely.contains(P,q),shapely.distance(P.exterior,q),0.); f=x.shape
    e=np.clip(d/2.5,0,1); d=np.maximum(0,d+e*(1.5*_bruit(f,3,2.6)+.55*_bruit(f,5,1.))); t=np.clip(d/(8.5+1.6*_bruit(f,7,4.)).clip(5.5,13),0,1)
    h=151.-.2*np.maximum(0,x+990)+1.5*_bruit(f,11,4.5)+.35*_bruit(f,13,1.2); s=1-(1-t)**2.3; o=g[r,c].copy(); g[r,c]=np.maximum(o,o+(h-o)*s*(h>o)); print('  montagne : +%.1f m, %.0f m2'%((g[r,c]-o).max(),(d>0).sum()*R*R))
def mont(m=0.):
    """masque de la montagne sur toute la grille"""
    M=np.zeros((H,W),bool); r,c,x,z=_fen(14); M[r,c]=shapely.contains_xy(shapely.Polygon(MONT).buffer(m),x,z); return M
def dans_mont(x,z,m=0.): return shapely.contains_xy(shapely.Polygon(MONT).buffer(m),x,z)
def arbres_mont():
    """garrigue et pins du sommet : x, y (Lambert), altitude, hauteur, rayon, forme, couleur ; lit le sol de 07_terrain.py"""
    G=np.load(f'{RAW}/g_ter.npy',mmap_mode='r'); r,c,x,z=_fen(); g=np.array(G[r,c],'f8'); gy,gx=np.gradient(g,R); p=np.hypot(gx,gy); I=np.argwhere(dans_mont(x,z,-3.)&(p<.95)); n=np.random.default_rng(21); L=[]
    for i,j in I[n.permutation(len(I))]:
        k=n.choice([0,1,2],p=[.52,.3,.18]); h=[n.uniform(1.8,4.2),n.uniform(5.5,9),n.uniform(5,8)][k]; w=h*[.55,.42,.3][k]
        if all(np.hypot(x[i,j]-a[0],z[i,j]-a[1])>.75*(w+a[4]) for a in L): L.append((x[i,j],z[i,j],g[i,j],h,w,k,n.integers(-8,9)))
        if len(L)>=70: break
    a=np.array(L); col=np.clip(np.array([74,92,56])+a[:,6:7],0,255); return a[:,0]+OX,OY-a[:,1],a[:,2],a[:,3],a[:,4],a[:,5].astype(int),col
def degage(x,z,m=0.):
    """vrai la ou une station de lavage prend la place des arbres et des arbustes (coordonnees du jeu)"""
    return np.any([shapely.contains_xy(shapely.Polygon(L['zone']).buffer(m),x,z) for L in LAVAGES],0)
def acces(x,z): return np.any([shapely.contains_xy(shapely.Polygon(L['acces']),x,z) for L in LAVAGES],0)
def lavages(g):
    """aplanit le terrain sous les stations de lavage : un plan cale sur le bord des trottoirs, raccorde a leur hauteur exacte ; modifie g, renvoie la forme des dalles"""
    F=[]
    for k,L in enumerate(LAVAGES):
        def alt(P,V,L=L):
            if L.get('dense'): q=V.reshape(-1,3,3); V=np.concatenate([V]+[q*(1-k)+np.roll(q,1,1)*k for k in np.linspace(.04,.96,24)],None).reshape(-1,3)      # peu de sommets le long d'un trottoir droit : on lit aussi les aretes
            V=V[(V[:,2]>L['alt'][0])&(V[:,2]<L['alt'][1])]; V=V[shapely.distance(shapely.points(V[:,:2]),P)<.08]; V=np.unique(V.round(2),axis=0); c=V.mean(0); W_=np.linalg.svd(V[:,:2]-c[:2])[2][1]; W_=W_*np.sign(W_@(np.array(P.centroid.coords[0])-c[:2])); N_=np.r_[V,V+[*W_*9,0]] if L.get('plat') else V; A=lambda q:np.c_[q[:,:2]-c[:2],np.ones(len(q))]; s=np.linalg.lstsq(np.r_[A(N_),[[.6,0,0],[0,.6,0]]],np.r_[N_[:,2],0,0],rcond=None)[0]; e=V[:,2]-A(V)@s
            print('  plan',s.round(3),'ecart max au trottoir %.2f'%np.abs(e).max(),'points',len(V))
            def z(q): w=np.exp(-(np.hypot(q[:,None,0]-V[:,0],q[:,None,1]-V[:,1])/1.3)**2); return A(q)@s+(w@e)/(w.sum(1)+.05)
            return z
        P,z=_dalle(L['zone'],L.get('nom','lavage%d'%k),alt); q=P.buffer(.45); a,b,c,d=q.bounds; r0,r1,c0,c1=int((Y1-d)/R),int((Y1-b)/R)+2,int((a-X0)/R),int((c-X0)/R)+2; y,x=np.mgrid[r0:r1,c0:c1]; p=np.c_[X0+(x.ravel()+.5)*R,Y1-(y.ravel()+.5)*R]; m=shapely.contains_xy(q,*p.T); g[y.ravel()[m],x.ravel()[m]]=z(p[m]); F.append(P)
    return shapely.union_all(F)
