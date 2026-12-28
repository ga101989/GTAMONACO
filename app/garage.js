/* Garage de l'accueil. La porte est posée sur une vraie façade du quai (PORTE) : la caméra y descend depuis le survol du port, le rideau se
   lève, et l'on entre dans une salle qui a sa propre scène et ses propres lumières. Tant que l'on est dehors, la salle n'est peinte que dans
   l'ouverture ; une fois dedans, la ville n'est plus dessinée du tout.
   Repère de la salle : origine au pied de la porte, x vers la droite de la façade, z vers la rue. */
import * as THREE from 'three';
export const PORTE = { x: -64.4, z: 84.78, a: .2669, w: 4.6, h: 2.85, s: .36 };
const ZC = -8.4, PAS = 7.4, FOND = -14.5, HAUT = 4.6, SOL = .01, RP = 2.85, v = new THREE.Vector3(), V = (x, y, z) => new THREE.Vector3(x, y, z);
const doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, tourPres = (a, b) => b + Math.round((a - b) / (2 * Math.PI)) * 2 * Math.PI;
/* ressort sans rebond : rejoint le but en T secondes environ en gardant la vitesse de départ */
function ressort(c, but, vit, T, dt) { const w = 2 / T, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x); for (const k of ['x', 'y', 'z']) { const d = c[k] - but[k], t = (vit[k] + w * d) * dt; vit[k] = (vit[k] - w * t) * e; c[k] = but[k] + (d + t) * e; } }
const toile = (w, h, f, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const TITRE = '"Avenir Next Condensed","Arial Narrow",Impact,sans-serif';
function beton(g, w, h) { let a = 7; const al = () => (a = a * 16807 % 2147483647) / 2147483647; g.fillStyle = '#85888a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { const x = al() * w, y = al() * h, r = 20 + al() * 110, k = al() > .5 ? 255 : 0; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, `rgba(${k},${k},${k},.05)`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } } for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${al() > .5 ? '255,255,255' : '0,0,0'},${.03 + al() * .09})`; g.fillRect(al() * w, al() * h, 1 + al() * 2, 1 + al() * 2); } }
/* vernis : une vague de peinture parcourt la carrosserie, l'ancienne teinte derrière elle */
export function vernis(m) {
  if (!m || m.userData.vague) return; const u = m.userData.vague = { uVag: { value: -9 }, uVieux: { value: new THREE.Color() } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZv=transformed.z+transformed.y*.35;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZv;uniform float uVag;uniform vec3 uVieux;').replace('#include <color_fragment>', '#include <color_fragment>\nif(uVag>-5.)diffuseColor.rgb=mix(uVieux,diffuseColor.rgb,smoothstep(-.02,.02,vZv-uVag));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif(uVag>-5.)totalEmissiveRadiance+=vec3(1.,.93,.84)*1.6*exp(-abs(vZv-uVag)*16.);'); }; m.customProgramCacheKey = () => 'vernis';
}
const peinture = x => x.mats.get('CarPaint') || x.mats.get('body');
export function cree({ R, cam, scene, rendu, ctl, noms, y, calme, voile, clic }) {
  const gs = new THREE.Scene(), salle = new THREE.Group(), dehors = new THREE.Group(), E = { phase: 'non', t: 0, p: 0, seul: false, onglet: 'vehicule', visage: false, choix: noms[0], regard: V(0, 1, -8), pos: V(0, 2, 3), fov: 40, ox: 0, oy: 0, libre: { g: 0, b: 0 } };
  for (const g of [salle, dehors]) { g.position.set(PORTE.x, y, PORTE.z); g.rotation.y = PORTE.a; g.updateMatrixWorld(true); } gs.add(salle); scene.add(dehors); dehors.visible = false;
  const boite = (g, w, h, d, m, x, yy, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, yy, z); g.add(o); return o; }, std = (color, roughness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  const { w: PW, h: PH, s: PS } = PORTE;
  /* ---------- façade : encadrement, enseigne, rideau */
  const cadre = std(0x2a2d30, .55, { metalness: .4 }); boite(dehors, .42, PH + .55, PS, cadre, -PW / 2 - .21, (PH + .55) / 2, PS / 2); boite(dehors, .42, PH + .55, PS, cadre, PW / 2 + .21, (PH + .55) / 2, PS / 2); boite(dehors, PW, .55, PS, cadre, 0, PH + .275, PS / 2);
  const mot = (t, w, h, taille, c = '#fff') => toile(w, h, g => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = c; g.font = `800 ${taille}px ${TITRE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + taille * .04); });
  const ens = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .44), new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveIntensity: 2.4, emissiveMap: mot('GARAGE', 640, 128, 118) })); ens.position.set(0, PH + .275, PS + .006); dehors.add(ens);
  const lames = toile(8, 256, g => { for (let i = 0; i < 2; i++) { const q = g.createLinearGradient(0, i * 128, 0, i * 128 + 128); q.addColorStop(0, '#5f6468'); q.addColorStop(.12, '#c9cdd0'); q.addColorStop(.55, '#a9aeb2'); q.addColorStop(.9, '#6d7276'); q.addColorStop(1, '#2b2e30'); g.fillStyle = q; g.fillRect(0, i * 128, 8, 128); } });
  const rideau = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH).translate(0, -PH / 2, 0), std(0xffffff, .5, { map: lames, metalness: .3 })); rideau.position.set(0, PH, PS - .06); dehors.add(rideau); const barre = boite(dehors, PW, .1, .07, cadre, 0, .05, PS - .06);
  const lueur = toile(128, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,240,220,.9)'); q.addColorStop(1, 'rgba(255,240,220,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(26, 0); g.lineTo(102, 0); g.lineTo(128, h); g.lineTo(0, h); g.fill(); });
  const nappe = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.7, 6.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lueur, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); nappe.position.set(0, .1, PS + 3.25); dehors.add(nappe);
  /* ---------- ouverture : perce l'image de la ville, la salle se peint dedans */
  const trou = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH).translate(0, PH / 2, 0), new THREE.ShaderMaterial({ depthFunc: THREE.AlwaysDepth, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `void main(){gl_FragDepth=${R.capabilities.reversedDepthBuffer ? '0.' : '1.'};gl_FragColor=vec4(.01,.01,.012,1.);}` })); trou.position.z = PS; trou.renderOrder = -9; trou.frustumCulled = false; salle.add(trou);
  /* ---------- salle */
  const tb = toile(512, 512, beton), mur = std(0x6d7175, .86, { map: tb }), sombre = std(0x17191b, .8), LX = Math.max(11, noms.length * PAS / 2 + 3.6); const uvm = (g, k = .25) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * k, p.getY(i) * k); return g; };
  const stands = noms.map((id, i) => ({ id, cx: (i - (noms.length - 1) / 2) * PAS, x: null, ang: 0, va: 0, lum: 0, r: null, neon: null, z: ZC - 12, eclat: 0 }));
  { // mur du fond, percé d'une travée par voiture
    const s = new THREE.Shape([new THREE.Vector2(-LX, 0), new THREE.Vector2(LX, 0), new THREE.Vector2(LX, HAUT), new THREE.Vector2(-LX, HAUT)]); for (const st of stands) s.holes.push(new THREE.Path([new THREE.Vector2(st.cx - 1.75, .001), new THREE.Vector2(st.cx - 1.75, 2.55), new THREE.Vector2(st.cx + 1.75, 2.55), new THREE.Vector2(st.cx + 1.75, .001)]));
    const m = new THREE.Mesh(uvm(new THREE.ShapeGeometry(s)), mur); m.position.z = FOND; salle.add(m);
    for (const sx of [-1, 1]) { const c = new THREE.Mesh(uvm(new THREE.PlaneGeometry(-FOND, HAUT)), mur); c.position.set(sx * LX, HAUT / 2, FOND / 2); c.rotation.y = -sx * Math.PI / 2; salle.add(c); }
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(2 * LX, -FOND).rotateX(Math.PI / 2), sombre); pf.position.set(0, HAUT, FOND / 2); salle.add(pf); const av = new THREE.Shape([new THREE.Vector2(-LX, 0), new THREE.Vector2(LX, 0), new THREE.Vector2(LX, HAUT), new THREE.Vector2(-LX, HAUT)]); av.holes.push(new THREE.Path([new THREE.Vector2(-PW / 2, .001), new THREE.Vector2(-PW / 2, PH), new THREE.Vector2(PW / 2, PH), new THREE.Vector2(PW / 2, .001)])); const af = new THREE.Mesh(uvm(new THREE.ShapeGeometry(av)).rotateY(Math.PI), mur); salle.add(af);
    for (const sx of [-1, 1]) { const j = new THREE.Mesh(new THREE.PlaneGeometry(PS, PH), cadre); j.position.set(sx * PW / 2, PH / 2, PS / 2); j.rotation.y = -sx * Math.PI / 2; salle.add(j); } const l = new THREE.Mesh(new THREE.PlaneGeometry(PW, PS).rotateX(Math.PI / 2), cadre); l.position.set(0, PH, PS / 2); salle.add(l);
    // bande rouge et blanche, couleurs de Monaco
    const ro = std(0xb3101f, .6), bl = std(0xdfe1e2, .6); const bande = (x0, x1) => { const w = x1 - x0; if (w > .1) { boite(salle, w, .16, .02, ro, (x0 + x1) / 2, 1.24, FOND + .012); boite(salle, w, .16, .02, bl, (x0 + x1) / 2, 1.08, FOND + .012); } }; let x0 = -LX; for (const st of stands) { bande(x0, st.cx - 1.95); x0 = st.cx + 1.95; } bande(x0, LX); for (const sx of [-1, 1]) { boite(salle, .02, .16, -FOND, ro, sx * (LX - .012), 1.24, FOND / 2); boite(salle, .02, .16, -FOND, bl, sx * (LX - .012), 1.08, FOND / 2); }
    const ti = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.28), new THREE.MeshStandardMaterial({ map: toile(1280, 256, g => { g.fillStyle = '#e6e7e6'; g.font = `800 236px ${TITRE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '26px'; g.fillText('MONACO', 653, 138); }), transparent: true, roughness: .7 })); ti.position.set(0, 3.55, FOND + .015); salle.add(ti);
    for (const st of stands) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.55, 8), std(0x1d2022, .9, { side: THREE.BackSide })); b.position.set(st.cx, 1.275, FOND - 4); salle.add(b); for (const s of [-1, 1]) boite(salle, .14, 2.69, .1, cadre, st.cx + s * 1.82, 1.345, FOND + .03); boite(salle, 3.78, .14, .1, cadre, st.cx, 2.62, FOND + .03); }
  }
  /* sol verni : reflet plan de la salle, plus fort en regard rasant */
  const M2 = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 2 }), uR = { tRef: { value: M2.texture }, mRef: { value: new THREE.Matrix4() } }, vc = new THREE.PerspectiveCamera();
  const miroite = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, uR); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRe;uniform mat4 mRef;').replace('#include <project_vertex>', '#include <project_vertex>\nvRe=mRef*modelMatrix*vec4(transformed,1.);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRe;uniform sampler2D tRef;').replace('#include <opaque_fragment>', 'vec2 rq=vRe.xy/vRe.w*.5+.5;vec3 rf=vec3(0.);for(int i=0;i<12;i++){float a=float(i)*2.39996,r=sqrt((float(i)+.5)/12.)*.0065;rf+=min(texture2D(tRef,rq+vec2(cos(a),sin(a)*1.6)*r).rgb,vec3(1.7));}rf/=12.;outgoingLight+=rf*(.13+.6*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'miroite'; return m; };
  const plat = [], ts = toile(512, 512, beton); ts.repeat.set(5, 5); const so = new THREE.Mesh(new THREE.PlaneGeometry(2 * LX, -FOND + 8 + PS).rotateX(-Math.PI / 2), miroite(std(0x34383b, .5, { map: ts, envMapIntensity: .25 }))); so.position.set(0, 0, (FOND - 8 + PS) / 2); salle.add(so); plat.push(so);
  const td = toile(1024, 1024, (g, w) => { const c = w / 2; g.fillStyle = '#4a4e51'; g.fillRect(0, 0, w, w); g.translate(c, c); g.strokeStyle = 'rgba(255,255,255,.05)'; for (let r = 30; r < c; r += 9) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.strokeStyle = 'rgba(235,236,234,.6)'; for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, l = i % 6 ? 14 : 34; g.lineWidth = i % 6 ? 3 : 6; g.beginPath(); g.moveTo(Math.cos(a) * (c - 22), Math.sin(a) * (c - 22)); g.lineTo(Math.cos(a) * (c - 22 - l), Math.sin(a) * (c - 22 - l)); g.stroke(); } });
  const halo = toile(256, 256, (g, w) => { const q = g.createRadialGradient(128, 128, 0, 128, 128, 128), r = RP / 4.2; q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(r - .12, 'rgba(255,255,255,0)'); q.addColorStop(r, 'rgba(255,238,215,.5)'); q.addColorStop(1, 'rgba(255,238,215,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
  for (const st of stands) {
    st.table = new THREE.Group(); st.table.position.set(st.cx, 0, ZC); salle.add(st.table); const d = new THREE.Mesh(new THREE.CircleGeometry(RP, 72).rotateX(-Math.PI / 2), miroite(std(0xffffff, .42, { map: td, metalness: .5, envMapIntensity: .3 }))); d.position.y = .006; st.table.add(d); plat.push(d);
    st.mr = new THREE.MeshBasicMaterial(); const an = new THREE.Mesh(new THREE.RingGeometry(RP, RP + .055, 96).rotateX(-Math.PI / 2), st.mr); an.position.set(st.cx, .012, ZC); salle.add(an); plat.push(an); st.mh = new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }); const ha = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 8.4).rotateX(-Math.PI / 2), st.mh); ha.position.set(st.cx, .016, ZC); salle.add(ha); plat.push(ha);
    st.mt = new THREE.MeshBasicMaterial(); for (const x of [-1.75, 0, 1.75]) { boite(salle, .16, .06, 6.6, st.mt, st.cx + x, HAUT - .22, ZC + .6); boite(salle, .24, .1, 6.7, sombre, st.cx + x, HAUT - .14, ZC + .6); }
    st.mb = new THREE.MeshBasicMaterial(); boite(salle, .08, .04, 7, st.mb, st.cx - 1.3, 2.5, FOND - 4); boite(salle, .08, .04, 7, st.mb, st.cx + 1.3, 2.5, FOND - 4);
    st.spot = new THREE.SpotLight(0xfff1de, 0, 22, .98, .85, 1.6); st.spot.position.set(st.cx + (st.cx > 0 ? -1.4 : 1.4), HAUT - .3, ZC + 3.6); st.spot.target.position.set(st.cx, .4, ZC - .4); salle.add(st.spot, st.spot.target);
  }
  gs.add(new THREE.HemisphereLight(0xdfe8f2, 0x6a645c, 1.35));
  { // atelier : servante à outils, pneus
    const rouge = std(0x9c1220, .35, { metalness: .35 }), chr = std(0xb9bdc0, .25, { metalness: .9 }), gom = std(0x141516, .9); for (const sx of [-1, 1]) { const x = sx * (LX - .75); boite(salle, .62, .95, 1.5, rouge, x, .6, -10.6); boite(salle, .66, .05, 1.56, sombre, x, 1.1, -10.6); for (let i = 0; i < 5; i++) boite(salle, .02, .025, 1.2, chr, x - sx * .325, .25 + i * .18, -10.6); const pn = new THREE.LatheGeometry([[.2, -.11], [.3, -.115], [.33, -.08], [.335, 0], [.33, .08], [.3, .115], [.2, .11]].map(p => new THREE.Vector2(...p)), 36); for (let c = 0; c < 2; c++) for (let i = 0; i < 4 - c; i++) { const o = new THREE.Mesh(pn, gom); o.position.set(x + .1 * sx, .12 + i * .235, -12.4 - c * .8 + (i % 2) * .03); salle.add(o); } }
  }
  /* reflets sur les carrosseries : la salle vue du milieu, tous néons allumés */
  const neons = (st, l) => { st.mt.color.setRGB(9 * l + .02, 8.7 * l + .02, 8.1 * l + .02); st.mr.color.setRGB(5 * l + .03, 4.6 * l + .03, 3.9 * l + .03); st.mb.color.setRGB(2 * l, 2 * l, 2.1 * l); st.mh.opacity = l * .3; st.spot.intensity = 56 * l; };
  { stands.forEach(st => neons(st, 1)); trou.visible = false; const pm = new THREE.PMREMGenerator(R); gs.updateMatrixWorld(true); gs.environment = pm.fromScene(gs, .01, .1, 60, { position: salle.localToWorld(V(0, 1.2, ZC + 1)) }).texture; gs.environmentIntensity = 1.05; pm.dispose(); stands.forEach(st => neons(st, 0)); }
  const stand = id => stands.find(s => s.id === id), monde = (g, o) => g.localToWorld(o), choisi = () => stand(E.choix);
  // L'aperçu partage ses géométries et textures avec le jeu. On le détache avant de libérer la salle.
  const podium = new THREE.Group();
  // Un éclairage de face complète le néon vertical du plateau, notamment pour les yeux.
  const eclairage = new THREE.PointLight(0xfffaf4, 0, 3.8);
  salle.add(podium, eclairage);
  let mannequin;
  function retirePersonnage() {
    mannequin?.objet.removeFromParent();
    mannequin = null;
    eclairage.intensity = 0;
  }
  /* ---------- cadrages : d distance, hw et hh demi-largeur et demi-hauteur à montrer */
  function vue() {
    const s = choisi(), c = s.cx, pl = s.x && plaques(s.x)[0];
    if (E.phase === 'depart') { const k = s.cx > 0 ? -1 : 1; return { p: V(c + k * 2.75, .95, ZC + 5.3), l: V(c, .65, Math.min(ZC + 2.2, s.z + .8)), hw: 2.6, hh: 1.2, d: 6 }; }
    if (E.onglet === 'personnage') {
      const { x, z } = podium.position;
      if (E.visage && mannequin) {
        const h = mannequin.yeux;
        return { p: V(x, h - .03, z + 1.35), l: V(x, h - .11, z), hw: .29, hh: .36, d: 1.35 };
      }
      return { p: V(x, 1.22, z + 3.2), l: V(x, .93, z), hw: .58, hh: 1.10, d: 3.2 };
    }
    if (E.onglet === 'plaque') { const z = ZC + (pl?.position.z || 2.2), h = pl?.position.y || .5; return { p: V(c + .34, h + .16, z + 1.35), l: V(c, h, z), hw: pl?.userData.pays === 'F' ? .37 : .31, hh: .26, d: 1.4 }; }
    if (E.onglet === 'couleur') return { p: V(c - 1.5, 1.95, ZC + 6.1), l: V(c, .62, ZC), hw: 2.75, hh: 1.25, d: 6.4 };
    return { p: V(c + 1.25, 1.2, ZC + 6.5), l: V(c, .7, ZC), hw: 2.75, hh: 1.25, d: 6.6 };
  }
  function objectif(q, dt) { // la voiture se centre dans la partie de l'écran laissée libre par le panneau
    const w = innerWidth, h = innerHeight, { g, b } = E.libre, fw = (w - g) / w, fh = (h - b) / h, t = Math.max(q.hw / q.d / (w / h * fw), q.hh / q.d / fh), but = Math.min(88, 2 * Math.atan(t) * 180 / Math.PI), k = 1 - Math.exp(-dt * 5); E.fov += (but - E.fov) * k; E.ox += (g / 2 - E.ox) * k; E.oy += (b / 2 - E.oy) * k; pose(E.fov, E.ox, E.oy);
  }
  function pose(f, ox, oy) { const w = innerWidth, h = innerHeight; cam.fov = f; cam.aspect = w / h; if (Math.abs(ox) + Math.abs(oy) > .5) cam.setViewOffset(w, h, -ox, oy, w, h); else { if (cam.view?.enabled) cam.clearViewOffset(); cam.updateProjectionMatrix(); } }
  const plaques = x => x.pl ??= x.me.children.filter(o => o.name === 'plaque').sort((a, b) => b.position.z - a.position.z).map(o => (o.userData.q0 = o.quaternion.clone(), o.userData.p0 = o.position.clone(), o));
  /* ---------- vol d'approche : passages (repère de la porte) et instants */
  let cles = [], vp = V(0, 0, 0), vl = V(0, 0, 0); const DUREE = 5.1, T_OUVRE = [2.7, 4.3];
  /* vitesse au passage j : moyenne harmonique des deux tronçons, pour ne jamais dépasser un passage (la caméra raserait le sol) */
  function elan(j, k) { const o = V(0, 0, 0), a = cles[j - 1], b = cles[j], c = cles[j + 1]; for (const q of ['x', 'y', 'z']) { const d0 = (b[k][q] - a[k][q]) / (b.t - a.t), d1 = (c[k][q] - b[k][q]) / (c.t - b.t); o[q] = d0 * d1 > 0 ? 2 * d0 * d1 / (d0 + d1) : 0; } return o; }
  function spline(t, k) { let i = 0; while (i < cles.length - 2 && t > cles[i + 1].t) i++; const a = cles[i], b = cles[i + 1], h = b.t - a.t, u = Math.max(0, Math.min(1, (t - a.t) / h)), pente = j => j <= 0 || j >= cles.length - 1 ? cles[j].fin ? cles[j].fin[k].clone() : V(0, 0, 0) : elan(j, k), m0 = pente(i).multiplyScalar(h), m1 = pente(i + 1).multiplyScalar(h), u2 = u * u, u3 = u2 * u; return a[k].clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(m0, u3 - 2 * u2 + u).addScaledVector(b[k], 3 * u2 - 2 * u3).addScaledVector(m1, u3 - u2); }
  const rideauA = p => { E.p = p; const r = Math.max(.001, 1 - p); rideau.scale.y = r; lames.repeat.set(1, r * PH / .24); barre.position.y = p * PH + .05; nappe.material.opacity = p * .32; trou.scale.y = Math.max(.001, p); };
  const API = {
    E, gs, stands, stand, salle, dehors, get actif() { return E.phase !== 'non'; }, get seul() { return E.seul; },
    async prepare() { const r = R.getRenderTarget(); R.setRenderTarget(rendu.A); dehors.visible = true; const a = R.compileAsync(gs, cam), b = R.compileAsync(dehors, cam, scene); dehors.visible = false; R.setRenderTarget(r); await Promise.all([a, b]).catch(() => { }); },
    async compile(x) { const r = R.getRenderTarget(); R.setRenderTarget(rendu.A); const v0 = x.me.visible; x.me.visible = true; const a = R.compileAsync(x.me, cam, gs); x.me.visible = v0; R.setRenderTarget(r); await a.catch(() => { }); },
    /* image d'essai hors écran : textures et géométries partent vers la carte graphique avant l'animation, pas pendant */
    chauffe(x) { const r = R.getRenderTarget(), c = new THREE.PerspectiveCamera(70, 1, .1, 80), pere = x?.me.parent, vu = x?.me.visible, d = dehors.visible, tv = trou.visible, L = []; if (x) { gs.add(x.me); x.me.visible = true; x.me.position.copy(salle.localToWorld(V(0, 0, ZC))); } for (const g of x ? [x.me] : [salle, dehors]) g.traverse(o => { if (o.frustumCulled) { o.frustumCulled = false; L.push(o); } }); salle.localToWorld(c.position.set(0, 1.5, -1)); c.lookAt(salle.localToWorld(V(0, 1, ZC))); c.updateMatrixWorld(); trou.visible = true; const A = rendu.A; A.scissor.set(0, 0, 1, 1); A.scissorTest = true; R.shadowMap.needsUpdate = false; R.setRenderTarget(A); const ac = R.autoClear; R.autoClear = false; R.render(gs, c); if (!x) { dehors.visible = true; const cache = scene.children.filter(o => o !== dehors && !o.isLight && o.visible); cache.forEach(o => o.visible = false); R.render(scene, c); cache.forEach(o => o.visible = true); dehors.visible = d; } R.autoClear = ac; A.scissorTest = false; A.scissor.set(0, 0, A.width, A.height); trou.visible = tv; L.forEach(o => o.frustumCulled = true); if (x) { x.me.position.set(0, 0, 0); x.me.visible = vu; pere ? pere.add(x.me) : x.me.removeFromParent(); } R.setRenderTarget(r); },
    /* une voiture prend place : la première fois, elle sort de sa travée en roulant */
    presente(id, x) { const s = stand(id); if (!s || s.x === x || !['vol', 'saut', 'dedans'].includes(E.phase)) return; s.x = x; s.z = calme ? ZC : ZC - 11; s.t = calme ? 9 : id === E.choix && !E.seul ? -9 : 0; s.ang = calme ? .55 : 0; s.va = 0; s.table.add(x.me); x.me.position.set(0, SOL, s.z - ZC); x.me.rotation.set(0, 0, 0); x.me.visible = true; },
    ouvre(id, direct) {
      E.choix = id; E.onglet = 'vehicule'; E.t = 0; dehors.visible = true; for (const s of stands) { s.lum = 0; s.eclat = 0; neons(s, 0); } E.ox = E.oy = 0;
      const p0 = dehors.worldToLocal(cam.position.clone()), l0 = dehors.worldToLocal(ctl.target.clone()); cles = [{ t: 0, p: p0, l: l0 }, { t: 1.75, p: V(16, 30, 92), l: V(0, 4, 0) }, { t: 3.45, p: V(.6, 2.1, 15), l: V(0, 1.45, -3) }, { t: DUREE, p: V(0, 1.55, 1.1), l: V(0, 1.1, ZC), fin: { p: V(0, 0, -5.5), l: V(0, 0, 0) } }];
      E.phase = 'vol'; E.seul = false; E.f0 = cam.fov; rideauA(0); if (direct || calme) API.entre(true);
    },
    entre(net) { E.phase = 'dedans'; E.seul = true; dehors.visible = false; trou.visible = false; rideauA(1); const s = choisi(); if (s.t < 0) s.t = net ? 0 : -.1; if (net) { const q = vue(); E.pos.copy(q.p).add(v.set(0, .25, 1.2)); E.regard.copy(q.l); vp.set(0, 0, 0); vl.set(0, 0, 0); E.fov = 44; } API.entree?.(); },
    passe() { if (E.phase === 'vol') { voile(1, 180); E.phase = 'saut'; setTimeout(() => { API.entre(true); voile(0, 380); }, 200); } },
    choisit(id) { if (id === E.choix) return; E.choix = id; const s = stand(id); if (s.x) s.eclat = .001; },
    onglet(o) {
      E.onglet = o;
      E.visage = false;
      if (o === 'personnage') {
        podium.position.set(choisi().cx - .85, 0, ZC + 3.22);
        podium.rotation.y = 0;
      } else retirePersonnage();
    },
    presentePersonnage(apercu) {
      retirePersonnage();
      mannequin = apercu;
      if (mannequin) {
        podium.add(mannequin.objet);
        eclairage.position.copy(podium.position).add(v.set(-.56, 1.94, 1.6));
        eclairage.intensity = 4;
      }
    },
    tourne(dx) {
      if (E.phase !== 'dedans' || E.onglet === 'plaque') return;
      if (E.onglet === 'personnage') { podium.rotation.y += dx; return; }
      const s = choisi(); if (s.t < 2.4) return;
      s.va = 0; s.ang += dx; s.libre = 2.5;
    },
    vague(x, avant) { const u = peinture(x)?.userData.vague; if (!u || calme) return; u.uVieux.value.copy(avant); u.uVag.value = 3.2; choisi().vague = 0; },
    teinte: x => peinture(x)?.color.clone(),
    retourne(f) { const s = choisi(); if (calme || !s.x) return f(); if (s.flip) s.flip.f?.(); s.flip = { t: 0, f }; }, frappe() { choisi().frappe = 1; },
    part(fin) { if (E.phase !== 'dedans') return; retirePersonnage(); E.phase = 'depart'; E.t = 0; E.fin = fin; const s = choisi(); s.flip?.f?.(); s.t = 9; s.but = tourPres(s.ang, 0); if (calme) E.t = 2; },
    /* sortie vers l'accueil : la porte se referme et la caméra reprend le survol */
    sort(orbite) { if (E.phase !== 'dedans') return; E.phase = 'attente'; voile(1, 260); setTimeout(() => { API.range(); dehors.visible = true; trou.visible = false; E.phase = 'sortie'; E.t = calme ? 9 : 0; E.orbite = orbite; rideauA(1); pose(50, 0, 0); voile(0, 420); }, 280); },
    range() { retirePersonnage(); E.seul = false; for (const s of stands) { if (s.x) { const m = s.x.me; s.flip?.f?.(); for (const p of plaques(s.x)) { p.quaternion.copy(p.userData.q0); p.position.copy(p.userData.p0); p.scale.setScalar(1); p.material.emissiveIntensity = 0; } const u = peinture(s.x)?.userData.vague; if (u) u.uVag.value = -9; s.x.eteindre(); m.removeFromParent(); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.visible = false; } Object.assign(s, { x: null, flip: null, frappe: 0, vague: undefined, but: undefined, libre: 0 }); neons(s, 0); } if (cam.view?.enabled) cam.clearViewOffset(); API.range2?.(); },
    ferme() { API.range(); dehors.visible = false; E.phase = 'non'; },
    detruit() { retirePersonnage(); dehors.removeFromParent(); for (const g of [gs, dehors]) g.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); for (const k of ['map', 'emissiveMap']) o.material[k]?.dispose(); o.material.dispose(); }); gs.environment?.dispose(); M2.dispose(); },
    anime(dt) {
      if (mannequin && !calme) mannequin.mixer.update(dt);
      E.t += dt; const vol = E.phase === 'vol' || E.phase === 'saut';
      if (vol) {
        const t = Math.min(E.t, DUREE); monde(salle, E.pos.copy(spline(t, 'p'))); monde(salle, E.regard.copy(spline(t, 'l'))); cam.position.copy(E.pos); cam.lookAt(E.regard); ctl.target.copy(E.regard); pose(E.f0 + (46 - E.f0) * doux(2, 4.4, t), 0, 0); E.fov = cam.fov; rideauA(doux(...T_OUVRE, t)); trou.visible = E.p > .002; for (const s of stands) neons(s, s.lum = .3 * E.p);
        if (t >= DUREE && E.phase === 'vol') { salle.worldToLocal(E.pos); salle.worldToLocal(E.regard); vp.set(0, 0, -5.5); vl.set(0, 0, 0); API.entre(); } return;
      }
      if (E.phase === 'sortie') { const k = doux(0, 2.8, E.t), o = E.orbite(), a = monde(dehors, V(.6, 2.1 + 34 * doux(0, 1.6, E.t), 15 + 80 * doux(0, 2, E.t))), b = monde(dehors, V(0, 1.6, 0)); rideauA(1 - doux(.1, 1.1, E.t)); trou.visible = false; nappe.material.opacity = E.p * .32; cam.position.copy(a).lerp(o.p, k * k); ctl.target.copy(b).lerp(o.l, k); cam.lookAt(ctl.target); if (E.t > 2.8) { E.phase = 'non'; dehors.visible = false; } return; }
      if (E.phase === 'attente') dt = Math.min(dt, .02);
      const c = choisi(), dep = E.phase === 'depart', q = vue(); ressort(E.pos, q.p, vp, dep ? .75 : .62, dt); ressort(E.regard, q.l, vl, dep ? .5 : .55, dt); objectif(q, dt); monde(salle, cam.position.copy(E.pos)); cam.lookAt(monde(salle, v.copy(E.regard)));
      for (const s of stands) {
        const sel = s === c, but = sel ? 1 : .22; s.lum += (but - s.lum) * (1 - Math.exp(-dt * (sel ? 5 : 3))); neons(s, s.lum * (sel && s.lum < .85 && !calme && Math.sin(E.t * 61) * Math.sin(E.t * 37) > .45 ? .55 : 1)); if (!s.x) { if (sel) s.mr.color.multiplyScalar(.55 + .45 * Math.sin(E.t * 6)); continue; }
        if (sel && mannequin) s.spot.intensity *= .57;
        const x = s.x; if (x.me.parent !== s.table) s.table.add(x.me); x.me.visible = true; s.t += dt; let vit = 0;
        if (dep && sel) { s.ang += (s.but - s.ang) * (1 - Math.exp(-dt * 7)); if (E.t > .75) { const a = Math.min(1.4, E.t - .75); vit = 5.2 * a; s.z += vit * dt; } }
        else { const z = s.t <= 0 ? ZC - 11 : ZC - 11 * (1 - Math.min(1, s.t / 2.5)) ** 2.6; vit = Math.max(0, (z - s.z) / Math.max(dt, 1e-4)); s.z = z;
          if (s.t > 2.4) { if (sel && s.libre > 0) s.libre -= dt; else if (sel && (E.onglet === 'plaque' || E.onglet === 'personnage')) { const b = tourPres(s.ang, E.onglet === 'personnage' ? -.55 : 0); s.va = 0; s.ang += (b - s.ang) * (1 - Math.exp(-dt * 4.5)); } else if (!calme) { s.va += ((sel ? .2 : .06) - s.va) * (1 - Math.exp(-dt * 1.6)); s.ang += s.va * dt; } } }
        x.me.position.z = s.z - ZC; s.table.rotation.y = s.ang; if (s.t > 2.5 && !s.arrive) { s.arrive = true; if (sel) s.eclat = .001; s.va = calme ? 0 : .75; } if (s.t < 1) s.arrive = false;
        let cl = null; if (s.eclat) { s.eclat += dt; const n = s.eclat / .17 | 0; cl = n % 2 === 0 && n < 4; if (n !== s.n0 && n < 4) clic?.(cl); s.n0 = n; if (n >= 4) { s.eclat = 0; cl = null; } } const roule = s.t < 3.1 || dep && sel; x.maj({ v: vit, st: 0 }, dt, s.t > .9 && s.t < 2.5, roule || s.eclat && sel ? 1 : 0, sel ? cl : false, sel ? cl : false);
        if (s.vague !== undefined) { s.vague += dt; const u = peinture(x).userData.vague; u.uVag.value = 3.1 - 5.9 * doux(0, 1.05, s.vague); if (s.vague > 1.05) { u.uVag.value = -9; s.vague = undefined; } }
        if (s.flip) { const f = s.flip; f.t += dt; if (f.t > .3 && f.f) { f.f(); f.f = null; } if (f.t > .62) s.flip = null; } if (s.frappe) s.frappe = s.frappe < .03 ? 0 : s.frappe * Math.exp(-dt * 11);
        const F = s.flip, an = F ? F.t < .3 ? doux(0, .3, F.t) * Math.PI / 2 : -Math.PI / 2 * (1 - doux(.3, .62, F.t)) : 0; for (const p of plaques(x)) { p.quaternion.copy(p.userData.q0).multiply(qx.setFromAxisAngle(ex, an)); p.position.copy(p.userData.p0).addScaledVector(v.set(0, 0, 1).applyQuaternion(p.userData.q0), .062 * Math.abs(Math.sin(an)) + .012 * (s.frappe || 0)); p.scale.setScalar(1 + .05 * (s.frappe || 0)); if (p === x.pl[0]) p.material.emissiveIntensity = .22 * (s.frappe || 0); }
      }
      if (dep && E.t > 1.35 && !E.noir) { E.noir = true; voile(1, 420); } if (dep && E.t > 1.95) { const f = E.fin; E.noir = false; API.ferme(); f?.(); voile(0, 600); }
    },
    /* appelés par la chaîne de rendu : reflet du sol, puis salle par-dessus la ville */
    prepareImage() {
      if (E.phase === 'non' || !E.seul && !trou.visible) return; const y0 = salle.position.y, k = Math.min(.6, 1100 / rendu.A.width), w = Math.round(rendu.A.width * k), h = Math.round(rendu.A.height * k); if (M2.width !== w || M2.height !== h) M2.setSize(w, h);
      const e = cam.matrixWorld.elements, p = cam.position, m = 1 + 2 * Math.max(Math.abs(E.ox) / innerWidth, Math.abs(E.oy) / innerHeight); vc.position.set(p.x, 2 * y0 - p.y, p.z); vc.up.set(e[4], -e[5], e[6]); vc.near = .1; vc.far = 80; vc.aspect = cam.aspect; vc.fov = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * m) * 180 / Math.PI; vc.updateProjectionMatrix(); vc.lookAt(p.x - e[8], 2 * y0 - p.y + e[9], p.z - e[10]); vc.updateMatrixWorld();
      const pv = plat.map(o => o.visible), tv = trou.visible; plat.forEach(o => o.visible = false); trou.visible = false; R.shadowMap.needsUpdate = false; R.setRenderTarget(M2); R.clear(); R.render(gs, vc); plat.forEach((o, i) => o.visible = pv[i]); trou.visible = tv; uR.mRef.value.multiplyMatrices(vc.projectionMatrix, vc.matrixWorldInverse);
    },
    peint() {
      if (E.phase === 'non' || !E.seul && !trou.visible) return; const A = rendu.A, sc = !E.seul; R.shadowMap.needsUpdate = false;
      if (sc) { let x0 = 1, x1 = -1, y0 = 1, y1 = -1; for (const x of [-PW / 2, PW / 2]) for (const q of [0, PH * E.p]) { monde(salle, v.set(x, q, PS)).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } const a = Math.max(0, Math.floor((x0 + 1) / 2 * A.width)), b = Math.max(0, Math.floor((y0 + 1) / 2 * A.height)); A.scissor.set(a, b, Math.max(0, Math.min(A.width, Math.ceil((x1 + 1) / 2 * A.width)) - a), Math.max(0, Math.min(A.height, Math.ceil((y1 + 1) / 2 * A.height)) - b)); A.scissorTest = true; R.setRenderTarget(A); }
      R.autoClear = false; R.render(gs, cam); R.autoClear = true; if (sc) { A.scissorTest = false; A.scissor.set(0, 0, A.width, A.height); R.setRenderTarget(A); }
    }
  }; const qx = new THREE.Quaternion(), ex = new THREE.Vector3(1, 0, 0); return API;
}
