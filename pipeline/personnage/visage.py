"""Lissage local du contour de la tête, en conservant les coutures UV et le rig."""
import numpy as np


def arrondir(v, triangles, normales, uv, poids):
    # Les arêtes à cheval sur deux îlots UV doivent subir le même déplacement.
    points, origine = np.unique(v, axis=0, return_inverse=True)
    origine = origine.ravel()
    x, y, z = points.T
    oreilles = (np.abs(x) > .070) & (y > 1.610) & (y < 1.700) & (z < .095)
    contour = (y > 1.550) & ((np.abs(x) > .036) | (y > 1.720))
    aretes = np.stack([triangles, np.roll(triangles, -1, axis=1)], axis=2)
    aretes, index = np.unique(np.sort(aretes.reshape(-1, 2), axis=1), axis=0, return_inverse=True)
    a, b = origine[aretes].T
    longueur = np.linalg.norm(points[a] - points[b], axis=1)
    diviser = ((oreilles[a] & oreilles[b]) |
               (contour[a] & contour[b] & (longueur > .009)))
    # Lisser les oreilles avec la moyenne des sommets voisins.
    voisins = np.unique(np.vstack([np.c_[a,b], np.c_[b,a]]), axis=0)
    somme = np.zeros_like(points)
    np.add.at(somme, voisins[:,0], points[voisins[:,1]])
    moyenne = somme / np.maximum(1, np.bincount(voisins[:,0], minlength=len(points)))[:,None]
    points[oreilles] += .43 * (moyenne - points)[oreilles]
    # Arrondir le lobe sans décaler son attache.
    lobe = np.clip((1.646-y)/.020,0,1)**2 * np.clip((np.abs(x)-.078)/.012,0,1)
    points[oreilles,0] -= .004*np.sign(x[oreilles])*lobe[oreilles]
    points[oreilles,1] += .002*lobe[oreilles]
    v = points[origine]
    # Refermer les interstices submillimétriques entre les bords des lèvres.
    u = np.abs(v[:,0]) / .030
    ligne = 1.603 + .0013*np.exp(-((u-.35)/.26)**2) - .0015*u**2
    bouche = (u < 1.05) & (v[:,2] > .150) & (np.abs(v[:,1]-ligne)<.008)
    pression = np.exp(-((v[bouche,1]-ligne[bouche])/.003)**2)
    v[bouche,1] += .00055 * pression * normales[bouche,1]
    # Placer les milieux entre les plans tangents des deux extrémités.
    i, j = aretes[diviser].T
    delta = v[j] - v[i]
    n = normales[i] + normales[j]
    n /= np.maximum(1e-8, np.linalg.norm(n, axis=1, keepdims=True))
    courbure = ((normales[j] - normales[i]) * delta).sum(1, keepdims=True)
    milieu = (v[i]+v[j])*.5 + n*courbure*.125
    ids = np.where(diviser, len(v)+np.cumsum(diviser)-1, -1)
    coupes = ids[index.reshape(-1,3)]
    faces = []
    for (a,b,c), (ab,bc,ca) in zip(triangles, coupes):
        if ab == bc == ca == -1:
            faces.append((a,b,c))
        elif min(ab,bc,ca) >= 0:
            faces.extend(((a,ab,ca), (b,bc,ab), (c,ca,bc), (ab,bc,ca)))
        else:
            # Tourner le triangle pour que la première arête soit coupée et la dernière intacte.
            while ab < 0 or ca >= 0:
                a,b,c = b,c,a
                ab,bc,ca = bc,ca,ab
            faces.append((a,ab,c))
            if bc < 0:
                faces.append((ab,b,c))
            else:
                faces.extend(((ab,b,bc), (ab,bc,c)))
    return (np.vstack([v,milieu]), np.asarray(faces), np.vstack([normales,n]),
            np.vstack([uv,(uv[i]+uv[j])*.5]), np.vstack([poids,(poids[i]+poids[j])*.5]))


# Relevés de face sur les photos : x>0 est la gauche d'Axel (droite de l'image).
GRAINS = [(-.0355, 1.584, .0011), (-.0150, 1.583, .0010), (-.0560, 1.571, .0010), (.0125, 1.5715, .0008),
          (-.0410, 1.556, .0010), (-.0690, 1.541, .0016)]


def pas(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def sourcil(p):
    """Distance signée (positive dedans) au contour d'un sourcil fourni, presque droit."""
    x, y = np.abs(p[..., 0]), p[..., 1]
    bas = np.interp(x, [.015, .024, .038, .048, .057, .0645], [1.6925, 1.6930, 1.6950, 1.6952, 1.6912, 1.6860])
    haut = np.interp(x, [.015, .024, .038, .048, .057, .0645], [1.7000, 1.7035, 1.7053, 1.7038, 1.6972, 1.6880])
    return np.minimum(np.minimum(y-bas, haut-y), np.minimum((x-.0155)*.6, (.0635-x)*.6))


def deplace(p):
    """Retouches de la forme, en mètres, appliquées ensemble à la peau, aux yeux et aux cheveux."""
    q = p.copy()
    x, y, z = p.T
    a, s = np.abs(x), np.sign(x)
    tete = pas(1.545, 1.575, y)
    # Crâne plus large au-dessus des tempes.
    q[:, 0] += x*.045*pas(1.690, 1.735, y)*pas(.13, .06, z)*tete
    q[:, 0] += x*.020*pas(1.690, 1.735, y)*pas(.06, .13, z)*tete
    # Oreilles plus grandes et décollées.
    o = pas(.079, .092, a)*pas(1.612, 1.625, y)*pas(1.712, 1.702, y)*pas(.105, .09, z)
    q[:, 0] += s*.0055*o
    q[:, 1] += (y-1.660)*.10*o
    # Bouche remontée, commissures en léger sourire.
    b = np.exp(-(a/.034)**4-((y-1.601)/.016)**2)*pas(.10, .13, z)
    q[:, 1] += .0020*b
    coin = np.exp(-((a-.029)/.009)**2-((y-1.602)/.009)**2)*pas(.10, .13, z)
    q[:, 1] += .0021*coin
    q[:, 0] += s*.0010*coin
    # Bout du nez plus rond.
    nez = np.exp(-((y-1.643)/.009)**2-((z-.186)/.012)**2-(a/.016)**4)
    q[:, 0] += x*.13*nez
    # Pommettes et joues pleines.
    j = np.exp(-((a-.047)/.018)**2-((y-1.640)/.020)**2)*pas(.08, .12, z)
    q[:, 0] += s*.0010*j
    q[:, 2] += .0016*j
    return q


def remodele(v, t, n):
    """Déplace les sommets et transforme les normales par la jacobienne du déplacement."""
    haut = v[:, 1] > 1.54
    p, e = v[haut], 1e-5
    J = np.stack([(deplace(p+e*u)-deplace(p-e*u))/(2*e) for u in np.eye(3)], -1)
    m = np.linalg.solve(J.transpose(0, 2, 1), n[haut][..., None])[..., 0]
    v, n = v.copy(), n.copy()
    v[haut] = deplace(p)
    n[haut] = m/np.maximum(1e-9, np.linalg.norm(m, axis=1, keepdims=True))
    return v, t, n
