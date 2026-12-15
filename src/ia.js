import * as T from "three";
import { circuit, height } from "./monde.js";
import { vehicle, model, pose, touches, delta, dist } from "./vehicules.js";
export function traffic(scene, cars) {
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
  const people = [];
  const walks = [
    [-104, 1, 80],
    [-85, 24, 96],
    [253, 410, -18],
    [42, 162, -4.8],
    [-396, -306, 106],
    [81, 156, -67],
    [74, 169, -50],
    [256, 398, -34],
    [-164, -44, 72],
  ];
  walks.forEach(([a, b, c], j) => {
    for (let i = 0; i < 4; i++) {
      const root = model("ped" + i, (box) => {
        box(
          0,
          1.08,
          0,
          0.49,
          0.72,
          0.31,
          [0xdec59c, 0x6a9d88, 0xeb765b, 0x4d73a0][i],
        );
        box(0, 1.61, 0, 0.33, 0.36, 0.33, 0xbc835f);
        box(0, 1.8, 0, 0.36, 0.16, 0.35, 0x372b2c);
        for (const s of [-1, 1])
          box(s * 0.12, 0.42, s * 0.055, 0.19, 0.84, 0.22, 0x253448);
      });
      scene.add(root);
      people.push({
        root,
        a,
        b,
        c,
        vertical: j < 2 || j === 8,
        t: (i + 0.3) / 4,
        sign: i % 2 ? 1 : -1,
      });
    }
  });
  let clock = 0;
  return function update(dt, hero, closed) {
    clock += dt;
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
      if (
        cars.some((o) => o !== v && touches(o, next.x, next.z, 1.96)) ||
        (!hero.car && dist(hero.p, next) < 2.4)
      ) {
        v.speed = 0;
        continue;
      }
      v.t = t;
      v.p.x = next.x;
      v.p.z = next.z;
      v.heading = v.yaw = next.yaw;
      pose(v);
    }
    for (const p of people) {
      p.t += (dt * p.sign * 1.52) / (p.vertical ? p.c - p.b : p.b - p.a);
      if (p.t > 1 || p.t < 0) {
        p.t = T.MathUtils.clamp(p.t, 0, 1);
        p.sign *= -1;
      }
      const x = p.vertical ? p.a : T.MathUtils.lerp(p.a, p.b, p.t),
        z = p.vertical ? T.MathUtils.lerp(p.b, p.c, p.t) : p.c;
      p.root.visible = Math.hypot(x - hero.p.x, z - hero.p.z) < 105;
      if (!p.root.visible) continue;
      const evade = hero.car && Math.hypot(x - hero.p.x, z - hero.p.z) < 4;
      p.root.position.set(
        x + (evade && p.vertical ? 2 : 0),
        height(x, z) + 0.04 * Math.sin(clock * 10 + p.a),
        z + (evade && !p.vertical ? 2 : 0),
      );
      p.root.rotation.z = Math.sin(clock * 6 + p.a) * 0.05;
      p.root.rotation.y =
        (p.vertical ? Math.PI : -Math.PI / 2) + (p.sign < 0 ? Math.PI : 0);
    }
  };
}

// Parcours locaux issus des lignes OSM. Les demi-tours restent aux extrémités.
export function localTraffic(scene, cars, roads) {
  const moving = [],
    people = [];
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
      v.speed = 8 + (i % 6);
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
    } else if (w <= 3.5 && len > 38 && people.length < 145) {
      const i = people.length;
      const root = model("pedlocal" + (i % 5), (b) => {
        b(0, 1.08, 0, 0.49, 0.76, 0.32, palette[i % 5]);
        b(0, 1.62, 0, 0.33, 0.36, 0.33, 0xcd916d);
        b(0, 1.76, 0, 0.35, 0.16, 0.34, 0x492f25);
        for (const s of [-1, 1]) {
          b(s * 0.119, 0.4, s * 0.07, 0.195, 0.84, 0.21, 0x263346);
          b(s * 0.305, 1.08, 0, 0.13, 0.61, 0.18, palette[i % 5]);
        }
      });
      scene.add(root);
      root.visible = false;
      people.push({ root, curve, len, t: (i * 0.618) % 1, sign: 1 });
    }
  }
  let elapsed = 0,
    clock = 0;
  return function tick(dt, h) {
    elapsed += dt;
    if (elapsed < 1 / 36) return;
    dt = elapsed;
    elapsed = 0;
    clock += dt;
    for (const a of moving) {
      const v = a.v;
      if (!v.ai) continue;
      let t = a.t + (dt * a.sign * v.speed) / a.len;
      if (t > 1 || t < 0) {
        a.sign *= -1;
        t = T.MathUtils.clamp(t, 0, 1);
      }
      const p = a.curve.getPoint(t),
        n = a.curve.getPoint(T.MathUtils.clamp(t + a.sign * 0.008, 0, 1));
      const yaw = Math.atan2(p.x - n.x, p.y - n.y);
      const x = p.x - 1.72 * Math.cos(yaw),
        z = p.y + 1.72 * Math.sin(yaw);
      if (Math.hypot(x - h.p.x, z - h.p.z) > 168) {
        a.t = t;
        v.off = true;
        continue;
      }
      if (
        Math.hypot(x - h.p.x, z - h.p.z) < 3.3 ||
        cars.some(
          (other) => other !== v && !other.off && touches(other, x, z, 2.52),
        )
      )
        continue;
      v.off = false;
      v.p.x = x;
      v.p.z = z;
      v.yaw = v.heading = yaw;
      a.t = t;
      pose(v);
    }
    for (const a of people) {
      a.t += (a.sign * dt * 1.52) / a.len;
      if (a.t < 0 || a.t > 1) {
        a.sign *= -1;
        a.t = T.MathUtils.clamp(a.t, 0, 1);
      }
      const p = a.curve.getPoint(a.t),
        n = a.curve.getPoint(T.MathUtils.clamp(a.t + a.sign * 0.02, 0, 1));
      a.root.visible = Math.hypot(p.x - h.p.x, p.y - h.p.z) < 95;
      if (!a.root.visible) continue;
      a.root.position.set(
        p.x,
        height(p.x, p.y) + 0.045 * Math.sin(clock * 10 + p.x),
        p.y,
      );
      a.root.rotation.y = Math.atan2(p.x - n.x, p.y - n.y);
      a.root.rotation.z = Math.sin(clock * 6 + p.x) * 0.06;
    }
  };
}
