"""Masque des pelouses, un bit par metre carre : app/data/herbe.bin (meme grille que bmask.bin), puis un octet par metre carre
de pelouse, dans le meme ordre : ecart entre le sol affiche et height1m.bin (2 cm par unite), sans lequel l'herbe des talus serait enterree. Vegetation de sol.png, a plus d'un metre
des chaussees, trottoirs, allees, escaliers et immeubles, hors pentes raides et hors des ouvrages (stations, douanes). app/herbe.js y seme les touffes.   python3 25_herbe.py"""
from common import *
from PIL import Image
from scipy import ndimage as nd
import json, numba as nb, place
Image.MAX_IMAGE_PIXELS = None; s = np.asarray(Image.open(f'{OUT}/sol.png').convert('RGB')); h, w = s.shape[:2]; assert (h, w) == (4800, 4400)
bit = lambda n: np.unpackbits(np.fromfile(f'{OUT}/{n}.bin', 'u1'))[:h * w].reshape(h, w).astype(bool)
rue = np.load(f'{RAW}/g_road.npy', mmap_mode='r'); rue = np.asarray(rue[0::2, 0::2]) | np.asarray(rue[1::2, 1::2]) | np.asarray(rue[0::2, 1::2]) | np.asarray(rue[1::2, 0::2])
z = np.fromfile(f'{OUT}/height1m.bin', '<u2').reshape(h, w) / 50 - 40; gy, gx = np.gradient(z)
@nb.njit(cache=True)
def pose(P, z, M):      # mailles de 50 cm couvertes par un triangle construit pose sur le terrain ou au-dessus
    for k in range(len(P)):
        a, b, c = P[k]; d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
        if abs(d) < 1e-4: continue
        for r in range(max(0, int(min(a[2], b[2], c[2]) * 2 - .5)), min(9600, int(max(a[2], b[2], c[2]) * 2 + 1.5))):
            for q in range(max(0, int(min(a[0], b[0], c[0]) * 2 - .5)), min(8800, int(max(a[0], b[0], c[0]) * 2 + 1.5))):
                x = q / 2 + .25; y = r / 2 + .25; u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (y - a[2])) / d; v = ((b[0] - a[0]) * (y - a[2]) - (x - a[0]) * (b[2] - a[2])) / d
                if u >= -.02 and v >= -.02 and u + v <= 1.02 and a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]) > z[r >> 1, q >> 1] - .8: M[r >> 1, q >> 1] = True
@nb.njit(cache=True)
def sol(P, Z):      # altitude du terrain affiche au centre des mailles de 50 cm
    for k in range(len(P)):
        a, b, c = P[k]; d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
        if abs(d) < 1e-6: continue
        for r in range(max(0, int(np.ceil(min(a[2], b[2], c[2]) * 2 - .5))), min(9599, int(np.floor(max(a[2], b[2], c[2]) * 2 - .5))) + 1):
            for q in range(max(0, int(np.ceil(min(a[0], b[0], c[0]) * 2 - .5))), min(8799, int(np.floor(max(a[0], b[0], c[0]) * 2 - .5))) + 1):
                x = q / 2 + .25; y = r / 2 + .25; u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (y - a[2])) / d; v = ((b[0] - a[0]) * (y - a[2]) - (x - a[0]) * (b[2] - a[2])) / d
                if u >= -1e-6 and v >= -1e-6 and u + v <= 1.000001: Z[r, q] = max(Z[r, q], a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]))
Zt = np.full((2 * h, 2 * w), -1e3, 'f4'); D = np.memmap(f'{OUT}/terrain_l.bin', 'u1', 'r')
for t in json.load(open(f'{OUT}/terrain_l.json'))['tiles']:
    o = t['h']; p = np.frombuffer(D[o['p']:o['p'] + o['n'] * 12].tobytes(), '<f4').reshape(-1, 3).astype('f8') + [OX - X0, 0, Y1 - OY]; ix, i = o['l'][0]; e = 4 if o.get('b', 1) else 2; sol(p[np.frombuffer(D[ix:ix + i * e].tobytes(), f'<u{e}')].reshape(-1, 3, 3), Zt)
from scipy.ndimage import map_coordinates as mc
yy, xx = np.mgrid[0:2 * h, 0:2 * w].astype('f4'); E = Zt - mc(z, [yy / 2 - .25, xx / 2 - .25], order=1, mode='nearest'); E = E.reshape(h, 2, w, 2).transpose(0, 2, 1, 3).reshape(h, w, 4); del yy, xx; ec = E.mean(-1); lisse = (np.ptp(E, axis=-1) < .3) & (np.abs(ec) < 2.5)
dur = np.zeros((h, w), bool)
for f in ('roads', 'props'):
    D = np.memmap(f'{OUT}/{f}.bin', 'u1', 'r'); J = json.load(open(f'{OUT}/{f}.json')); J = J if isinstance(J, list) else next(v for v in J.values() if isinstance(v, list))
    for o in J:
        if o.get('m', '').startswith(('tunnel', 'garage', 'massif')): continue
        p = np.frombuffer(D[o['p']:o['p'] + o['n'] * 12].tobytes(), '<f4').reshape(-1, 3).astype('f8') + [OX - X0, 0, Y1 - OY]
        if 'ix' in o: e = 4 if o.get('b', 1) else 2; p = p[np.frombuffer(D[o['ix']:o['ix'] + o['i'] * e].tobytes(), f'<u{e}')]
        pose(p.reshape(-1, 3, 3), z, dur)
f = [nd.uniform_filter(s[..., k].astype('f4'), 3) for k in range(3)]; v = (f[0] > 122) & (f[1] < 118) & (f[2] < 118); v = nd.binary_opening(nd.binary_closing(v, np.ones((3, 3))), np.ones((2, 2)))      # memes seuils que sol() dans world.js, sans les trous d'un pixel
m = v & lisse & (z > .8) & (np.hypot(gx, gy) < .8) & ~nd.binary_dilation(rue.astype(bool) | bit('bmask') | bit('trot'), np.ones((3, 3))) & ~dur
yy, xx = np.nonzero(m); m[yy, xx] = ~place.degage(xx + X0 - OX + .5, yy - (Y1 - OY) + .5, 1.5); open(f'{OUT}/herbe.bin', 'wb').write(np.packbits(m).tobytes() + np.clip(np.round(ec[m] * 50), -127, 127).astype('i1').tobytes()); print('pelouses', round(m.sum() / 1e4, 1), 'ha ; ecart sol affiche (m), centiles 5 50 95 :', np.percentile(ec[m], [5, 50, 95]).round(2))
