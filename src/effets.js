import * as T from "three";
import { height } from "./monde.js";

// Fumée et traces de pneus réagissant à la conduite : drift et frein à main,
// patinage au départ (launch) et gros freinages. Tout est piloté par l'état
// déjà calculé du véhicule (v.skid, v.drift, v.engine) et par sa décélération.

const PUFFS = 520; // nuages de fumée recyclés en anneau
const MARKS = 1600; // segments de gomme recyclés en anneau (longue traînée)

// Positions locales des roues : x gauche/droite, z avant (négatif) / arrière.
function wheels(v) {
  if (v.type === 2) return { track: 0, rear: 0.78, front: -0.78, width: 0.16 };
  const a = v.type === 1 ? 1.37 : 1.2;
  return { track: 0.72, rear: a, front: -a, width: 0.26 };
}

// Point de contact au sol d'une roue, dans le repère monde.
function contact(v, s, lz, out) {
  const c = Math.cos(v.yaw), sn = Math.sin(v.yaw), lx = s * out.track;
  out.x = v.p.x + lx * c + lz * sn;
  out.z = v.p.z - lx * sn + lz * c;
}

export function effects(scene) {
  // ---- Fumée : nuage de points ronds procéduraux, fondu en fin de vie ----
  const smokeGeo = new T.BufferGeometry();
  const pos = new Float32Array(PUFFS * 3);
  const psize = new Float32Array(PUFFS);
  const alpha = new Float32Array(PUFFS);
  const tint = new Float32Array(PUFFS * 3);
  smokeGeo.setAttribute("position", new T.BufferAttribute(pos, 3));
  smokeGeo.setAttribute("psize", new T.BufferAttribute(psize, 1));
  smokeGeo.setAttribute("alpha", new T.BufferAttribute(alpha, 1));
  smokeGeo.setAttribute("tint", new T.BufferAttribute(tint, 3));
  smokeGeo.setDrawRange(0, PUFFS);
  const smokeMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute float psize; attribute float alpha; attribute vec3 tint;
      varying float vA; varying vec3 vT; varying float vRot;
      void main(){
        vA = alpha; vT = tint;
        vRot = fract(psize * 1.37) * 6.2831; // rotation pseudo-aléatoire stable
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = psize * (230.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    // Volute douce : cœur gaussien dense + lobe décalé pour un bord vaporeux,
    // loin du disque net d'un simple sprite rond.
    fragmentShader: `varying float vA; varying vec3 vT; varying float vRot;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float r = dot(c, c);
        if (r > 0.25 || vA <= 0.0) discard;
        float ca = cos(vRot), sa = sin(vRot);
        vec2 q = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca) - vec2(0.1, 0.0);
        float core = exp(-r * 6.0);
        float wisp = exp(-dot(q, q) * 10.0);
        float f = (0.8 * core + 0.4 * wisp) * (1.0 - smoothstep(0.1, 0.25, r));
        gl_FragColor = vec4(vT, clamp(f, 0.0, 1.0) * vA);
        #include <colorspace_fragment>
      }`,
  });
  const smoke = new T.Points(smokeGeo, smokeMat);
  smoke.frustumCulled = false;
  scene.add(smoke);
  // Données de simulation parallèles aux attributs.
  const vel = new Float32Array(PUFFS * 3);
  const age = new Float32Array(PUFFS);
  const life = new Float32Array(PUFFS);
  const grow = new Float32Array(PUFFS); // taille de référence
  const born = new Float32Array(PUFFS); // opacité initiale
  let puff = 0;

  function emit(x, y, z, size, opacity, color, push) {
    const i = puff;
    puff = (puff + 1) % PUFFS;
    pos[i * 3] = x + (Math.random() - 0.5) * 0.25;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
    const spread = 0.5 + size * 0.35;
    vel[i * 3] = push.x + (Math.random() - 0.5) * spread;
    vel[i * 3 + 1] = 0.25 + Math.random() * 0.5;
    vel[i * 3 + 2] = push.z + (Math.random() - 0.5) * spread;
    age[i] = 0;
    life[i] = 0.9 + Math.random() * 1.1; // la fumée persiste et se dilue
    grow[i] = size;
    born[i] = opacity;
    psize[i] = size * 0.5; // activer la particule dès l'émission
    alpha[i] = opacity * 0.4;
    // Légère variation de gris pour un volume moins uniforme.
    const g = color - Math.random() * 0.12;
    tint[i * 3] = g; tint[i * 3 + 1] = g; tint[i * 3 + 2] = g + 0.02;
  }

  // ---- Traces de pneus : ruban de quads sombres plaqués au sol ----
  const markGeo = new T.BufferGeometry();
  const mpos = new Float32Array(MARKS * 18); // 2 triangles, 3 sommets
  const mAlpha = new Float32Array(MARKS * 6);
  markGeo.setAttribute("position", new T.BufferAttribute(mpos, 3));
  markGeo.setAttribute("alpha", new T.BufferAttribute(mAlpha, 1));
  const markMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide, // le ruban est à plat : visible quel que soit l'enroulement
    polygonOffset: true,
    polygonOffsetFactor: -4,
    vertexShader: `attribute float alpha; varying float vA;
      void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying float vA;
      void main(){ gl_FragColor = vec4(0.04, 0.035, 0.045, vA); }`,
  });
  const marks = new T.Mesh(markGeo, markMat);
  marks.frustumCulled = false;
  marks.renderOrder = -1;
  scene.add(marks);
  let seg = 0;

  const prev = new T.Vector3();
  function stripe(from, to, half, opacity) {
    const dx = to.x - from.x, dz = to.z - from.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05 || d > 2.6) return;
    const nx = (-dz / d) * half, nz = (dx / d) * half;
    const y0 = height(from.x, from.z) + 0.03, y1 = height(to.x, to.z) + 0.03;
    const q = [
      from.x + nx, y0, from.z + nz,
      from.x - nx, y0, from.z - nz,
      to.x - nx, y1, to.z - nz,
      from.x + nx, y0, from.z + nz,
      to.x - nx, y1, to.z - nz,
      to.x + nx, y1, to.z + nz,
    ];
    const o = seg * 18;
    mpos.set(q, o);
    for (let k = 0; k < 6; k++) mAlpha[seg * 6 + k] = opacity;
    seg = (seg + 1) % MARKS;
    markGeo.attributes.position.needsUpdate = true;
    markGeo.attributes.alpha.needsUpdate = true;
  }

  const spawn = new T.Vector3();
  const sides = [-1, 1];

  return {
    marks,
    smoke,
    update(dt, cars) {
      // 1) Simulation des nuages existants.
      for (let i = 0; i < PUFFS; i++) {
        if (psize[i] <= 0) continue;
        age[i] += dt;
        const t = age[i] / life[i];
        if (t >= 1) { psize[i] = 0; alpha[i] = 0; continue; }
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        // Turbulence de l'air et poussée d'Archimède croissante : la volute
        // s'enroule et monte de plus en plus en se diluant.
        const turb = 1.6 * dt;
        vel[i * 3] += (Math.random() - 0.5) * turb;
        vel[i * 3 + 2] += (Math.random() - 0.5) * turb;
        const drag = Math.exp(-dt * 1.7);
        vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
        vel[i * 3 + 1] = vel[i * 3 + 1] * drag + (0.35 + 0.9 * t) * dt;
        psize[i] = grow[i] * (0.5 + 2.6 * t); // la fumée gonfle en vieillissant
        // Montée rapide puis dilution lente, pour une présence crédible.
        alpha[i] = born[i] * Math.min(1, t * 6) * (1 - t) * (1 - t);
      }

      // 2) Émission selon la situation des véhicules conduits. Le trafic IA
      // freine en douceur et ne laisse donc ni fumée ni gomme.
      for (const v of cars) {
        if (v.off || !v.driver) continue;
        const skid = v.skid || 0;
        const eng = v.engine;
        const grounded = v.p.y < height(v.p.x, v.p.z) + 0.22;
        // Décélération mesurée (freinage) et patinage au départ (launch).
        const last = v.fxSpeed ?? v.speed;
        const accel = (Math.abs(v.speed) - Math.abs(last)) / Math.max(dt, 1e-3);
        v.fxSpeed = v.speed;
        const brake = grounded ? T.MathUtils.clamp((-accel - 7) / 12, 0, 1) : 0;
        let spin = 0;
        if (eng && grounded && v.speed >= 0 && v.speed < 13 && eng.load > 0.55) {
          // Couple élevé, peu de vitesse : les roues patinent (départ canon).
          spin = T.MathUtils.clamp(accel / 7, 0, 1) *
            T.MathUtils.clamp(1 - v.speed / 14, 0, 1) * eng.load;
        }
        // Le launch control impose un patinage franc (charge puis départ).
        spin = Math.max(spin, v.launchSpin || 0);
        const rearI = Math.max(skid, spin, brake * 0.8);
        const frontI = Math.max(brake, skid * 0.6);
        if (rearI < 0.14 && frontI < 0.14) {
          if (v.fxMarks) for (const m of v.fxMarks) m.on = false;
          continue;
        }
        // Teinte : blanche au patinage/départ, grise au drift, sombre au frein.
        const tone = spin > skid && spin > brake ? 0.96
          : brake > skid ? 0.74 : 0.82;
        const w = wheels(v);
        const push = {
          x: Math.sin(v.yaw) * v.speed * 0.25,
          z: Math.cos(v.yaw) * v.speed * 0.25,
        };
        if (!v.fxMarks) v.fxMarks = [0, 1, 2, 3].map(() => ({ on: false, p: new T.Vector3() }));

        let w3 = 0; // index de roue (0,1 avant ; 2,3 arrière)
        for (const lz of [w.front, w.rear]) {
          const inten = lz === w.front ? frontI : rearI;
          for (const s of sides) {
            const mark = v.fxMarks[w3];
            if (inten >= 0.14) {
              contact(v, s, lz, w);
              spawn.set(w.x, height(w.x, w.z) + 0.1, w.z);
              // Fumée : cadence et taille proportionnelles à l'intensité.
              // Le dérapage (skid) fume plus fort que le reste.
              const drifty = skid > brake && skid > spin;
              const rate = inten * (lz === w.rear ? (drifty ? 95 : 62) : 42) * dt;
              mark.acc = (mark.acc || 0) + rate;
              while (mark.acc >= 1) {
                mark.acc -= 1;
                emit(
                  spawn.x + (Math.random() - 0.5) * 0.35,
                  spawn.y,
                  spawn.z + (Math.random() - 0.5) * 0.35,
                  0.6 + inten * (1.3 + (spin > 0.3 ? 0.9 : 0)),
                  0.12 + inten * 0.4,
                  tone,
                  push,
                );
              }
              // Trace : relie le contact précédent au contact courant.
              if (grounded) {
                prev.copy(mark.p);
                mark.p.set(w.x, 0, w.z);
                if (mark.on)
                  stripe(prev, mark.p, w.width * (0.5 + inten * 0.35),
                    Math.min(0.72, 0.3 + inten * 0.5));
                mark.on = true;
              } else mark.on = false;
            } else mark.on = false;
            w3++;
          }
        }
      }

      smokeGeo.attributes.position.needsUpdate = true;
      smokeGeo.attributes.psize.needsUpdate = true;
      smokeGeo.attributes.alpha.needsUpdate = true;
      smokeGeo.attributes.tint.needsUpdate = true;
    },
  };
}
