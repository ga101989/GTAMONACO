"""Lumière précalculée (light baking) : ce que chaque point de la ville reçoit du ciel et des surfaces voisines, calculé une fois pour toutes.
lumiere.bin : 4 hauteurs au-dessus du sol (HA) × 1200 × 1100 mailles de 4 m × 4 octets = part de ciel visible vers +x, +z, -x, -z.
              Pour chaque maille, 32 rayons de 220 m parcourent la grille d'occultation (sol et immeubles pleins, occ.bin).
rebond.bin  : 600 × 550 mailles de 8 m × 4 octets = couleur moyenne (sRGB) des façades et du sol alentour, celle de la lumière renvoyée.
Lus par app/lumiere.js. À relancer après 14_carte.py."""
import json, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from common import OUT
Image.MAX_IMAGE_PIXELS = None; t0 = time.time(); HA = (.6, 4., 12.3, 35.); NZ, NX = 1200, 1100; AZ = 32
occ = np.fromfile(f'{OUT}/occ.bin', '<u2').reshape(2400, 2200).astype('f4') / 50 - 50
hg = np.fromfile(f'{OUT}/height1m.bin', '<u2').reshape(4800, 4400).astype('f4') / 50 - 40
G = hg.reshape(NZ, 4, NX, 4)[:, 1:3, :, 1:3].mean((1, 3))      # sol au centre de la maille, comme groundH() du jeu
sol = np.maximum(occ, -40); plein = sol.reshape(NZ, 2, NX, 2).max((1, 3))
D = []; d = 3.
while d < 220: D.append(d); d += max(2., d * .16)
cz, cx = np.meshgrid(np.arange(NZ) * 2 + 1, np.arange(NX) * 2 + 1, indexing='ij')      # centre de maille, en mailles de 2 m
Z = [G + h for h in HA]
def azimut(a):
    s, c = np.sin(a), np.cos(a); T = [np.zeros((NZ, NX), 'f4') for _ in HA]
    for d in D:
        i = np.clip(np.floor(cx + s * d / 2).astype('i4'), 0, 2199); j = np.clip(np.floor(cz + c * d / 2).astype('i4'), 0, 2399); h = sol[j, i]
        for k, z in enumerate(Z): np.maximum(T[k], (h - z) / d, out=T[k])
    return [1 / (1 + t * t) for t in T]      # part du ciel restée visible dans cette direction (cosinus carré de l'horizon)
A = (np.arange(AZ) + .5) / AZ * 2 * np.pi
with ThreadPoolExecutor(8) as ex: V = list(ex.map(azimut, A))
Q = np.zeros((len(HA), NZ, NX, 4), 'f4'); P = np.zeros(4)
for a, v in zip(A, V):
    for q, w in enumerate((np.sin(a), np.cos(a), -np.sin(a), -np.cos(a))):
        if w > .01:
            P[q] += w
            for k in range(len(HA)): Q[k, ..., q] += w * v[k]
Q /= P.astype('f4')
for k, z in enumerate(Z):      # dans un immeuble, la valeur de la rue la plus proche : rien ne déborde sur les façades
    dedans = plein > z + .3; i = nd.distance_transform_edt(dedans, return_distances=False, return_indices=True); Q[k] = Q[k][i[0], i[1]]
    for q in range(4): Q[k, ..., q] = nd.gaussian_filter(Q[k, ..., q], .55)
np.clip(np.round(Q * 255), 0, 255).astype('u1').tofile(f'{OUT}/lumiere.bin')
# ---------- couleur renvoyée
lin = lambda c: (c / 255.) ** 2.2
j = json.load(open(f'{OUT}/buildings.json')); B = np.memmap(f'{OUT}/buildings.bin', 'u1', 'r'); mur = np.zeros((600, 550, 4))
for o in j['walls']:
    n = o['n']; p = B[o['p']:o['p'] + n * 12].view('f4').reshape(-1, 4, 3); c = B[o['c']:o['c'] + n * 4].reshape(-1, 4, 4)[:, 0, :3]
    l = np.hypot(p[:, 1, 0] - p[:, 0, 0], p[:, 1, 2] - p[:, 0, 2]); s = l * np.abs(p[:, 2, 1] - p[:, 1, 1]).clip(0, 25); m = p.mean(1); x = ((m[:, 0] + 2200) / 8).astype(int).clip(0, 549); z = ((m[:, 2] + 2400) / 8).astype(int).clip(0, 599)
    np.add.at(mur, (z, x), np.c_[lin(c.astype('f8')) * s[:, None], s])
im = np.asarray(Image.open(f'{OUT}/sol.png').convert('RGB').resize((550, 600), Image.BOX)).astype('f4') / 255
vert, pave, sable = im[..., 0:1], im[..., 1:2], im[..., 2:3]; base = np.array([.17, .165, .155]); terre = base * (1 - vert) + np.array([.10, .145, .045]) * vert; terre = terre * (1 - pave * .6) + np.array([.42, .38, .32]) * pave * .6; terre = terre * (1 - sable) + np.array([.5, .42, .3]) * sable
mur = np.stack([nd.gaussian_filter(mur[..., k], 1.6) for k in range(4)], -1); terre = np.stack([nd.gaussian_filter(terre[..., k], 1.2) for k in range(3)], -1); w = np.clip(mur[..., 3:] / 90, 0, .7); C = terre * (1 - w) + mur[..., :3] / np.maximum(mur[..., 3:], 1e-6) * w
np.concatenate([np.clip(np.round(C.clip(0, 1) ** (1 / 2.2) * 255), 0, 255), np.full((600, 550, 1), 255)], -1).astype('u1').tofile(f'{OUT}/rebond.bin')
print('lumière', Q.shape, 'ciel visible moyen', [round(float(q.mean()), 2) for q in Q], '| %.0f s' % (time.time() - t0))
if '--image' in sys.argv: Image.fromarray(np.vstack([(Q[0].mean(-1) * 255).astype('u1')[500:950, 250:1050], ((C[250:475, 125:525].clip(0, 1) ** (1 / 2.2)) * 255).astype('u1').repeat(2, 0).repeat(2, 1).mean(-1).astype('u1')])).save(sys.argv[-1])
