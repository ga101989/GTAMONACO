/* Brouillard de distance : tout se fond dans la couleur du ciel situé derrière et disparaît à `portee` mètres ; au-delà, rien n'est dessiné
   (voir trier dans visible.js). `REGLAGE.sol` est la distance de vue en voiture et à pied : plus petit = brouillard plus proche et jeu plus rapide.
   Ces distances sont fixées par le réglage de qualité (qualite.js) ; celles-ci valent pour « High ». */
import * as THREE from 'three';
export const REGLAGE = { sol: 600, tunnel: 900, volMin: 1300, vol: 1, debut: .12 };
const C = THREE.ShaderChunk;
/* opacité selon la distance rapportée à la portée ; près de l'horizon le ciel prend la couleur du brouillard, plus haut c'est l'objet qui prend celle du ciel */
export const VOILE = `float voileD(float k){float t=clamp((k-${REGLAGE.debut.toFixed(2)})/${(1 - REGLAGE.debut).toFixed(2)},0.,1.);return t*t*(3.-2.*t);}
float voileH(float y,float inv){float b=clamp(110.*inv,.015,.15);return 1.-smoothstep(b,b+.3,y);}`;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogP=mvPosition.xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogDensity;varying vec3 vFogP;\n${VOILE}\n#endif`;
C.fog_fragment = `#ifdef USE_FOG
{float fL=length(vFogP),fF=voileD(fL*fogDensity);vec3 fC=fogColor;
#if defined(USE_ENVMAP)&&defined(ENVMAP_TYPE_PMREM)&&defined(STANDARD)
if(fF>.01){vec3 fD=(vec4(vFogP/fL,0.)*viewMatrix).xyz;float fH=voileH(fD.y,fogDensity);if(fH<.99)fC=mix(textureLod(envMap,envMapRotation*fD,0.).rgb,fogColor,fH);}
#endif
gl_FragColor.rgb=mix(gl_FragColor.rgb,fC,fF);}
#endif`;
/* le ciel : bas noyé dans le brouillard (et nuages non calculés là où on ne les verrait pas) */
export function voileCiel(sky, fog) {
  const m = sky.material, u = m.uniforms; u.bCol = { value: fog.color }; u.bInv = { value: 0 }; u.nuit = { value: 0 }; u.nCol = { value: new THREE.Color(0x070b14) };
  const f = m.fragmentShader, a = 'vec3 direction = normalize( vWorldPosition - cameraPosition );', b = 'gl_FragColor = vec4( texColor, 1.0 );'; if (!f.includes(a) || !f.includes(b)) return console.warn('ciel : gabarit inattendu');
  m.fragmentShader = `uniform vec3 bCol,nCol;uniform float bInv,nuit;\n${VOILE}\n` + f.replace(a, a + '\nfloat bH=voileH(direction.y,bInv);if(bH>.995||nuit>.5){gl_FragColor=vec4(mix(nCol,bCol,bH),1.);return;}').replace(b, 'gl_FragColor = vec4( mix( texColor, bCol, bH ), 1.0 );'); m.needsUpdate = true;
}
/* portée voulue selon le mode, rejointe en douceur ; en survol elle suit le recul de la caméra pour garder la ville visible */
export const enVol = (dist, y) => Math.min(30000, Math.max(REGLAGE.volMin, (dist * 2.6 + Math.max(0, y) * 1.6) * REGLAGE.vol));
let D = 0; export const portee = () => D;
export function regle(sky, fog, { mode, dist, y, under, xray, dt, net }) {
  const v = xray ? 30000 : mode === 'fly' ? enVol(dist, y) : under ? REGLAGE.tunnel : REGLAGE.sol;
  D = net || !D ? v : 1 / (1 / D + (1 / v - 1 / D) * (1 - Math.exp(-dt * 3))); /* en densité : aussi rapide dans les deux sens */ fog.density = 1 / D; sky.material.uniforms.bInv.value = 1 / D; return D;
}
