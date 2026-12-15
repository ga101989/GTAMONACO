import { body } from "./carrosseries.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { height } from "./monde.js";
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));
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
  motion.y = v.steer * 0.34;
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
export function touches(v, x, z, r) {
  if (v.off) return false;
  const dx = x - v.p.x,
    dz = z - v.p.z,
    s = Math.sin(v.yaw),
    c = Math.cos(v.yaw);
  return (
    Math.hypot(
      dx * c - dz * s,
      Math.max(0, Math.abs(dx * s + dz * c) - v.half),
    ) <
    r + v.r
  );
}
export function valid(v, city, others = []) {
  const { x, z } = v.p;
  for (const i of [0, -1, 1]) {
    const a = x - i * Math.sin(v.yaw) * v.half,
      b = z - i * Math.cos(v.yaw) * v.half;
    if (
      !city.clear(a, b, height(a, b), v.r) ||
      others.some((o) => o !== v && touches(o, a, b, v.r))
    )
      return false;
  }
  return city.real || !(z > 127 && x > -266 && x < -88);
}
export function drive(v, dt, keys, city, others, impact) {
  const throttle =
    Number(keys.has("z") || keys.has("w")) - Number(keys.has("s"));
  const turn = Number(keys.has("a") || keys.has("q")) - Number(keys.has("d"));
  const brake = keys.has(" "),
    top = [30, 52, 24][v.type],
    bike = v.type === 2;
  const speed = Math.abs(v.speed);
  const acceleration = throttle * v.speed < 0 ? 23 : [10, 17, 9][v.type];
  v.speed += throttle * dt * acceleration;
  v.speed =
    Math.sign(v.speed) *
    Math.max(0, Math.abs(v.speed) - dt * (brake ? 20 : throttle ? 0.45 : 2.9));
  v.speed = T.MathUtils.clamp(v.speed, -10, top);
  v.steer += (turn - v.steer) * (1 - Math.exp(-dt * (turn ? 8 : 13)));
  const old = v.yaw;
  v.yaw +=
    (v.steer *
      dt *
      Math.sign(v.speed) *
      Math.min(1, speed / 4) *
      (bike ? 2.45 : 2.02) *
      (brake ? 1.55 : 1)) /
    (1 + speed * 0.029);
  v.heading +=
    delta(v.yaw - v.heading) * (1 - Math.exp(-dt * (brake ? 3 : 14)));
  const dx = -Math.sin(v.heading) * v.speed * dt,
    dz = -Math.cos(v.heading) * v.speed * dt;
  v.p.x += dx;
  v.p.z += dz;
  if (!valid(v, city, others)) {
    v.p.x -= dx;
    v.p.z -= dz;
    v.yaw = v.heading = old;
    if (speed > 6) impact(speed);
    v.speed *= -0.19;
  }
  pose(v);
}
