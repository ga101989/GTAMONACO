"""Blender + MPFB : base.blend -> donnees/corps.npz (maillages, poids, articulations)"""
import bpy,numpy as np,json,os
S=os.path.dirname(os.path.abspath(__file__))+'/donnees/'; C=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)   # Blender z haut -> y haut, face +z
rig=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]; names=[b.name for b in rig.data.bones]; Mw=np.array(rig.matrix_world)
out={'noms':np.array(names),'parents':np.array([names.index(b.parent.name) if b.parent else -1 for b in rig.data.bones]),'tetes':np.array([(Mw@np.r_[b.head_local,1])[:3]@C.T for b in rig.data.bones]),'bouts':np.array([(Mw@np.r_[b.tail_local,1])[:3]@C.T for b in rig.data.bones])}
for o in list(bpy.data.objects):
    if o.type!='MESH': continue
    for q in o.modifiers:
        if q.type=='ARMATURE': q.show_viewport=False
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh(preserve_all_data_layers=True,depsgraph=dg); me.calc_loop_triangles(); W=np.array(o.matrix_world); n=len(me.vertices)
    co=np.empty(n*3); me.vertices.foreach_get('co',co); co=(np.c_[co.reshape(-1,3),np.ones(n)]@W.T)[:,:3]@C.T; nl=len(me.loops); lv=np.empty(nl,int); me.loops.foreach_get('vertex_index',lv); uv=np.empty(nl*2); me.uv_layers[0].data.foreach_get('uv',uv); t=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('loops',t); no=np.empty(n*3); me.vertices.foreach_get('normal',no)
    w=np.zeros((n,len(names)),'f4'); gi={g.index:names.index(g.name) for g in o.vertex_groups if g.name in names}
    for v in me.vertices:
        for g in v.groups:
            if g.group in gi: w[v.index,gi[g.group]]=g.weight
    k=o.name; out.update({k+'_v':co,k+'_lv':lv,k+'_uv':uv.reshape(-1,2),k+'_t':t.reshape(-1,3),k+'_n':no.reshape(-1,3)@C.T,k+'_w':w}); print('M',k,n,len(t)//3,'sans poids',(w.sum(1)<.01).sum(),[ (m.name,[x.image.filepath for x in m.node_tree.nodes if x.type=='TEX_IMAGE' and x.image]) for m in o.data.materials if m])
np.savez(S+'corps.npz',**out)
