import * as T from "three";
import { height } from "./monde.js";
import { vehicle, pose, dist, delta, valid } from "./vehicules.js";
export function police(scene, city, notify) {
  const units = [];
  let spawn = 0,
    flash = 0,
    held = 0;
  function remove(v) {
    scene.remove(v.root);
    if (v.lamp) {
      v.lamp.geometry.dispose();
      v.lamp.material.dispose();
    }
  }
  function clear() {
    for (const v of units) remove(v);
    units.length = 0;
    spawn = 0;
    held = 0;
  }
  function sight(a, b) {
    const n = Math.ceil(dist(a, b) / 1.4);
    for (let i = 1; i < n; i++) {
      const t = i / n,
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t,
        y = a.y + (b.y - a.y) * t + 1.4;
      if (height(x, z) > y || !city.clear(x, z, y, 0.05)) return false;
    }
    return true;
  }
  function update(dt, h) {
    if (!h.stars) {
      if (units.length) clear();
      h.lost = 0;
      return;
    }
    spawn -= dt;
    flash += dt;
    if (units.length < h.stars && spawn <= 0) {
      spawn = 2.3;
      const v = vehicle(scene, 3, 0, 0, 0, 0xe0ebfa);
      let found = false;
      for (let i = 0; i < 36; i++) {
        const a = (h.car?.yaw ?? h.root.rotation.y) + i * 2.4,
          r = 22 + (i % 5) * 3;
        v.p.set(h.p.x + Math.sin(a) * r, 0, h.p.z + Math.cos(a) * r);
        v.yaw = a;
        pose(v);
        if (valid(v, city, units) && sight(v.p, h.p)) {
          found = true;
          break;
        }
      }
      if (found) {
        v.last = h.p.clone();
        units.push(v);
      } else scene.remove(v.root);
    }
    while (units.length > h.stars) remove(units.pop());
    let seen = false,
      caught = false;
    for (const v of units) {
      const d = dist(v.p, h.p);
      const angle = Math.atan2(v.p.x - h.p.x, v.p.z - h.p.z);
      const sees =
        d < 52 + h.stars * 8 &&
        (d < 12 || Math.abs(delta(angle - v.yaw)) < 1.46) &&
        sight(v.p, h.p);
      if (sees) {
        v.last.copy(h.p);
        seen = true;
      }
      const turn = delta(
        Math.atan2(v.p.x - v.last.x, v.p.z - v.last.z) - v.yaw,
      );
      v.yaw += T.MathUtils.clamp(turn, -dt * 2.6, dt * 2.6);
      const stop = h.car ? 4.3 : 2.7;
      const speed = Math.min(
        10 + h.stars * 4.4,
        Math.max(0, dist(v.p, v.last) - stop) * (1.3 + h.stars * 0.24),
      );
      const ds = speed * dt * Math.max(0, Math.cos(turn));
      const x = v.p.x,
        z = v.p.z;
      v.p.x -= ds * Math.sin(v.yaw);
      v.p.z -= ds * Math.cos(v.yaw);
      if (
        !valid(v, city) ||
        units.some((o) => o !== v && dist(v.p, o.p) < 3.6)
      ) {
        v.p.x = x;
        v.p.z = z;
      }
      pose(v);
      if (!v.lamp) {
        v.lamp = new T.Mesh(
          new T.BoxGeometry(0.65, 0.19, 0.33),
          new T.MeshBasicMaterial(),
        );
        v.root.add(v.lamp);
        v.lamp.position.y = 1.61;
      }
      v.lamp.position.x = Math.sin(flash * 16) > 0 ? 0.32 : -0.32;
      v.lamp.material.color.set(v.lamp.position.x > 0 ? 0xff3939 : 0x39e5ff);
      if (sees && d < stop + 1.6 && Math.abs(h.car?.speed || 0) < 2)
        caught = true;
    }
    held = caught ? held + dt : 0;
    if (held > 4) {
      const fine = Math.min(h.money, h.stars * 80);
      h.money -= fine;
      h.stars = 0;
      clear();
      notify("Interpellation · −" + fine + " €");
      return;
    }
    h.lost = seen ? 0 : h.lost + dt;
    if (h.lost > 6) {
      h.stars--;
      h.lost = 0;
      if (!h.stars) {
        clear();
        notify("Poursuite terminée");
      }
    }
  }
  return {
    units,
    clear,
    update,
    get held() {
      return held;
    },
  };
}
