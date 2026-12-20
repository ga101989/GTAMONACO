import { recordDamage } from "./degats.js";
import { body } from "./carrosseries.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { height } from "./monde.js";
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
import { delta, mouvement } from "./conduite.js";
export { delta };
const material = new T.MeshPhongMaterial({
  vertexColors: true,
  specular: 0x555962,
  shininess: 54,
});
const cache = new Map();
// Petits modèles partagés par les piétons du trafic.
export function model(key, build) {
  if (!cache.has(key)) {
    const parts = [];
    function piece(x, y, z, w, h, d, color, angle = 0, wheel = false) {
      const g = wheel
        ? new T.CylinderGeometry(0.5, 0.5, 1, 14).rotateZ(Math.PI / 2)
        : new T.BoxGeometry();
      g.scale(w, h, d);
      g.rotateX(angle);
      g.translate(x, y, z);
      const c = new T.Color(color),
        colors = [];
      for (let i = 0; i < g.attributes.position.count; i++)
        colors.push(c.r, c.g, c.b);
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      parts.push(g);
    }
    build(piece);
    cache.set(key, mergeGeometries(parts));
  }
  return new T.Mesh(cache.get(key), material);
}
const shadowShape = new T.CircleGeometry(1, 24).rotateX(-Math.PI/2);
const shadowMat = new T.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `varying vec2 v;
    void main(){
      v=uv*2.-1.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `varying vec2 v;
    void main(){
      gl_FragColor=vec4(.006,.009,.014,.68*(1.-smoothstep(.53,1.,length(v))));
      #include <colorspace_fragment>
    }`,
});
export const names = ["Citadine", "Supercar", "Scooter", "Patrouille"];
export function vehicle(scene, type, x, z, yaw = 0, color = 0xdb3c28) {
  const bike = type === 2,
    sport = type === 1,
    cop = type === 3;
  const root = body(type, color);
  root.receiveShadow = true;
  const contact = new T.Mesh(shadowShape, shadowMat);
  contact.scale.set(bike ? .37 : 1.14, 1, bike ? 1.05 : 2.4);
  contact.position.y = .022;
  root.add(contact);
  scene.add(root);
  const v = {
    root,
    p: root.position,
    type,
    yaw,
    heading: yaw,
    speed: 0,
    steer: 0,
    drift: 0,
    skid: 0,
    r: bike ? 0.48 : 0.98,
    half: bike ? 0.53 : sport ? 1.23 : 0.98,
    driver: null,
    ai: false,
    police: cop,
    owner: -1,
  };
  v.p.set(x, height(x, z), z);
  pose(v);
  return v;
}
export function pose(v) {
  const { x, z } = v.p,
    s = Math.sin(v.yaw),
    c = Math.cos(v.yaw);
  // Déplacement signé pour la rotation des roues, marche arrière incluse.
  const motion = v.root.userData.motion;
  if (v.lastX !== undefined) {
    const distance = (x - v.lastX) * s + (z - v.lastZ) * c;
    if (v.spec) v.travelled = (v.travelled || 0) + distance;
    motion.x = (motion.x + distance / (v.type === 2 ? 0.29 : 0.34)) % (2 * Math.PI);
  }
  motion.y = v.ai || !v.driver ? v.steer * .34 : (v.wheelAngle ?? v.steer * .34);
  v.lastX = x;
  v.lastZ = z;
  v.p.y = height(x, z) + 0.035;
  v.root.rotation.set(
    Math.atan((height(x - s, z - c) - height(x + s, z + c)) / 2),
    v.yaw,
    v.type === 2
      ? -v.steer * 0.32
      : Math.atan((height(x + c, z - s) - height(x - c, z + s)) / 2),
    "YXZ",
  );
}
// Dans le repère du véhicule, r est la demi-largeur et half + r la
// demi-longueur. Les modèles du garage conservent leurs dimensions propres.
export function touches(v, x, z, r = 0) {
  if (v.off) return false;
  const dx = x - v.p.x,
    dz = z - v.p.z,
    limit = v.half + 2 * v.r + r;
  if (Math.abs(dx) > limit || Math.abs(dz) > limit) return false;
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw),
    u = Math.max(0, Math.abs(dx * c - dz * s) - v.r),
    w = Math.max(0, Math.abs(dx * s + dz * c) - v.half - v.r);
  return u * u + w * w <= r * r;
}

// Test des quatre axes séparateurs des deux carrosseries orientées.
export function overlap(a, b) {
  if (a === b || a.off || b.off) return false;
  const x = b.p.x - a.p.x, z = b.p.z - a.p.z,
    l = a.half + a.r, m = b.half + b.r,
    limit = l + m + a.r + b.r;
  if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
  const sa = Math.sin(a.yaw), ca = Math.cos(a.yaw),
    sb = Math.sin(b.yaw), cb = Math.cos(b.yaw),
    c = Math.abs(ca * cb + sa * sb), s = Math.abs(sa * cb - ca * sb);
  return Math.abs(x * ca - z * sa) < a.r + c * b.r + s * m &&
    Math.abs(x * sa + z * ca) < l + s * b.r + c * m &&
    Math.abs(x * cb - z * sb) < b.r + c * a.r + s * l &&
    Math.abs(x * sb + z * cb) < m + s * a.r + c * l;
}
export function valid(v, city, others = []) {
  const { x, z } = v.p, s = Math.sin(v.yaw), c = Math.cos(v.yaw);
  if (!city.real && z > 127 && x > -266 && x < -88) return false;
  if (others.some((o) => overlap(v, o)) || city.blocked?.(v)) return false;
  // Trois rangées de disques couvrent le plancher et les coins. Une seule
  // rangée centrale laissait passer les angles et les poteaux entre les roues.
  const r = v.r * .42, side = v.r - r, end = v.half + side;
  const n = Math.ceil(2 * end / (1.4 * r));
  for (let i = 0; i <= n; i++) {
    const d = end * (2 * i / n - 1);
    for (let j = -1; j <= 1; j++) {
      const a = x + d * s + j * side * c, b = z + d * c - j * side * s;
      if (!city.clear(a, b, height(a, b), r)) return false;
    }
  }
  return true;
}
export function drive(v, dt, keys, city, others, impact) {
  v.damageCooldown=Math.max(0,(v.damageCooldown || 0)-dt);
  const {dx,dz,yaw,speed}=mouvement(v,dt,keys);
  if (!advance(v, city, others, v.p.x + dx, v.p.z + dz, yaw)) {
    v.heading = v.yaw;
    v.drift = v.skid = 0;
    recordDamage(v,Math.abs(speed),dx,dz);
    if (speed > 6) impact(speed);
    v.speed *= -0.19;
  }
  pose(v);
}

// Limiter aussi le déplacement du coin extérieur pendant un braquage.
// En cas d'impact on reste sur la dernière pose entièrement libre.
export function advance(v, city, others, x, z, yaw) {
  const from = v.yaw, x0 = v.p.x, z0 = v.p.z, dx = x - x0, dz = z - z0,
    turn = delta(yaw - from),
    distance = Math.hypot(dx, dz) + Math.abs(turn) * (v.half + 2 * v.r),
    steps = Math.max(1, Math.ceil(distance / .25));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    v.p.x = x0 + t * dx;
    v.p.z = z0 + t * dz;
    v.yaw = from + t * turn;
    if (!valid(v, city, others)) {
      // Le trafic suit une abscisse sur une courbe. En cas d'attente, la
      // conserver évite de reculer au redémarrage après un pas partiel.
      const last = v.ai ? 0 : (i - 1) / steps;
      v.p.x = x0 + last * dx;
      v.p.z = z0 + last * dz;
      v.yaw = from + last * turn;
      return false;
    }
  }
  return true;
}
