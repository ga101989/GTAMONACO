"""Emprise de chaque morceau de la ville : ajoute "bb" [x0,y0,z0,x1,y1,z1] aux index app/data/*_l.json, pour que app/zones.js sache où est
un morceau sans le charger, et vérifie que chaque morceau tient en un seul bloc du .bin (il est lu par extrait).   python3 19_zones.py"""
import json, math, os
import numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'data', '')
def morceaux(n, j):
    if n == 'terrain_l': return [t[k] for t in j['tiles'] for k in ('h', 'lo')] + j['far']
    return [o for k in ('walls', 'roofs', 'balc') for o in j.get(k, [])] if n == 'buildings_l' else j
def bloc(o):
    d = [o[k] for k in ('p', 'nr', 'u', 'a', 'c', 'd', 'mn') if k in o]
    if 'l' in o: return min(d + [x[0] for x in o['l']]), max(x[0] + x[1] * (4 if o.get('b', 1) else 2) for x in o['l'])
    return min(d + [o['ix']]), o['ix'] + o['i'] * 4
for n in ('terrain_l', 'roads_l', 'buildings_l', 'balconies_l'):
    b = np.memmap(D + n + '.bin', dtype=np.uint8, mode='r'); j = json.load(open(D + n + '.json')); B = []
    for o in morceaux(n, j):
        s, e = bloc(o); B.append((s, e)); P = np.frombuffer(b[o['p']:o['p'] + o['n'] * 12].tobytes(), np.float32).reshape(-1, 3)
        o['bb'] = [math.floor(v * 100) / 100 for v in P.min(0).tolist()] + [math.ceil(v * 100) / 100 for v in P.max(0).tolist()]
    B.sort(); assert all(x[1] <= y[0] for x, y in zip(B, B[1:])) and all(x[0] % 4 == 0 for x in B) and B[-1][1] <= len(b), n + ' : morceaux mêlés'
    json.dump(j, open(D + n + '.tmp', 'w'), separators=(',', ':')); os.replace(D + n + '.tmp', D + n + '.json'); print(f'{n:12} {len(B):5} morceaux  {len(b) / 1e6:6.1f} Mo')
