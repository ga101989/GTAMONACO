"""Marche, saut et repos provisoires : gestes du premier personnage transposes sur le squelette Mixamo. Un FBX Mixamo du meme nom les remplace."""
import json,struct,sys,numpy as np
from scipy.spatial.transform import Rotation as Ro
S=sys.argv[1]; f=open(sys.argv[2],'rb').read(); n=struct.unpack('<I',f[12:16])[0]; J=json.loads(f[20:20+n]); B=f[28+n:]; T=np.load(S+'anim_running.npz'); NO=[str(x)[10:] for x in T['noms']]; PA=T['parents']; RT,PT=T['R0'],T['P0']; Z=np.load(S+'corps.npz'); X=[str(x) for x in Z['noms']]; IX={k:i for i,k in enumerate(NO)}
def acc(i): a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); return np.frombuffer(B,'<f4',a['count']*c,o).reshape(-1,c).astype('f8')
old=[J['nodes'][i] for i in J['skins'][0]['joints']]; on=[q['name'] for q in old]; op=[-1]*23
for i,q in enumerate(old):
    for c in q.get('children') or []: op[c]=i
ob=np.zeros((23,3))
for i in range(23): ob[i]=np.array(old[i]['translation'])+(ob[op[i]] if op[i]>=0 else 0)
def aligne(a,b): a,b=a/np.linalg.norm(a),b/np.linalg.norm(b); v=np.cross(a,b); q=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+q+q@q/(1+a@b)
SRC={'Hips':'hanches','Spine':'dos','Spine1':'dos','Spine2':'buste','Neck':'cou','Head':'tete','HeadTop_End':'tete'}; AL={k:np.eye(3) for k in SRC}
for c,g in(('Left','G'),('Right','D')):
    for a,b,x,y in(('Shoulder','Arm','epaule','bras'),('Arm','ForeArm','bras','avantbras'),('ForeArm','Hand','avantbras','main'),('Hand','HandMiddle1','main','doigts'),('UpLeg','Leg','cuisse','tibia'),('Leg','Foot','tibia','pied')): SRC[c+a]=x+g; AL[c+a]=aligne(PT[IX[c+b]]-PT[IX[c+a]],ob[on.index(y+g)]-ob[on.index(x+g)])
    m_=lambda k:Z['tetes'][X.index('mixamorig:'+k)]; AL[c+'Shoulder']=aligne(PT[IX[c+'Arm']]-PT[IX[c+'Shoulder']],m_(c+'Arm')-m_(c+'Shoulder'))   # epaules relachees
    for a,x in(('Foot','pied'),('ToeBase','orteils'),('Toe_End','orteils')): SRC[c+a]=x+g; AL[c+a]=np.eye(3)
R=T['R']; main={}   # doigts detendus : moyenne de ceux de la course Mixamo
for i,k in enumerate(NO):
    if 'Hand' in k and k[-1].isdigit(): main[i]=Ro.from_matrix(np.einsum('fji,fjk->fik',R[:,PA[i]],R[:,i])).mean().as_matrix()
sol=PT[IX['LeftFoot']][1]; H0=PT[0][1]-sol
for nom in('marche','saut','repos'):
    a=[q for q in J['animations'] if q['name']==nom][0]; fin=max(float(acc(s['input']).max()) for s in a['samplers']); fps=30; m=max(2,round(fin*fps)+1); t=np.linspace(0,fin,m); G=np.tile(np.eye(3),(m,23,1,1)); tr=np.tile(np.array(old[0]['translation']),(m,1))
    for c in a['channels']:
        s=a['samplers'][c['sampler']]; x,y=acc(s['input'])[:,0],acc(s['output']); i=J['skins'][0]['joints'].index(c['target']['node']); 
        if c['target']['path']=='translation':
            if i==0: tr=np.stack([np.interp(t,x,y[:,k]) for k in range(3)],1)
        else:
            for k in range(1,len(y)): y[k]*=np.sign(y[k]@y[k-1]) or 1
            q=np.stack([np.interp(t,x,y[:,k]) for k in range(4)],1); G[:,i]=Ro.from_quat(q).as_matrix()
    for i in range(23):
        if op[i]>=0: G[:,i]=G[:,op[i]]@G[:,i]
    O=np.zeros((m,len(NO),3,3)); k0=H0/(ob[0][1]-ob[on.index('piedG')][1])
    for i,k in enumerate(NO): O[:,i]=O[:,PA[i]]@main[i] if i in main else G[:,on.index(SRC[k])]@AL[k]@RT[i]
    # la colonne se plie en deux temps
    i=IX['Spine']; O[:,i]=np.stack([Ro.from_matrix(np.stack([G[q,0],G[q,1]])).mean().as_matrix() for q in range(m)])@RT[i]
    P=np.zeros((m,len(NO),3)); P[:,0]=np.c_[tr[:,0]*k0,(tr[:,1]-ob[on.index('piedG')][1])*k0+sol,tr[:,2]*k0]; np.savez(S+f'anim_secours_{nom}.npz',R=O,P=P,fps=(m-1)/fin); print(nom,m,round(fin,2))
