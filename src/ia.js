import * as T from "three";
import { population } from "./population.js";
import { circuit } from "./monde.js";
import { vehicle, pose, touches, delta, dist, valid, advance } from "./vehicules.js";

// Comportement partagé par les deux trafics : distance de sécurité, freinage
// progressif, priorité aux croisements et arrêt devant les piétons.
const PLAN_DECEL = 6, SAFE = 2.4, STEP = 1.2;

// Vitesse maximale permettant de s'immobiliser dans l'espace libre devant soi,
// en conservant la distance de sécurité SAFE. Le profil quadratique donne un
// ralentissement d'autant plus doux que l'obstacle est loin.
const safeSpeed = (gap) => Math.sqrt(2 * PLAN_DECEL * Math.max(0, gap - SAFE));

// Règle de priorité à un croisement : on cède au véhicule déjà engagé (plus
// proche du point convoité) et, à distance égale, à celui qui vient de la
// droite. La règle est antisymétrique, donc sans blocage mutuel durable.
function yields(v, o, a) {
  const his = Math.hypot(a.x - o.p.x, a.z - o.p.z);
  if (his > 3.2) return false;
  const mine = Math.hypot(a.x - v.p.x, a.z - v.p.z);
  if (his > mine + 1) return false; // j'atteins le point nettement avant lui
  if (his < mine - 1) return true; // il est engagé le premier : je cède
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
  return (o.p.x - v.p.x) * c - (o.p.z - v.p.z) * s > 0; // l'autre est à ma droite
}

// Distance au premier obstacle le long de la trajectoire échantillonnée par
// at(d). On gère la file (même sens), la priorité aux croisements, le héros à
// pied et les piétons ; les véhicules en sens inverse restent sur leur voie.
function clearance(v, at, cars, hero, peds, range) {
  for (let d = STEP; d <= range; d += STEP) {
    const a = at(d);
    for (const o of cars) {
      if (o === v || o.off) continue;
      const diff = Math.abs(delta(o.yaw - v.yaw));
      if (diff > Math.PI - 0.7) continue; // sens inverse : voie dédiée
      if (diff < 0.7) {
        if (touches(o, a.x, a.z, 1.1)) return d; // file : on garde ses distances
      } else if (touches(o, a.x, a.z, 1.1) ||
        ((o.ai || o.driver) && yields(v, o, a))) return d; // croisement
    }
    if (!hero.car && (hero.p.x - a.x) ** 2 + (hero.p.z - a.z) ** 2 < 1.7) return d;
    if (peds && peds(a.x, a.z, 1.2)) return d;
  }
  return range;
}

// Vitesse cible : limitée par la vitesse de croisière, l'espace libre devant
// soi et le virage à venir. Lissée par un clamp pour un freinage progressif.
function cruise(v, at, nxt, cars, hero, peds, dt) {
  const range = SAFE + 2 + (v.speed * v.speed) / (2 * PLAN_DECEL);
  const gap = clearance(v, at, cars, hero, peds, range);
  const goal = Math.min(v.cruise, safeSpeed(gap)) /
    (1 + Math.abs(delta(nxt.yaw - v.yaw)) * 0.9);
  v.speed += T.MathUtils.clamp(goal - v.speed, -14 * dt, 5 * dt);
}

export function traffic(scene, cars, city) {
  const path = new T.CatmullRomCurve3(
    circuit.slice(0, -1).map(([x, z]) => new T.Vector3(x, 0, z)),
    true,
  );
  path.arcLengthDivisions = 1200;
  const length = path.getLength();
  function sample(v, t) {
    const a = path.getPointAt(t),
      d = path.getTangentAt(t).multiplyScalar(v.sign);
    return {
      x: a.x - 2.55 * d.z,
      z: a.z + 2.55 * d.x,
      yaw: Math.atan2(-d.x, -d.z),
    };
  }
  for (let i = 0; i < 16; i++) {
    const v = vehicle(
      scene,
      i % 4 === 0 ? 1 : 0,
      0,
      0,
      0,
      [0x548aa3, 0xf5ebca, 0xe68c47, 0x40516c, 0x93c6b5][i % 5],
    );
    v.ai = true;
    v.t = (i + 0.55) / 16;
    v.sign = i % 2 ? 1 : -1;
    v.cruise = 9 + (i % 5);
    const a = sample(v, v.t);
    v.p.set(a.x, 0, a.z);
    v.heading = v.yaw = a.yaw;
    pose(v);
    cars.push(v);
  }
  const pedestrians = population(scene, cars, city);
  return function update(dt, hero, closed) {
    for (const v of cars) {
      if (!v.ai) continue;
      if (closed) {
        v.off = true;
        continue;
      }
      if (v.off) {
        if (
          dist(v.p, hero.p) < 12 ||
          cars.some((o) => o !== v && !o.off && dist(o.p, v.p) < 5)
        )
          continue;
        v.off = false;
        if (!valid(v, city, cars)) {
          v.off = true;
          continue;
        }
      }
      const t = (v.t + (v.sign * v.speed * dt) / length + 1) % 1,
        next = sample(v, t);
      const ahead = sample(
        v,
        (v.t + (v.sign * (4 + v.speed * 0.32)) / length + 1) % 1,
      );
      const blocked =
        cars.some((o) => o !== v && touches(o, ahead.x, ahead.z, 1.32)) ||
        (!hero.car && dist(hero.p, ahead) < 1.9) ||
        pedestrians.near(ahead.x, ahead.z, 1.3);
      const goal = blocked
        ? 0
        : v.cruise / (1 + Math.abs(delta(ahead.yaw - v.yaw)) * 0.9);
      v.speed += T.MathUtils.clamp(goal - v.speed, -19 * dt, 5 * dt);
      if (advance(v, city, cars, next.x, next.z, next.yaw)) v.t = t;
      else v.speed = 0;
      v.heading = v.yaw;
      pose(v);
    }
    pedestrians(dt, hero);
  };
}

// Parcours locaux issus des lignes OSM. Les demi-tours restent aux extrémités.
export function localTraffic(scene, cars, roads, city) {
  const moving = [];
  const palette = [0x304960, 0xefeee1, 0x446176, 0xd94731, 0xb3b6b9];
  for (const [w, p] of roads) {
    if (p.length < 3) continue;
    const curve = new T.CurvePath();
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i];
      if (a[0] !== b[0] || a[1] !== b[1])
        curve.add(new T.LineCurve(new T.Vector2(...a), new T.Vector2(...b)));
    }
    const len = curve.getLength();
    if (w >= 7 && len > 125 && moving.length < 65) {
      const i = moving.length;
      const v = vehicle(scene, i % 6 === 1 ? 1 : 0, 0, 0, 0, palette[i % 5]);
      v.ai = true;
      v.speed = v.cruise = 8 + (i % 6);
      v.root.visible = false;
      v.off = true;
      moving.push({
        v,
        curve,
        len,
        t: (0.37 + i * 0.618) % 1,
        sign: i % 2 ? 1 : -1,
      });
      cars.push(v);
    }
  }
  const pedestrians = population(scene, cars, city, roads);
  // Le véhicule avance vers -Z dans son repère : son côté droit est +X.
  // Position de la voie à l'abscisse tt de la courbe, décalée vers la droite.
  function lane(a, tt) {
    tt = T.MathUtils.clamp(tt, 0, 1);
    const p = a.curve.getPoint(tt),
      n = a.curve.getPoint(T.MathUtils.clamp(tt + a.sign * 0.008, 0, 1));
    const yaw = Math.atan2(p.x - n.x, p.y - n.y);
    return { x: p.x + 1.72 * Math.cos(yaw), z: p.y - 1.72 * Math.sin(yaw), yaw };
  }
  let elapsed = 0;
  return function tick(dt, h) {
    elapsed += dt;
    if (elapsed < 1 / 36) return;
    dt = elapsed;
    elapsed = 0;
    for (const a of moving) {
      const v = a.v;
      if (!v.ai) continue;
      // Anticiper sur la courbe, distance de sécurité et priorités comprises.
      const at = (d) => lane(a, a.t + (a.sign * d) / a.len);
      cruise(v, at, at(2), cars, h, pedestrians.near, dt);
      let t = a.t + (dt * a.sign * v.speed) / a.len;
      if (t > 1 || t < 0) {
        a.sign *= -1;
        t = T.MathUtils.clamp(t, 0, 1);
      }
      const { x, z, yaw } = lane(a, t);
      if (Math.hypot(x - h.p.x, z - h.p.z) > 168) {
        a.t = t;
        v.off = true;
        continue;
      }
      if (v.off) {
        // Hors champ, la position précédente ne correspond plus à la route.
        // N'afficher la voiture qu'à partir d'un emplacement réellement libre.
        v.p.x = x;
        v.p.z = z;
        v.yaw = yaw;
        a.t = t;
        v.off = false;
        if (Math.hypot(x - h.p.x, z - h.p.z) < 8 || !valid(v, city, cars)) {
          v.off = true;
          continue;
        }
      } else if (advance(v, city, cars, x, z, yaw)) a.t = t;
      else v.speed = 0;
      v.heading = v.yaw;
      pose(v);
    }
    pedestrians(dt, h);
  };
}
