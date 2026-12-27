/* Lumière précalculée (light baking). pipeline/22_lumiere.py a calculé, en chaque point de la ville et à quatre hauteurs, la part de ciel visible
   dans quatre directions, et la couleur que renvoient les façades et le sol voisins. Ici, toutes les matières éclairées par le soleil
   de la ville la lisent : l'ambiance baisse au fond des rues et sous les murs, et la lumière du soleil y rebondit avec leur couleur.
   Rien n'est figé pour l'heure : le soleil et le ciel du moment servent d'intensité. Le garage, sans ombre portée, n'est pas concerné. */
import * as THREE from 'three';
import { D } from './ville.js';
const NX = 1100, NZ = 1200, NH = 4, X0 = -2200, Z0 = -2400;
/* une texture ou un tableau partagé par toutes les matières : sans cette marque, three.js en ferait une copie par matière */
const commune = t => { Object.defineProperty(t, 'isTexture', { value: false }); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; return t; };
const ciel = commune(new THREE.Data3DTexture(new Uint8Array(4).fill(255), 1, 1, 1)), rebond = commune(new THREE.DataTexture(new Uint8Array(4), 1, 1)), sol = commune(new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType)); ciel.wrapR = THREE.ClampToEdgeWrapping;
/* force de l'assombrissement, force du rebond : changés en direct */
export const force = new Float32Array([0, 0]), REGLAGE = { ombre: .88, rebond: 1 };
let pret = false, voulu = true; const pose = () => { force[0] = pret && voulu ? REGLAGE.ombre : 0; force[1] = pret && voulu ? REGLAGE.rebond : 0; };
export const active = on => { voulu = on; pose(); };
for (const s of [THREE.ShaderLib.standard, THREE.ShaderLib.physical]) Object.assign(s.uniforms, { cuitCiel: { value: ciel }, cuitRebond: { value: rebond }, cuitSol: { value: sol }, cuitForce: { value: force } });
const C = THREE.ShaderChunk, SI = '#if defined( STANDARD ) && NUM_DIR_LIGHT_SHADOWS > 0\n';
C.aomap_pars_fragment += `\n${SI}uniform highp sampler3D cuitCiel;uniform sampler2D cuitRebond;uniform highp sampler2D cuitSol;uniform vec2 cuitForce;\n#endif`;
C.aomap_fragment += `\n${SI}if(cuitForce.x>0.){
  mat3 cR=transpose(mat3(viewMatrix));vec3 cN=normalize(cR*normal),cP=cameraPosition-cR*vViewPosition;
  vec2 cq=(cP.xz+cN.xz*2.2-vec2(${X0}.,${Z0}.))/vec2(${NX * 4}.,${NZ * 4}.);
  if(cq.x>0.&&cq.x<1.&&cq.y>0.&&cq.y<1.){
    float ch=cP.y-texture2D(cuitSol,cq).r,cT=smoothstep(-2.5,-1.,ch);if(cN.y>.5&&ch>2.5)ch=ch*1.25+8.;      // un toit reçoit le ciel de plus haut que ses murs
    float cl=log2(max(0.,ch-.6)/2.125+1.)/1.3785;vec4 cV=texture(cuitCiel,vec3(cq,(cl+.5)/${NH}.));cV=mix(cV,vec4(1.),clamp(cl-3.,0.,1.));
    vec4 cw=max(vec4(cN.x,cN.z,-cN.x,-cN.z),0.);cw=cw*cw+.22*abs(cN.y)+.04;float cA=mix(1.,dot(cV,cw)/dot(cw,vec4(1.)),cT),cO=mix(1.,cA,cuitForce.x);
    vec3 cC=pow(texture2D(cuitRebond,cq).rgb,vec3(2.2)),cS=directionalLights[0].color*max(0.,(cR*directionalLights[0].direction).y)*(.25+.75*dot(cV,vec4(.25)));
    reflectedLight.indirectDiffuse*=cO;reflectedLight.indirectDiffuse+=diffuseColor.rgb*RECIPROCAL_PI*cC*cS*(1.-cA)*.8*cuitForce.y*(.85-.1*cN.y);
    reflectedLight.indirectSpecular*=mix(1.,smoothstep(.0,.85,cA),cuitForce.x);
  }}\n#endif`;
export async function charge(groundH) {
  const lit = async (n, k) => { const r = await fetch(D + n); if (!r.ok) throw Error(n + ' : ' + r.status); const b = new Uint8Array(await r.arrayBuffer()); if (b.length !== k) throw Error(n + ' : taille inattendue'); return b; };
  try {
    const [a, b] = await Promise.all([lit('lumiere.bin', NX * NZ * NH * 4), lit('rebond.bin', NX * NZ)]), h = new Uint16Array(NX * NZ), hf = THREE.DataUtils.toHalfFloat; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) h[j * NX + i] = hf(groundH(X0 + i * 4 + 2, Z0 + j * 4 + 2));
    Object.assign(ciel.image, { data: a, width: NX, height: NZ, depth: NH }); Object.assign(rebond.image, { data: b, width: NX / 2, height: NZ / 2 }); Object.assign(sol.image, { data: h, width: NX, height: NZ });
    for (const t of [ciel, rebond, sol]) { t.dispose(); t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; } pret = true; pose();
  } catch (e) { console.warn('Lumière précalculée indisponible :', e.message); }
}
