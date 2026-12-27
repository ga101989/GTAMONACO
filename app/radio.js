/* Autoradio : une station, dont les morceaux sont listés dans musique/liste.json. Elle joue en voiture, à la suite et en boucle,
   se met en pause hors de la voiture et reprend au même endroit. */
const $ = s => document.querySelector(s), A = new Audio(), lire = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, garder = (k, v) => { try { localStorage.setItem(k, v); } catch { } };
let L = [], nom = '', i = 0, bord = false, tb, vol = +lire('radioVol', .6), marche = lire('radio', 'oui') !== 'non', panne = 0; A.preload = 'none';
const joue = () => bord && marche && L.length > 0 && !document.hidden;
function niveau() { A.volume = Math.max(0, Math.min(1, vol * vol * (L[i]?.gain ?? 1))); }
function affiche() {
  const t = L[i]; if (!t) return; $('#radio').classList.toggle('coupe', !marche); $('#rt').textContent = marche ? t.titre : 'Radio coupée'; $('#rr').textContent = marche ? t.artiste : nom; $('#rj').setAttribute('aria-pressed', marche); $('#rj').setAttribute('aria-label', marche ? 'Couper la radio' : 'Allumer la radio');
  $('#ron').checked = marche; $('#rv').value = Math.round(vol * 100); $('#rvo').value = Math.round(vol * 100) + ' %'; document.querySelectorAll('#rl button').forEach((b, k) => b.setAttribute('aria-current', k === i));
}
function annonce() { const t = L[i], b = $('#station'); if (!t || !bord) return; $('#stn').textContent = nom; $('#stt').textContent = t.titre; $('#sta').textContent = t.artiste; b.classList.add('vu'); clearTimeout(tb); tb = setTimeout(() => b.classList.remove('vu'), 4500); }
function applique(annoncer) {
  const t = L[i]; if (!t) return; const u = new URL('musique/' + t.fichier, location.href).href; if (A.src !== u && joue()) A.src = u; niveau(); if (joue()) { A.play().then(() => { panne = 0; }).catch(e => { if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') console.warn('Radio :', e.message); }); if (annoncer) annonce(); } else { A.pause(); if (!bord || !marche) $('#station').classList.remove('vu'); } affiche();
}
export function choisir(k) { if (!L.length) return; i = (k + L.length) % L.length; marche = true; garder('radio', 'oui'); if (A.src) A.currentTime = 0; applique(true); }
export const suivant = () => choisir(i + 1);
export function basculer(v = !marche) { marche = v; garder('radio', v ? 'oui' : 'non'); applique(v); }
/* b : le joueur est au volant */
export function enVoiture(b) { $('#radio').hidden = !b || !L.length; if (b === bord) return; bord = b; applique(b); }
A.addEventListener('ended', suivant); A.addEventListener('error', () => { if (!A.src) return; console.warn('Morceau illisible :', L[i]?.fichier); if (++panne < L.length) suivant(); else { $('#rt').textContent = 'Morceau illisible'; } });
document.addEventListener('visibilitychange', () => applique(false)); addEventListener('pointerdown', () => { if (joue() && A.paused) applique(false); }); addEventListener('keydown', () => { if (joue() && A.paused) applique(false); });
export async function charger() {
  const r = await fetch('musique/liste.json'); if (!r.ok) throw Error(r.status); const j = await r.json(); nom = j.station; L = j.titres; $('#rn').textContent = nom;
  $('#rl').replaceChildren(...L.map((t, k) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('b'), a = document.createElement('span'); b.type = 'button'; s.textContent = t.titre; a.textContent = t.artiste; b.append(s, a); b.onclick = () => choisir(k); li.append(b); return li; }));
  $('#rj').onclick = () => { basculer(); $('#rj').blur(); }; $('#rs').onclick = () => { suivant(); $('#rs').blur(); }; $('#ron').onchange = e => basculer(e.target.checked); $('#rv').oninput = e => { vol = e.target.value / 100; garder('radioVol', vol); niveau(); affiche(); }; $('#radio').hidden = !bord; applique(false);
}
export const etat = () => ({ A, L, i, marche, bord, vol });
