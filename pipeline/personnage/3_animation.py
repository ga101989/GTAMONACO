"""Blender : lit des FBX Mixamo (Without Skin) et ecrit donnees/anim_<nom>.npz"""
import bpy,numpy as np,sys,os
S=os.path.dirname(os.path.abspath(__file__))+'/donnees/'; C=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
for f in sys.argv[sys.argv.index('--')+1:]:
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f); r=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; s=bpy.context.scene; a=bpy.data.actions[0]; a0,a1=map(int,a.frame_range); W=r.matrix_world; N=[b.name for b in r.data.bones]
    def base(M): M=np.array(M); return C@M[:3,:3]/np.linalg.norm(M[:3,:3],axis=0), C@M[:3,3]
    T=[base(W@b.matrix_local) for b in r.data.bones]; R=[];P=[]
    for i in range(a0,a1+1): s.frame_set(i); q=[base(W@r.pose.bones[n].matrix) for n in N]; R.append([x[0] for x in q]); P.append([x[1] for x in q])
    o=S+'anim_'+os.path.splitext(os.path.basename(f))[0].lower().replace(' ','_')+'.npz'; np.savez(o,noms=np.array(N),parents=np.array([N.index(b.parent.name) if b.parent else -1 for b in r.data.bones]),R0=np.array([x[0] for x in T]),P0=np.array([x[1] for x in T]),R=np.array(R),P=np.array(P),fps=s.render.fps); P=np.array(P); print('A',o,a0,a1,s.render.fps,'hanches',P[0][0].round(3),P[-1][0].round(3),'rest',T[0][1].round(3))
