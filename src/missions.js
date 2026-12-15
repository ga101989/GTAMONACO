import * as T from "three";
import { circuit, height } from "./monde.js";
import { dist } from "./vehicules.js";
export const jobs = [
  { x: 120, z: -74, name: "Livraison express", pay: 650, color: "#ff795a" },
  { x: -89, z: 48, name: "Grand tour", pay: 1200, color: "#ffca54" },
  { x: -326, z: 112, name: "Les trois clés", pay: 1800, color: "#45f1bc" },
];
const gates = [...circuit.slice(1, -1), [-96, 48]];
// Repères indicatifs sur le plan, dans le sens de chaque trajet.
const port = [
  [116.8, -73],
  [114, -60],
  [85, -60],
  [40, -59],
  [21, -57],
  [-50, -17],
  [-85, -9],
  [-99, 8],
  [-99, 60],
  [-93, 72],
];
const palace = [
  [-326, 112],
  [-324, 98],
  [-295, 98],
  [-274, 75],
  [-254, 76],
  [-253, 116],
  [-202, 126],
  [-199, 141],
  [-199, 162],
  [-175, 160],
];
const gallery = [
  [-89, 48],
  [-92, 11],
  [-78, -4],
  [-44, -11],
  [32, -55],
  [93, -56],
  [145, -55],
  [170, -48],
  [172, -24],
  [190, -9],
  [188, 2],
  [153, 4],
  [43, 4],
];
export function missions(scene, heroes, notify) {
  const markers = jobs.map((j) => {
    const group = new T.Group(),
      mat = new T.MeshBasicMaterial({
        color: j.color,
        transparent: true,
        opacity: 0.81,
        depthWrite: false,
      });
    const ring = new T.Mesh(new T.TorusGeometry(2.4, 0.11, 6, 36), mat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const pointer = new T.Mesh(new T.OctahedronGeometry(0.72), mat);
    pointer.position.y = 4.2;
    group.add(pointer);
    scene.add(group);
    return group;
  });
  let active = -1,
    phase = 0,
    left = 0,
    clock = 0,
    delivery = null;
  const won = [0, 0, 0];
  function finish(h) {
    const job = jobs[active];
    if (active === 2) heroes.forEach((p) => (p.money += 600));
    else h.money += job.pay;
    won[active]++;
    notify(
      job.name +
        " réussie · " +
        (active === 2 ? "+600 € chacun" : "+" + job.pay + " €"),
    );
    active = -1;
    delivery = null;
  }
  function cancel(message = "Mission abandonnée") {
    if (active < 0) return;
    active = -1;
    delivery = null;
    notify(message);
  }
  function nearest(h) {
    return jobs.findIndex((j) => dist(h.p, j) < 8);
  }
  function interact(h) {
    if (active === 2 && phase === 3 && h.id === 0 && dist(h.p, jobs[0]) < 9) {
      h.stars = 0;
      finish(h);
      return;
    }
    if (active !== -1) return;
    const i = nearest(h);
    if (i < 0) {
      notify("Rejoins un losange de mission");
      return;
    }
    if (i === 2 && h.id !== 2) {
      notify("Passe à Akira avec Tab");
      return;
    }
    if (i === 2 && h.car) {
      notify("Descends pour commencer");
      return;
    }
    active = i;
    phase = 0;
    left = [105, 165, 300][i];
    notify(
      (i === 1 ? "Circuit fermé · " : "") +
        jobs[i].name +
        " · " +
        jobs[i].pay +
        " €",
    );
  }
  function goal(h) {
    if (active === 0 && delivery && h.car !== delivery)
      return {
        x: delivery.p.x,
        z: delivery.p.z,
        text: delivery.driver
          ? "Tab · Reprends " + delivery.driver.name
          : "E · Retrouve la voiture de livraison",
      };
    if (active === 0)
      return delivery
        ? { x: -90, z: 72, text: "Livre la même voiture au port" }
        : { x: 116.8, z: -73, text: "Monte dans une voiture avec E" };
    if (active === 1) {
      const [x, z] = gates[phase];
      return {
        x,
        z,
        text: h.car
          ? "Porte " + (phase + 1) + " / " + gates.length
          : "Monte dans un véhicule",
      };
    }
    if (active === 2) {
      const [id, x, z, label] = [
        [2, -175, 160, "À pied, récupère la clé au Palais"],
        [1, 153, 2, "Entre dans le tunnel en véhicule"],
        [1, 43, 2, "Traverse le tunnel vers le port"],
        [0, 120, -74, "F · Fais diversion au Casino"],
      ][phase];
      return {
        x,
        z,
        text: h.id === id ? label : "Tab · Passe à " + heroes[id].name,
      };
    }
    return null;
  }
  function update(dt, h) {
    clock += dt;
    if (active >= 0) {
      left -= dt;
      if (left <= 0) cancel("Temps écoulé · Retour au départ");
      else {
        if (active === 0 && !delivery && h.car && h.car.type !== 2)
          delivery = h.car;
        const g = goal(h),
          d = dist(g, h.p);
        if (active === 0 && d < 9 && delivery && h.car === delivery) finish(h);
        else if (active === 1 && h.car && d < 8.5) {
          phase++;
          if (phase === gates.length) finish(h);
        } else if (active === 2 && d < 8) {
          if (phase === 0 && h.id === 2 && !h.car) {
            phase++;
            notify("Clé récupérée · Alexander prend le relais");
          } else if ((phase === 1 || phase === 2) && h.id === 1 && h.car) {
            phase++;
            if (phase === 2) {
              h.stars = Math.max(2, h.stars);
              h.lost = 0;
              notify("Traverse la galerie vers le port");
            } else {
              heroes[1].stars = 0;
              heroes[0].stars = 2;
              notify("Au tour d’Axel · Retour au Casino");
            }
          }
        }
      }
    }
    markers.forEach((m, i) => {
      m.visible = active < 0 || active === i;
      if (!m.visible) return;
      const g = active === i ? goal(h) : jobs[i];
      m.position.set(g.x, height(g.x, g.z) + 0.24, g.z);
      m.children[1].rotation.y = clock * 2;
      m.children[1].position.y = 4.3 + 0.32 * Math.sin(clock * 3);
      m.children[0].scale.setScalar(active === 1 ? 2.45 : 1);
    });
  }
  function route(h) {
    if (active === 0) return port;
    if (active === 1) return [[-96, 48], ...gates];
    if (active === 2) {
      if (!phase) return palace;
      if (phase < 3) return gallery;
      if (dist(h.p, jobs[0]) > 25) return port.slice().reverse();
    }
    return [];
  }
  return {
    route,
    get active() {
      return active;
    },
    get left() {
      return left;
    },
    get delivery() {
      return delivery;
    },
    won,
    goal,
    nearest,
    interact,
    cancel,
    update,
  };
}
