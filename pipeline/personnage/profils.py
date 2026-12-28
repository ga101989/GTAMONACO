"""Paramètres communs à Blender, à l'export et à l'habillage."""
import argparse
from pathlib import Path

PROFILS = {
    'akira': dict(fichier='personnage.glb', suffixe='', style='akira', barbe=True, lunettes=True, chaine=True,
                  macro=dict(age=.52,muscle=.60,weight=.68,proportions=.62,height=.52,
                             race={'asian':.12,'caucasian':.58,'african':.30}),
                  cibles={'head-fat-incr':.45,'head-round':.25,'head-square':.15,'nose-width3-incr':.35,'nose-point-width-incr':.35,'nose-volume-incr':.20,'nose-hump-incr':.15,'*cheek-volume-incr':.25,'chin-width-incr':.25,'mouth-upperlip-volume-incr':.10,'mouth-lowerlip-volume-incr':.2,'neck-scale-horiz-incr':.25}),
    'axel': dict(fichier='axel.glb', suffixe='_axel', style='axel', barbe=False, lunettes=False, chaine=False, taille=1.79,
                 macro=dict(age=.35,muscle=.56,weight=.60,proportions=.53,height=.54,
                            race={'asian':0.,'caucasian':1.,'african':0.}),
                 cibles={'head-oval':.50,'head-fat-incr':.17,'head-invertedtriangular':.19,
                         'head-scale-horiz-decr':.20,'*cheek-volume-incr':.20,
                         '*ear-wing-decr':.17,'*ear-shape-round':.09,'*ear-trans-down':.08,
                         'nose-scale-depth-incr':.08,'nose-point-width-incr':.27,
                         'nose-width3-incr':.20,'nose-nostrils-width-incr':.20,
                         'nose-trans-down':.12,'nose-flaring-incr':.10,
                         'chin-width-decr':.14,'chin-prominent-incr':.06,
                         'chin-height-incr':.48,'chin-jaw-drop-incr':.16,
                         '*eye-height2-incr':.18,'*eye-scale-incr':.48,'*eye-trans-out':.09,
                         '*eye-eyefold-up':.20,'*eye-corner1-down':.82,
                         '*eye-corner2-up':.10,'*eye-height3-decr':.29,
                         'eyebrows-trans-up':.58,'eyebrows-angle-up':.04,
                         'mouth-angles-down':.05,'mouth-scale-horiz-incr':.50,
                         'mouth-upperlip-height-incr':.10,'mouth-lowerlip-volume-incr':.14,
                         'mouth-cupidsbow-incr':.15,'mouth-trans-down':.18,
                         'mouth-trans-backward':.18,'neck-scale-horiz-incr':.23,
                         'measure-shoulder-dist-incr':.18})
}

def options(args, fichiers=False):
    p=argparse.ArgumentParser()
    p.add_argument('--perso',choices=PROFILS,default='akira')
    if fichiers:
        p.add_argument('fbx',nargs='*')
    return p.parse_args(args)

def corps(profil):
    return Path(__file__).parent/'donnees'/('corps'+profil['suffixe']+'.npz')
