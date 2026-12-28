"""Personnage principal : corps MakeHuman (CC0) habille et coiffe par le calcul, squelette et animations Mixamo.
   python 18_personnage.py                          refait app/modeles/personnage.glb
   python 18_personnage.py --perso axel             refait app/modeles/axel.glb
   python 18_personnage.py ~/Downloads/Walking.fbx  ajoute d'abord une animation Mixamo (Running, Walking ou Idle ; FBX, Without Skin)
Le corps lui-meme (personnage/1_corps.py puis 2_export.py) ne se refait qu'avec Blender et l'extension MPFB."""
import os,shutil,subprocess,sys
ICI=os.path.dirname(os.path.abspath(__file__)); D=os.path.join(ICI,'personnage'); BL=os.environ.get('BLENDER') or shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
sys.path.insert(0,D)
from profils import PROFILS,options
args=options(sys.argv[1:],fichiers=True)
F=[os.path.abspath(os.path.expanduser(f)) for f in args.fbx]
for f in F:
    if os.path.basename(f).lower() not in('running.fbx','walking.fbx','idle.fbx'): sys.exit('Nom attendu : Running.fbx, Walking.fbx ou Idle.fbx — recu '+os.path.basename(f))
    if not os.path.exists(f): sys.exit('Fichier introuvable : '+f)
if F: subprocess.run([BL,'-b','--factory-startup','--python-exit-code','1','-P',os.path.join(D,'3_animation.py'),'--',*F],check=True,stdout=subprocess.DEVNULL)
subprocess.run([sys.executable,os.path.join(D,'4_habille.py'),os.path.join(ICI,'..','app','modeles',PROFILS[args.perso]['fichier']),'--perso',args.perso],check=True)
