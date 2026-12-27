#!/bin/sh
# Reconstruit toutes les données : MONACO_RAW=<dossier sources> PY=<python> sh build_all.sh [etape de depart]
set -e; cd "$(dirname "$0")"; PY=${PY:-python3}
for s in 03_network 03b_tetes 04_roads 05_signs; do $PY $s.py; done
$PY 07_terrain.py & t=$!; $PY 08b_sol.py pres & u=$!; $PY 08b_sol.py loin & l=$!
$PY 06_buildings.py; $PY 06c_openings.py; $PY 08_details.py; wait $t $u $l
$PY 09_check.py & a=$!; $PY 10_gabarit.py --perce; wait $a; $PY 08c_arbres.py; $PY 08c_arbres.py --controle
$PY 11_roulement.py & a=$!; $PY 10b_pietons.py; $PY 12_tunnels.py; wait $a
$PY 14_carte.py & a=$!; node 15_alleger.mjs; wait $a; $PY 22_lumiere.py
$PY 23_toits.py & a=$!; $PY 25_herbe.py; wait $a
$PY 19_zones.py; $PY 20_publier.py
