"""Coiffure et sourcils d'Axel : dessus mi-long relevé puis balayé vers sa gauche, côtés courts, sourcils poil à poil."""
import numpy as np
from PIL import Image, ImageDraw

COLONNES = 8


def pas(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def norme(v):
    return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def texture(rng):
    """Huit colonnes, chacune d'une nuance de châtain : longues mèches en haut, poils courts en bas."""
    N, w = 2048, 2048//COLONNES
    A, C = Image.new('L', (N, N), 0), Image.new('RGB', (N, N), (66, 50, 39))
    da, dc = ImageDraw.Draw(A), ImageDraw.Draw(C)
    nuances = np.array([(62, 46, 35), (74, 56, 43), (84, 64, 48), (94, 72, 54), (70, 52, 40), (90, 69, 53), (80, 60, 46), (97, 75, 57)])
    for col in range(COLONNES):
        dc.rectangle((col*w, 0, col*w+w-1, N), fill=tuple(int(c*.8) for c in nuances[col]))
        for y0, y1, nb in ((0, N*.75, 105), (N*.75+6, N-4, 46)):
            for _ in range(nb):
                a = np.clip(rng.normal(0, .22), -.44, .44)
                t = np.linspace(0, 1, 40)
                fin = rng.uniform(.62, 1)
                x = col*w+w*(.5+a*(1-.55*t**1.5)+.035*np.sin(rng.uniform(0, 6.3)+rng.uniform(1.5, 4)*t))
                y = y0+(y1-y0)*t*fin
                clair = rng.uniform(.72, 1.28)
                e0 = rng.uniform(3, 6.5)
                for i in range(39):
                    # Racine plus sombre, pointe éclaircie et effilée.
                    teinte = tuple(int(min(255, c*clair*(.80+.58*t[i]))) for c in nuances[col])
                    e = max(1, round(e0*(1-.8*t[i]**2.5)))
                    trait = [(x[i], y[i]), (x[i+1], y[i+1])]
                    da.line(trait, 255, e)
                    dc.line(trait, teinte, e+3)
    C.putalpha(A)
    return C.resize((1024, 1024), Image.LANCZOS)


def ruban(piece, poids, nom, C, H, largeur, colonne, court, tour, rng):
    """Bandes de triangles le long des courbes C (n,k,3), orientées par les normales H du crâne."""
    n, k = C.shape[:2]
    tg = norme(np.gradient(C, axis=1))
    lat = norme(np.cross(H, tg))
    up = norme(np.cross(tg, lat))
    a = rng.normal(0, tour, n)[:, None, None]
    lat = lat*np.cos(a)+up*np.sin(a)
    T = np.linspace(0, 1, k)
    e = largeur[:, None]*np.interp(T, [0, .2, .7, 1], [.65, 1, .85, .25])[None]/2
    V = np.stack([C-lat*e[..., None], C+lat*e[..., None]], 2)
    # Les normales suivent surtout le volume de la coiffure : lumière douce, sans facettes.
    N = np.stack([.55*H+.45*up-.40*lat, .55*H+.45*up+.40*lat], 2)
    miroir = rng.random(n) < .5
    U = np.empty((n, k, 2, 2))
    U[:, :, 0, 0] = ((colonne+np.where(miroir, .97, .03))/COLONNES)[:, None]
    U[:, :, 1, 0] = ((colonne+np.where(miroir, .03, .97))/COLONNES)[:, None]
    U[..., 1] = ((.757+.238*T) if court else (.003+.744*T))[None, :, None]
    q = np.arange(n)[:, None]*k*2+np.arange(k-1)[None]*2
    F = np.stack([np.stack([q, q+2, q+1], -1), np.stack([q+1, q+2, q+3], -1)], 2).reshape(-1, 3)
    piece(nom, V.reshape(-1, 3), F, norme(N.reshape(-1, 3)), U.reshape(-1, 2), np.repeat(poids(C[:, 0]), k*2, 0))


def courbes(r, surface, direction, longueur, hauteur, k):
    """Avance dans la direction voulue, à la hauteur voulue au-dessus du crâne ; longueur conservée."""
    _, n = surface(r)
    C, H = [r-n*.0008], [n]
    for i in range(1, k):
        t = i/(k-1)
        d = direction(C[-1], t)
        d = norme(d-n*(d*n).sum(1)[:, None])
        q = C[-1]+d*(longueur/(k-1))[:, None]
        s, n = surface(q)
        q = q+n*(hauteur(t)-s)[:, None]
        q = C[-1]+norme(q-C[-1])*(longueur/(k-1))[:, None]
        s, n = surface(q)
        q = q+n*np.maximum(0, .0008-s)[:, None]
        C.append(q)
        H.append(n)
    return np.stack(C, 1), np.stack(H, 1)


def coiffe_axel(seme, surface, m_chev, piece, poids, rng):
    dessus = lambda q: pas(1.722, 1.746, q[..., 1]-.10*np.maximum(0, np.abs(q[..., 0])-.05))
    # --- côtés et nuque : courts, denses, couchés vers le bas et l'arrière
    r = seme(lambda q: pas(-.001, .004, m_chev(q))*(1-.85*dessus(q))*pas(.128, .112, q[:, 2]), 7800)
    bas = pas(.030, .004, m_chev(r))
    lg = (.015-.006*bas)*rng.uniform(.75, 1.25, len(r))
    ht = (.0026-.0018*bas)*rng.uniform(.5, 1.3, len(r))
    alea = rng.normal(0, .16, r.shape)
    avant = pas(.05, .09, r[:, 2])
    dir_ = lambda q, t: np.c_[0*bas, -1+0*bas, -.55+.35*avant]+alea
    C, H = courbes(r, surface, dir_, lg, lambda t: ht*pas(0, .6, t), 3)
    ruban(piece, poids, 'meches', C, H, rng.uniform(.0022, .0040, len(r)), rng.choice([0, 1, 4, 6], len(r)), True, .25, rng)
    # --- dessus : des mèches guides, et des rubans qui s'y rassemblent vers la pointe
    zone = lambda q: pas(.0005, .004, m_chev(q))*dessus(q)
    g = seme(zone, 330)
    r = np.vstack([seme(zone, 3600), seme(lambda q: zone(q)*pas(.105, .135, q[:, 2])*pas(.022, .006, m_chev(q)), 9000)[:800]])
    k = 8
    def trace(r, ident, bruit):
        x, y, z = r.T
        front = pas(.075, .140, z)
        bord = pas(.030, .070, np.abs(x))
        # Plus long devant ; la mèche monte à la racine puis tombe vers sa gauche et l'arrière.
        lg = (.030+.026*front)*(1-.38*bord)*ident[:, 0]
        ht = (.0036+.0078*front)*(1-.45*bord)*(1+.30*np.tanh(x/.03))*ident[:, 1]
        cote = np.where(x < -.045, .35, 1.)
        def direction(q, t):
            tourne = pas(.0, .75, t)
            d = np.c_[(.35+.95*tourne)*cote+ident[:, 2], .95*front*(1-t)**2-.30*bord*t, -.95-.10*front+.75*tourne*front]
            return d+bruit
        relief = lambda t: ht*np.sin(np.pi*min(1, .12+.62*t))**.8*pas(-.05, .30, t)
        return courbes(r, surface, direction, lg, relief, k)
    ident = np.c_[rng.uniform(.80, 1.18, len(g)), rng.uniform(.62, 1.22, len(g)), rng.normal(0, .24, len(g))]
    G, _ = trace(g, ident, np.zeros_like(g))
    d2 = ((r[:, None, ::1]-g[None])**2).sum(-1)
    i = d2.argmin(1)
    C, H = trace(r, ident[i]*np.c_[rng.uniform(.85, 1.1, len(r)), rng.uniform(.55, 1.08, len(r)), np.ones(len(r))], rng.normal(0, .07, r.shape))
    T = np.linspace(0, 1, k)[None, :, None]
    C = C+(G[i]-C)*.62*pas(.1, 1., T)
    # Aucune mèche ne retombe sur le front.
    net = ~((m_chev(C) < -.0005) & (C[..., 2] > .09)).any(1)
    C, H, i = C[net], norme(H[net]), i[net]
    r = r[net]
    ton = rng.integers(0, COLONNES, len(g))[i]
    ton = np.where(rng.random(len(r)) < .3, rng.integers(0, COLONNES, len(r)), ton)
    ruban(piece, poids, 'meches', C, H, rng.uniform(.0024, .0052, len(r)), ton, False, .30, rng)
    # --- épis : quelques cheveux libres, surtout sur le côté gauche
    e = seme(lambda q: zone(q)*(.15+.85*pas(.01, .05, q[:, 0])), 130)
    ident = np.c_[rng.uniform(.95, 1.35, len(e)), rng.uniform(1., 1.7, len(e)), rng.normal(0, .5, len(e))]
    C, H = trace(e, ident, rng.normal(0, .18, e.shape))
    ruban(piece, poids, 'meches', C, H, rng.uniform(.0008, .0018, len(e)), rng.integers(0, 5, len(e)), False, .3, rng)


def sourcils_axel(seme, surface, piece, poids, rng):
    from visage import sourcil
    r = seme(lambda q: pas(-.0004, .0016, sourcil(q))*(q[:, 2] > .10), 24000)[:620]
    x, s = np.abs(r[:, 0]), np.sign(r[:, 0])
    # À la tête du sourcil les poils montent ; ils se couchent ensuite vers la tempe.
    couche = pas(.014, .036, x)
    d0 = np.c_[s*(.25+.95*couche), 1-1.05*couche-.45*pas(.045, .065, x), 0*x]+rng.normal(0, .16, r.shape)
    lg = (.0062+.0018*couche)*(1-.45*pas(.048, .062, x))*rng.uniform(.7, 1.15, len(r))   # plus courts vers la tempe
    ht = rng.uniform(.0006, .0016, len(r))
    C, H = courbes(r, surface, lambda q, t: d0, lg, lambda t: ht*pas(0, .5, t), 4)
    ruban(piece, poids, 'poils', C, H, rng.uniform(.0005, .0009, len(r)), rng.choice([3, 5, 7], len(r)), True, .2, rng)
