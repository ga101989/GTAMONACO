import { equip } from "./parc.js";
import { real, spots } from "./monaco.js";
import { axel } from "./personnages.js";
import { vehicle, drive, dist, touches, overlap, valid, pose, names } from "./vehicules.js";
import { traffic, localTraffic } from "./ia.js";
import { missions } from "./missions.js";
import { police } from "./police.js";
import { height, roads } from "./monde.js";
export function game(scene, city) {
  const heroes = [0, 1, 2].map((i) => axel(scene, city, i));
  const cars = [],
    keys = new Set();
  let index = 0,
    message = "",
    timeout = 0,
    impactDelay = 0,
    godMode = false;
  function notify(t) {
    message = t;
    timeout = 3.1;
  }
  const alarm = police(scene, city, notify),
    mission = missions(scene, heroes, notify, setWanted);
  if (real) {
    heroes.forEach((h, i) => {
      const [, x, z] = spots[i];
      h.reset(x, z);
      h.yaw = i ? 0 : 2.51;
      h.root.rotation.y = h.yaw;
    });
    for (const o of scene.children)
      if (o.isGroup && o.children[0]?.geometry?.type === "TorusGeometry")
        o.visible = false;
    Object.assign(mission, {
      nearest: () => -1,
      interact: () => notify("Les missions sont sur la carte compacte"),
      update: () => {},
    });
  }
  const parked = real
    ? spots.map(([, x, z], i) => [
        i === 2 ? 0 : (i < 2 || i === 8) ? 1 : i % 3,
        x + (i === 0 ? 2.8 : 3),
        z - (i === 0 ? 1.8 : 0),
        i === 0 ? -0.61 : i === 6 ? -1.68 : 0,
        [0xdd3322, 0xf5bd32, 0x259b93, 0x48677f][i % 4],
      ])
    : [
        [1, 116.8, -73, Math.PI, 0xee482d],
        [1, -89.6, 48, 0, 0xffac20],
        [2, -323.3, 112, 0, 0x24bba6],
        [0, 126, -73, Math.PI, 0x497eaa],
        [0, -319, 112, 0, 0xee7656],
        [2, -88, 57, 0, 0x466690],
        [1, 331, -20, Math.PI / 2, 0x5e69da],
        [0, -104, 95, 0, 0x8cccb3],
        [0, -363, 73, Math.PI, 0xbf4f38],
        [2, 219, -45, 0, 0x39c184],
        [0, 180, -41, 0, 0x328c9c],
        [1, -140, 97, 0, 0x305a8a],
      ];
  for (const spec of parked) cars.push(vehicle(scene, ...spec));
  cars[0].owner = 0;
  cars[1].owner = 1;
  cars[2].owner = 2;
  equip(cars[0],0);
  equip(cars[1],1);
  if(real) {
    equip(cars[2],2);
    equip(cars[8],3);
  }
  const ai = real
    ? localTraffic(scene, cars, city.roads, city)
    : traffic(scene, cars, city);
  city.occupied = (x, z, ignore) =>
    cars.some((v) => v !== ignore && touches(v, x, z, .39)) ||
    alarm.units.some((v) => touches(v, x, z, .39)) ||
    heroes.some((h) => h !== heroes[index] && !h.car &&
      (x - h.p.x) ** 2 + (z - h.p.z) ** 2 < .78 ** 2);
  city.blocked = (v) =>
    alarm.units.some((o) => overlap(v, o)) ||
    (v.police && cars.some((o) => overlap(v, o))) ||
    heroes.some((h) => !h.car && touches(v, h.p.x, h.p.z, .39));
  // Ne pas se téléporter à travers un mur ou une autre voiture en utilisant E.
  function accessible(v, x, z) {
    const dx = x - v.p.x, dz = z - v.p.z;
    const steps = Math.ceil(Math.hypot(dx, dz) / .25);
    for (let i = 1; i <= steps; i++) {
      const a = v.p.x + dx * i / steps, b = v.p.z + dz * i / steps;
      if (!city.clear(a, b, height(a, b)) || city.occupied(a, b, v)) return false;
    }
    return true;
  }
  function nearest(h) {
    let target = null,
      best = 4.7;
    for (const v of cars) {
      if (v.off || v.driver || Math.abs(v.speed) > 4) continue;
      const d = dist(h.p, v.p);
      if (d < best && accessible(v, h.p.x, h.p.z)) {
        best = d;
        target = v;
      }
    }
    return target;
  }
  function setWanted(h, stars) {
    h.stars = godMode ? 0 : stars;
    h.lost = 0;
  }
  function heat(h, n = 1) {
    setWanted(h, Math.min(5, h.stars + n));
  }
  function toggleGodMode() {
    godMode = !godMode;
    if (godMode) {
      for (const h of heroes) setWanted(h, 0);
      alarm.clear();
    }
    notify(godMode ? "God Mode · Police désactivée" : "Police réactivée");
  }
  function mount(h, v) {
    if (v.owner !== h.id) {
      heat(h);
      v.owner = h.id;
      notify(godMode ? "Véhicule volé" : "Véhicule volé · +1 étoile");
    }
    v.driver = h;
    v.ai = false;
    h.car = v;
    h.p.copy(v.p);
    h.root.visible = false;
    h.shade.visible = false;
    h.yaw = v.yaw;
  }
  function exit(h) {
    const v = h.car;
    if (Math.abs(v.speed) > 3) {
      notify("Freine avant de descendre");
      return false;
    }
    for (const r of [1.7, 2.7, 3.8, 5])
      for (let i = 0; i < 8; i++) {
        const a = v.yaw + (i * Math.PI) / 4,
          x = v.p.x + Math.cos(a) * r,
          z = v.p.z - Math.sin(a) * r;
        if (city.occupied(x, z) || !accessible(v, x, z)) continue;
        h.ride(false);
        v.driver = null;
        v.speed = v.drift = v.skid = 0;
        v.heading = v.yaw;
        h.car = null;
        h.reset(x, z);
        h.root.rotation.y = v.yaw;
        h.root.visible = true;
        h.shade.visible = true;
        h.power = 0;
        return true;
      }
    notify("Pas assez de place pour descendre");
    return false;
  }
  function skill(h) {
    if (h.cd > 0) {
      notify("Recharge · " + Math.ceil(h.cd) + " s");
      return;
    }
    if (h.id === 0 && !h.stars) {
      notify("Aucune étoile à retirer");
      return;
    }
    if (h.id === 1 && !h.car) {
      notify("Monte dans un véhicule");
      return;
    }
    if (h.id === 2 && h.car) {
      notify("Parkour disponible à pied");
      return;
    }
    if (!h.id) h.stars--;
    h.cd = h.duration;
    h.power = [0, 7, 12][h.id];
    notify(h.skill + " · " + ["−1 étoile", "7 secondes", "12 secondes"][h.id]);
  }
  function recover(h) {
    const car = h.car;
    if (!car) return;
    const paths = real ? city.roads.filter(([width]) => width >= 6).map(([,path]) => path) : roads;
    const candidates = [];
    for (const path of paths) {
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i-1], [bx, bz] = path[i];
        const dx = bx-ax, dz = bz-az, length = Math.hypot(dx,dz);
        if (!length) continue;
        let yaw = Math.atan2(-dx,-dz);
        if (Math.cos(yaw-car.yaw) < 0) yaw += Math.PI;
        const count = Math.ceil(length/5);
        for (let j = 0; j < count; j++) {
          const t = (j+.5)/count, x = ax+t*dx, z = az+t*dz;
          const distance = Math.hypot(x-car.p.x,z-car.p.z);
          if (distance >= 4) candidates.push({x,z,yaw,distance});
        }
      }
    }
    candidates.sort((a,b) => a.distance-b.distance);
    const others = cars.filter(other => other !== car);
    const probe = {...car, p: car.p.clone()};
    for (const {x,z,yaw} of candidates) {
      probe.yaw = yaw;
      let clear = true;
      // Vérifier aussi les premiers mètres de redémarrage.
      for (let offset = 0; offset <= 5; offset += 1) {
        probe.p.set(x-offset*Math.sin(yaw),0,z-offset*Math.cos(yaw));
        if (!valid(probe,city,others)) { clear = false; break; }
      }
      if (!clear) continue;
      car.p.set(x,height(x,z),z);
      Object.assign(car,{yaw,heading:yaw,speed:0,steer:0,drift:0,skid:0,wheelAngle:0,engine:null,lastX:x,lastZ:z});
      pose(car);
      h.p.copy(car.p);
      h.yaw = yaw;
      keys.clear();
      notify("Véhicule replacé sur la route");
      return;
    }
    notify("Aucun emplacement dégagé");
  }
  function action(k) {
    const h = heroes[index];
    if (k === "e") {
      if (h.car) exit(h);
      else {
        const v = nearest(h);
        if (v) mount(h, v);
        else notify("Approche-toi d’un véhicule arrêté");
      }
    }
    if (k === "k") toggleGodMode();
    if (k === "t") recover(h);
    if (k === "f") mission.interact(h);
    if (k === "x") mission.cancel();
    if (k === "r") skill(h);
  }
  function change(yaw) {
    const old = heroes[index];
    old.yaw = yaw;
    if (!old.car) old.ride(false);
    if (old.car) {
      old.car.speed = old.car.steer = old.car.drift = old.car.skid = 0;
      old.car.heading = old.car.yaw;
    }
    old.root.visible = !old.car || old.car.type === 2;
    index = (index + 1) % 3;
    alarm.clear();
    keys.clear();
    timeout = 0;
    return heroes[index];
  }
  function step(dt, yaw) {
    const h = heroes[index];
    timeout = Math.max(0, timeout - dt);
    impactDelay -= dt;
    for (const p of heroes) {
      p.cd = Math.max(0, p.cd - dt);
      p.power = Math.max(0, p.power - dt);
    }
    const sim = h.id === 1 && h.power > 0 && h.car ? dt * 0.38 : dt;
    if (h.car) {
      const v = h.car;
      drive(v, sim, keys, city, cars, (speed) => {
        if (impactDelay > 0) return;
        impactDelay = 1.5;
        heat(h, speed > 24 ? 2 : 1);
        notify(godMode ? "Collision" : "Collision · Recherche en cours");
      });
      h.p.copy(v.p);
      if (v.type === 2) {
        h.root.rotation.y = v.yaw;
        h.p.y += 0.08;
        h.ride(true);
        h.root.visible = true;
      }
    } else h.move(sim, keys, yaw);
    ai(sim, h, mission.active === 1);
    if (!godMode) alarm.update(sim, h);
    mission.update(dt, h);
    for (const v of cars) v.root.visible = !v.off && dist(h.p, v.p) < 155;
    for (const p of heroes)
      if (p !== h) {
        p.root.visible = dist(h.p, p.p) < 100 && (!p.car || p.car.type === 2);
        p.shade.visible = p.root.visible && !p.car;
      }
  }
  return {
    heroes,
    cars,
    keys,
    alarm,
    mission,
    step,
    change,
    action,
    nearest,
    notify,
    get godMode() {
      return godMode;
    },
    get h() {
      return heroes[index];
    },
    get message() {
      return timeout > 0 ? message : "";
    },
    travel(x, z) {
      const h = heroes[index];
      if (mission.active >= 0 || h.stars || h.car) {
        notify("Voyage réservé au mode libre, à pied et sans recherche");
        return false;
      }
      for (const [dx,dz] of [[0,0],[0,2],[0,-2],[3,0],[-3,0],[6,0],[-6,0]])
        if (
          city.clear(x + dx, z + dz, height(x + dx, z + dz)) &&
          !city.occupied(x + dx, z + dz) &&
          !heroes.some(o => o !== h && Math.hypot(o.p.x-x-dx,o.p.z-z-dz)<1)
        ) {
          h.reset(x + dx, z + dz);
          return true;
        }
      return false;
    },
  };
}
