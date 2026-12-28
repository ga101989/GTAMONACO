import bpy,sys,os,time,math
from mathutils import Vector
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from profils import PROFILS,options
profil=PROFILS[options(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []).perso]
S=os.environ['MAKEHUMAN'].rstrip('/')+'/'   # dossier des donnees MakeHuman
T0=time.time()
from bl_ext.user_default.mpfb.services.humanservice import HumanService as H
from bl_ext.user_default.mpfb.services.targetservice import TargetService as T
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
m=T.get_default_macro_info_dict(); m.update(gender=1.,**profil['macro'])
b=H.create_human(macro_detail_dict=m,feet_on_ground=True)
def cible(n,w):
    for s in(['l-','r-'] if n[0]=='*' else ['']):
        f=T.target_full_path(s+n.lstrip('*')); assert f,n; T.load_target(b,f,weight=w)
for n,w in profil['cibles'].items(): cible(n,w)
rig=H.add_builtin_rig(b,'mixamo')
D=S+'data/'
obs={}
for k,p,t in(('tenue','clothes/male_casualsuit06/male_casualsuit06.mhclo','Clothes'),('chaussures','clothes/shoes05/shoes05.mhclo','Clothes'),('yeux','eyes/high-poly/high-poly.mhclo','Eyes'),('cils','eyelashes/eyelashes01/eyelashes01.mhclo','Eyelashes'),('sourcils','eyebrows/eyebrow001/eyebrow001.mhclo','Eyebrows')):
    o=H.add_mhclo_asset(D+p,b,asset_type=t,subdiv_levels=0); o.name=k; obs[k]=o
H.set_character_skin(D+'skins/young_caucasian_male/young_caucasian_male.mhmat',b,skin_type='GAMEENGINE')
b.name='corps'; bpy.ops.wm.save_as_mainfile(filepath=S+'base'+profil['suffixe']+'.blend')
for o in bpy.data.objects: print('OB',o.name,o.type,[round(x,3) for x in o.dimensions],len(o.data.vertices) if o.type=='MESH' else [b.name for b in o.data.bones][:8],[ (q.name,q.type) for q in o.modifiers])
print('T',time.time()-T0)
