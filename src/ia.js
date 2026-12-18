import * as T from "three";
import { population } from "./population.js";
import { circuit } from "./monde.js";
import { vehicle, pose, touches, delta, dist, valid, advance } from "./vehicules.js";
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
        (!hero.car && dist(hero.p, ahead) < 1.9);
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
  let elapsed = 0;
  return function tick(dt, h) {
    elapsed += dt;
    if (elapsed < 1 / 36) return;
    dt = elapsed;
    elapsed = 0;
    for (const a of moving) {
      const v = a.v;
      if (!v.ai) continue;
      v.speed = Math.min(v.cruise, v.speed + 5 * dt);
      let t = a.t + (dt * a.sign * v.speed) / a.len;
      if (t > 1 || t < 0) {
        a.sign *= -1;
        t = T.MathUtils.clamp(t, 0, 1);
      }
      const p = a.curve.getPoint(t),
        n = a.curve.getPoint(T.MathUtils.clamp(t + a.sign * 0.008, 0, 1));
      const yaw = Math.atan2(p.x - n.x, p.y - n.y);
      // Le véhicule avance vers -Z dans son repère : son côté droit est +X.
      const x = p.x + 1.72 * Math.cos(yaw),
        z = p.y - 1.72 * Math.sin(yaw);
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
