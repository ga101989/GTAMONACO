"""Cadre commun : tout est en Lambert-93 (EPSG:2154), altitudes NGF-IGN69."""
import os
RAW = os.environ.get("MONACO_RAW", os.path.join(os.path.dirname(__file__), "..", "raw"))
OUT = os.path.join(os.path.dirname(__file__), "..", "app", "data")
# emprise detaillee (m)
X0, Y0, X1, Y1 = 1054200, 6300800, 1058600, 6305600
# origine locale de la scene
OX, OY = 1056400, 6303200
# emprise du fond de paysage
FX0, FY0, FX1, FY1 = 1048400, 6297200, 1064400, 6313200
LONLAT_BBOX = (7.394, 43.714, 7.455, 43.764)

ELARGIR=2.      # facteur sur la largeur des chaussees (1 = largeur estimee d'apres l'IGN et le nombre de voies)
