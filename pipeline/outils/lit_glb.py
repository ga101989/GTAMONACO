"""Lecture minimale d'un fichier GLB : triangles en coordonnees du modele, matieres, images."""
import json,struct,numpy as np
CT={5120:'<i1',5121:'<u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def lire(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c=NC[a['type']]; d=np.dtype(CT[a['componentType']]); st=v.get('byteStride') or c*d.itemsize; o=v.get('byteOffset',0)+a.get('byteOffset',0)
        if st==c*d.itemsize: r=np.frombuffer(B,d,a['count']*c,o).reshape(-1,c)
        else: r=np.ndarray((a['count'],c),d,B,o,(st,d.itemsize))
        r=np.array(r); return r/np.iinfo(d).max if a.get('normalized') else r
    def M(d):
        if 'matrix' in d: return np.array(d['matrix'],float).reshape(4,4).T
        m=np.eye(4); s=d.get('scale',[1,1,1]); x,y,z,w=d.get('rotation',[0,0,0,1]); m[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*np.array(s); m[:3,3]=d.get('translation',[0,0,0]); return m
    R=[]
    def go(i,P):
        d=j['nodes'][i]; m=P@M(d)
        if 'mesh' in d:
            for p in j['meshes'][d['mesh']]['primitives']:
                if p.get('mode',4)!=4: continue
                v=acc(p['attributes']['POSITION']).astype(float); t=acc(p['indices']).reshape(-1,3).astype(int) if 'indices' in p else np.arange(len(v)).reshape(-1,3); uv=acc(p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else None; cl=acc(p['attributes']['COLOR_0']).astype(float) if 'COLOR_0' in p['attributes'] else None; uv1=acc(p['attributes']['TEXCOORD_1']) if 'TEXCOORD_1' in p['attributes'] else None; nn=acc(p['attributes']['NORMAL']).astype(float) if 'NORMAL' in p['attributes'] else None
                with np.errstate(all='ignore'): R.append(dict(n=d.get('name',''),m=p.get('material',-1),v=v@m[:3,:3].T+m[:3,3],t=t,uv=uv,uv1=uv1,cl=cl,nn=None if nn is None else nn@np.linalg.inv(m[:3,:3]) if abs(np.linalg.det(m[:3,:3]))>1e-30 else nn,flip=np.linalg.det(m[:3,:3])<0))
        for c in d.get('children',[]): go(c,m)
    for r in j['scenes'][j.get('scene',0)]['nodes']: go(r,np.eye(4))
    def img(i): v=j['bufferViews'][j['images'][i]['bufferView']]; return B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]
    return j,R,img
