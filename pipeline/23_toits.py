"""Equipement des toits : app/data/toits.bin, huit float32 par objet (x, y, z, cap, longueur, hauteur, largeur, genre + graine/1000).
Position, taille et orientation viennent du LiDAR (ce qui depasse du toit modelise) ; piscines et verdure, de la photo aerienne. Le genre
est deduit de la forme et du toit. Ce que le laser ne voit pas (petits appareils) est tire au sort, toujours pareil, sur les toits plats restes nus.
Le dessin de chaque objet est genere dans le jeu par app/toits.js.   python3 23_toits.py [apercu.png x z]"""
from common import *
import json, sys, time, numba as nb
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import place
SOUCHE, CLIM, EDICULE, VERDURE, PISCINE, TOURELLE, ANTENNE, SOLAIRE, LANTERNEAU = range(9); t0 = time.time(); rng = np.random.default_rng(23)
@nb.njit(cache=True)
def ras(T, C, Z, I, H, W):
    for k in range(len(T)):
        (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = T[k]; d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-6: continue
        for r in range(max(0, int(np.ceil(min(y0, y1, y2) - .5))), min(H - 1, int(np.floor(max(y0, y1, y2) - .5))) + 1):
            for c in range(max(0, int(np.ceil(min(x0, x1, x2) - .5))), min(W - 1, int(np.floor(max(x0, x1, x2) - .5))) + 1):
                x = c + .5; y = r + .5; a = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d; e = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d
                if a < -1e-6 or e < -1e-6 or a + e > 1 + 1e-6: continue
                z = z0 + a * (z1 - z0) + e * (z2 - z0)
                if z > Z[r, c]: Z[r, c] = z; I[r, c] = C[k]
# toits tels que le jeu les affiche ; matiere : 1 plat, 2 tuile ; +2 si le pan est en pente
J = json.load(open(f'{OUT}/buildings.json'))['roofs']; D = np.memmap(f'{OUT}/buildings.bin', 'u1', 'r'); Z = np.full((H, W), -1e3, 'f4'); I = np.zeros((H, W), 'u1')
for o in J:
    n = o['n']; p = np.frombuffer(D[o['p']:o['p'] + n * 12].tobytes(), 'f4').reshape(-1, 3, 3).astype('f8'); c = np.frombuffer(D[o['c']:o['c'] + n * 4].tobytes(), 'u1').reshape(-1, 3, 4)[:, 0, 3]
    q = np.stack([(p[..., 0] + OX - X0) / R, (p[..., 2] + Y1 - OY) / R, p[..., 1]], -1); u = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); s = np.hypot(u[:, 0], u[:, 1]) / R / np.maximum(np.abs(u[:, 2]) / R / R, 1e-9) * 1.
    s = np.hypot(u[:, 0], u[:, 1]) / np.maximum(np.abs(u[:, 2]), 1e-9) / R; ras(q, np.where(c > 100, 2, 1).astype('u1') + 2 * (s > .12).astype('u1'), Z, I, H, W)
toit = I > 0; tuile = (I == 2) | (I == 4); plat = I == 1; bord = nd.distance_transform_edt(toit & (nd.maximum_filter(Z, 3) - Z < 1.5)) * R; mns = np.load(f'{RAW}/g_mns.npy', mmap_mode='r'); d = np.where(toit, mns - Z, 0).astype('f4'); print('toits', round(toit.sum() * R * R / 1e4, 1), 'ha', round(time.time() - t0, 1), 's')
def ouvre(d, n):      # base locale du toit : ouverture, sans tenir compte de l'exterieur
    return nd.maximum_filter(np.where(toit, nd.minimum_filter(np.where(toit, d, 1e3), n), -1e3), n)
base = ouvre(d, 17); fin = ouvre(d, 7); hp = np.where(toit & (bord > .6), d - base, 0); hf = np.where(toit & (bord > .6), d - fin, 0)
im = np.load(f'{RAW}/ortho04.npy', mmap_mode='r'); K = im.shape[0] / H; ii = np.minimum((np.arange(H) * K + K / 2).astype(int), im.shape[0] - 1); jj = np.minimum((np.arange(W) * K + K / 2).astype(int), im.shape[1] - 1)
ys, xs = np.nonzero(toit); rgb = np.zeros((H, W, 3), 'u1'); rgb[ys, xs] = im[ii[ys], jj[xs]][:, :3]; r_, g_, b_ = [rgb[..., k].astype('f4') for k in range(3)]
vert = toit & (g_ > r_ * 1.06) & (g_ > b_ * 1.12) & (g_ < 150); eau = toit & (b_ > r_ * 1.22) & (g_ > r_ * 1.18) & (b_ > 90) & (g_ > 90) & (bord > .6)
gy, gx = np.gradient(nd.gaussian_filter(toit.astype('f4'), 1.)); t_ = np.arctan2(gy, gx) * 4; m_ = np.hypot(gx, gy); cx, cy = [nd.gaussian_filter(m_ * f(t_), 14.) for f in (np.cos, np.sin)]; del t_, m_
axe = lambda r, c: float(np.arctan2(cy[r, c], cx[r, c]) / 4)      # direction des facades alentour, a un quart de tour pres
def cale(a, r, c, tol=.45): k = axe(r, c); q = k + round((a - k) / (np.pi / 2)) * np.pi / 2; return q if abs(a - q) < tol else a
O = []; pose = lambda x, y, z, a, l, h, w, g: O.append((x, y, z, a, l, h, w, g + rng.integers(1000) / 1000))
def monde(r, c): return (c + .5) * R + X0 - OX, (r + .5) * R - (Y1 - OY)
def forme(r, c):      # rectangle oriente qui contient les pixels : centre, cap, longueur, largeur, remplissage
    p = np.c_[c, r].astype('f8') * R; m = p.mean(0); q = p - m; best = None
    for a in np.linspace(0, np.pi / 2, 18, endpoint=False):
        u = q @ [np.cos(a), np.sin(a)]; v = q @ [-np.sin(a), np.cos(a)]; l, w = np.ptp(u) + R, np.ptp(v) + R
        if best is None or l * w < best[0]: best = (l * w, a, l, w, (u.max() + u.min()) / 2, (v.max() + v.min()) / 2)
    A, a, l, w, cu, cv = best; x, z = m + cu * np.array([np.cos(a), np.sin(a)]) + cv * np.array([-np.sin(a), np.cos(a)])
    if w > l: a += np.pi / 2; l, w = w, l
    return x + .5 * R + X0 - OX, z + .5 * R - (Y1 - OY), a, l, w, len(r) * R * R / A
pris = np.zeros((H, W), bool)
# 1. bleus de la photo : piscine (turquoise clair et uni) ou champ de panneaux solaires (bleu sombre et raye) ; verrieres et ardoises sont laissees
# de cote, comme les piscines d'OpenStreetMap, deja dans props.bin
_j = json.load(open(f'{OUT}/props.json')); _j = _j if isinstance(_j, list) else next(v for v in _j.values() if isinstance(v, list)); _d = np.memmap(f'{OUT}/props.bin', 'u1', 'r'); deja = cKDTree(np.concatenate([np.frombuffer(_d[q['p']:q['p'] + q['n'] * 12].tobytes(), '<f4').reshape(-1, 3)[:, [0, 2]] for q in _j if q['m'] == 'pool']))
lb, n = nd.label(nd.binary_opening(nd.binary_closing(eau & ~tuile, np.ones((3, 3))), np.ones((3, 3)))); nbp = 0
for k, s in enumerate(nd.find_objects(lb), 1):
    r, c = np.nonzero(lb[s] == k); A = len(r) * R * R
    if A < 9 or A > 420: continue
    r, c = r + s[0].start, c + s[1].start; x, z, a, l, w, f = forme(r, c)
    if f < .42 or w < 1.8: continue
    y = np.median(Z[r, c]); 
    if np.subtract(*np.percentile(Z[r, c], [90, 10])) > 1.2 or abs(np.median(d[r, c])) > 3.5: continue
    a = cale(a, int(r.mean()), int(c.mean()))
    k_ = rgb[r, c].astype('f4'); m = np.median(k_, 0); e = k_.mean(1).std(); bassin = m[2] >= 160 and m[2] >= 1.33 * m[0] and m[1] >= .93 * m[2]
    if bassin and deja.query([x, z])[0] > max(l, w) / 2 + 4 and not any(q[7] // 1 == PISCINE and np.hypot(q[0] - x, q[2] - z) < 12 for q in O): pose(x, y, z, a, l * .95, .3, w * .95, PISCINE); nbp += 1
    elif not bassin and m[2] <= 142 and m[1] < .96 * m[2] and e > 6 and f > .55 and np.hypot(x - 200, z + 170) > 75: pose(x, y, z, a, l, .5, w, SOLAIRE)
    pris[r, c] = True
pris = nd.binary_dilation(pris, iterations=3)
# 2. gros volumes (cages d'escalier, machineries d'ascenseur), puis petits (souches, climatiseurs, tourelles)
for grand, h, seuil in ((True, hp, 1.2), (False, hf, .38)):
    lb, n = nd.label(nd.binary_opening((h > seuil) & ~pris, np.ones((3, 3))) if grand else (h > seuil) & ~pris)
    for k, s in enumerate(nd.find_objects(lb), 1):
        r, c = np.nonzero(lb[s] == k); A = len(r) * R * R
        if A < (6 if grand else .5) or A > (75 if grand else 14): continue
        r, c = r + s[0].start, c + s[1].start; ba = np.median((base if grand else fin)[r, c]); hh = np.percentile(h[r, c], 80)
        if abs(ba) > 1.1 or hh > 5.5 or np.ptp(Z[r, c]) > 3: continue
        x, z, a, l, w, f = forme(r, c); a = cale(a, int(r.mean()), int(c.mean()), .8 if A < 3 else .45); y = np.median(Z[r, c]); T = tuile[r, c].mean() > .5; V = vert[r, c].mean() > .45
        if f < .5: continue
        if V and not T:
            for i in rng.permutation(len(r))[:max(1, int(A / 1.6))]: xx, zz = monde(r[i], c[i]); pose(xx, Z[r[i], c[i]], zz, rng.random() * 6.28, .55 + rng.random() * .5, min(2.2, max(.6, h[r[i], c[i]])), .55 + rng.random() * .5, VERDURE)
        elif grand:
            if T or f < .62 or w < 1.8: continue
            pose(x, y, z, a, l, hh, w, EDICULE)
        else:
            if l > (4.2 if T else 9) or l / w > 7 or (l > 2.6 and bord[r, c].max() < 1.6): continue      # long et au bord : acrotere ou egout, pas un appareil
            if T: pose(x, y, z, a, max(.7, l - .25), min(2.4, max(.8, hh * 1.25)), min(1., max(.5, w - .4)), SOUCHE)
            elif hh > 1.9: pose(x, y, z, a, max(.6, l - .2), hh, max(.6, w - .2), SOUCHE if A < 3 else EDICULE)
            else: pose(x, y, z, a, max(.7, l - .2), max(.6, hh), max(.45, w - .2), CLIM if hh > .55 and rng.random() < .7 else LANTERNEAU if l * w > 1.5 else TOURELLE)
        pris[r, c] = True
mesures = len(O)
# 3. ce que le laser ne voit pas : petits appareils par groupes alignes sur le toit, antennes, panneaux solaires
lb, n = nd.label(plat & (bord > .5)); libre = plat & (bord > 1.6) & ~nd.binary_dilation(pris, iterations=2) & (np.abs(d) < .6)
for k, s in enumerate(nd.find_objects(lb), 1):
    m = lb[s] == k; A = m.sum() * R * R
    if A < 60: continue
    r, c = np.nonzero(m & libre[s])
    if len(r) < 60: continue
    r, c = r + s[0].start, c + s[1].start; a = axe(int(np.median(r)), int(np.median(c))); u = np.array([np.cos(a), np.sin(a)]); v = np.array([-u[1], u[0]])
    Zl = Z; dedans = lambda x, z: libre[min(H - 1, max(0, int((z + Y1 - OY) / R))), min(W - 1, max(0, int((x + OX - X0) / R)))]; pris_ = []
    def tente(x, z, y, *q):
        if not dedans(x, z) or any((x - p) ** 2 + (z - o) ** 2 < .8 for p, o in pris_): return
        pris_.append((x, z)); pose(x, y, z, *q)
    N = rng.poisson(min(5, A / 170))
    for _ in range(N):
        i = rng.integers(len(r)); x, z = monde(r[i], c[i]); y = Z[r[i], c[i]]; t = rng.random()
        if t < .5:
            for j in range(rng.integers(2, 6)): tente(x + u[0] * j * 1.25, z + u[1] * j * 1.25, y, a, .95, .75, .42, CLIM)
        elif t < .78: tente(x, z, y, a, .5, .7, .5, TOURELLE)
        elif A > 220 and t < .88:
            for j in range(rng.integers(3, 8)):
                for q in range(2): tente(x + u[0] * j * 1.15 + v[0] * q * 2.1, z + u[1] * j * 1.15 + v[1] * q * 2.1, y, a, 1.05, .55, 1.7, SOLAIRE)
        else: tente(x, z, y, a, 1.6, .45, 1.1, LANTERNEAU)
E_ = np.array(O, 'f4').reshape(-1, 8); g = E_[:, 7].astype(int)
# antennes : sur une souche ou un edicule sur cinq
for i in np.nonzero(((g == SOUCHE) | (g == EDICULE)) & (rng.random(len(g)) < .2))[0]: o = E_[i]; pose(o[0], o[1] + o[5] * (1.0 if g[i] == EDICULE else .8), o[2], rng.random() * 6.28, 1, 1.8 + rng.random() * 1.4, 1, ANTENNE)
E_ = np.array(O, 'f4').reshape(-1, 8); E_ = E_[~place.degage(E_[:, 0], E_[:, 2], 1.)]; g = E_[:, 7].astype(int)
E_ = E_[np.lexsort((E_[:, 2] // 200, E_[:, 0] // 200))]; g = E_[:, 7].astype(int); E_.astype('<f4').tofile(f'{OUT}/toits.bin')
print('objets', len(E_), '| releves au laser ou sur photo', mesures, dict(zip('souches clims edicules verdure piscines tourelles antennes solaires lanterneaux'.split(), np.bincount(g, minlength=9).tolist())), round(E_.nbytes / 1e6, 2), 'Mo', round(time.time() - t0, 1), 's')
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    x, z = float(sys.argv[2]), float(sys.argv[3]); r, c = int((z + Y1 - OY) / R * K), int((x + OX - X0) / R * K); n = 220; a = Image.fromarray(np.asarray(im[r - n:r + n, c - n:c + n])[..., :3].astype('u1')).resize((1100, 1100)); D_ = ImageDraw.Draw(a); col = ['yellow', 'cyan', 'magenta', 'lime', 'blue', 'orange', 'white', 'navy', 'pink']; f = 1100 / (2 * n) * K / R
    for o in E_[(abs(E_[:, 0] - x) < 90) & (abs(E_[:, 2] - z) < 90)]:
        p = [((o[0] - x + (i * o[4] * np.cos(o[3]) - j * o[6] * np.sin(o[3])) / 2) * f + 550, (o[2] - z + (i * o[4] * np.sin(o[3]) + j * o[6] * np.cos(o[3])) / 2) * f + 550) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))]; D_.line(p, fill=col[int(o[7])], width=2)
    a.save(sys.argv[1])
