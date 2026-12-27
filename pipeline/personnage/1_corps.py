import bpy,sys,os,time,math
from mathutils import Vector
S=os.environ['MAKEHUMAN'].rstrip('/')+'/'   # dossier des donnees MakeHuman
T0=time.time()
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
m=T.get_default_macro_info_dict(); m.update(gender=1.,age=.52,muscle=.60,weight=.68,proportions=.62,height=.52,race={'asian':.12,'caucasian':.58,'african':.30})
b=H.create_human(macro_detail_dict=m,feet_on_ground=True)
def cible(n,w):
    for s in(['l-','r-'] if n[0]=='*' else ['']):
        f=T.target_full_path(s+n.lstrip('*')); assert f,n; T.load_target(b,f,weight=w)
for n,w in {'head-fat-incr':.45,'head-round':.25,'head-square':.15,'nose-width3-incr':.35,'nose-point-width-incr':.35,'nose-volume-incr':.20,'nose-hump-incr':.15,'*cheek-volume-incr':.25,'chin-width-incr':.25,'mouth-upperlip-volume-incr':.10,'mouth-lowerlip-volume-incr':.2,'neck-scale-horiz-incr':.25}.items(): cible(n,w)
rig=H.add_builtin_rig(b,'mixamo')
D=S+'data/'
obs={}
for k,p,t in(('tenue','clothes/male_casualsuit06/male_casualsuit06.mhclo','Clothes'),('chaussures','clothes/shoes05/shoes05.mhclo','Clothes'),('yeux','eyes/high-poly/high-poly.mhclo','Eyes'),('cils','eyelashes/eyelashes01/eyelashes01.mhclo','Eyelashes'),('sourcils','eyebrows/eyebrow001/eyebrow001.mhclo','Eyebrows')):
    o=H.add_mhclo_asset(D+p,b,asset_type=t,subdiv_levels=0); o.name=k; obs[k]=o
H.set_character_skin(D+'skins/young_caucasian_male/young_caucasian_male.mhmat',b,skin_type='GAMEENGINE')
b.name='corps'; bpy.ops.wm.save_as_mainfile(filepath=S+'base.blend')
for o in bpy.data.objects: print('OB',o.name,o.type,[round(x,3) for x in o.dimensions],len(o.data.vertices) if o.type=='MESH' else [b.name for b in o.data.bones][:8],[ (q.name,q.type) for q in o.modifiers])
print('T',time.time()-T0)
