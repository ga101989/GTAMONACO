"""Publie la carte : copie dans app/ville/<date>/ les fichiers que lit le jeu, puis change app/ville/version.json d'un seul coup.
Le jeu lit les .bin par extraits : sans dossier par version, une partie ouverte mélangerait l'ancien index et le nouveau fichier.
Les trois dernières versions sont gardées pour les parties en cours.   python3 20_publier.py"""
import json, os, re, shutil, subprocess, sys, time
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app'); D = os.path.join(A, 'data'); V = os.path.join(A, 'ville')
F = [n + e for n in ('terrain_l', 'roads_l', 'buildings_l', 'balconies_l', 'props', 'trees') for e in ('.json', '.bin')] + ['bmeta.json', 'boats.json', 'signs.json', 'graph.json', 'ilots.json', 'terrasses.json', 'place.json', 'lumiere.bin', 'rebond.bin', 'station.json', 'lavage0.json', 'lavage1.json', 'douane.json','douane2.json', 'douane3.json', 'douane4.json', 'essence0.json', 'essence1.json', 'essence2.json', 'essence3.json', 'plantes.bin', 'toits.bin', 'herbe.bin', 'carte.json', 'sol.png', 'sol_loin.png', 'height1m.bin', 'bmask.bin', 'occ.bin', 'trot.bin']
for n in ('terrain_l', 'roads_l', 'buildings_l', 'balconies_l'):      # sans les boîtes posées par 19_zones.py, le jeu ne s'ouvre pas
    if '"bb"' not in open(os.path.join(D, n + '.json')).read(): sys.exit(f'publication refusée : {n} sans index de zones, relancer 19_zones.py')
v = time.strftime('%Y%m%d-%H%M%S'); d = os.path.join(V, v); os.makedirs(d + '.tmp')
for n in F:
    s, c = os.path.join(D, n), os.path.join(d + '.tmp', n)
    if sys.platform != 'darwin' or subprocess.run(['cp', '-c', s, c], stderr=subprocess.DEVNULL).returncode: shutil.copyfile(s, c)      # copie instantanée sur APFS
os.rename(d + '.tmp', d); json.dump({'v': v}, open(os.path.join(V, 'version.tmp'), 'w')); os.replace(os.path.join(V, 'version.tmp'), os.path.join(V, 'version.json'))
for o in sorted(n for n in os.listdir(V) if re.fullmatch(r'\d{8}-\d{6}', n))[:-3]: shutil.rmtree(os.path.join(V, o))
print('version publiée :', v, '|', round(sum(os.path.getsize(os.path.join(d, n)) for n in F) / 1e6), 'Mo')
