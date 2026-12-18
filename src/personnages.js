import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as T from "three";
import { gait } from "./demarche.js";
import { height } from "./monde.js";
export function axel(scene, world, id = 0) {
  const root = new T.Group();
  scene.add(root);
  const coat = [0x202e47, 0xd7452c, 0x137a77][id],
    skin = [0xd39a74, 0xb67854, 0xe7ad88][id],
    hair = [0x35241e, 0x3c271c, 0x191927][id],
    pants = [0x1c273c, 0x283143, 0x1f2336][id],
    stripe = [0xe8ecf1, 0xffdca2, 0x48dfbe][id],
    shoe = 0x181821;
  if (id === 1) root.scale.set(1.09, 1.035, 1.05);
  if (id === 2) root.scale.set(.89, .946, .94);

  // Un maillage par segment articulé. Sections [hauteur, rayon X, rayon Z, décalage Z].
  const cloth = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x15161a, shininess: 18 });
  function segment(parent, x, y, draw) {
    const pieces = [];
    function add(g, color) {
      const c = new T.Color(color), a = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
      g.deleteAttribute('uv');
      g.setAttribute('color', new T.BufferAttribute(a, 3));
      pieces.push(g);
    }
    function oval(color, x, y, z, w, h, d, angle = 0, tilt = 0) {
      add(new T.SphereGeometry(1, 12, 8).scale(w, h, d)
        .rotateX(tilt).rotateZ(angle).translate(x, y, z), color);
    }
    function shape(color, rows, x = 0) {
      const n = 16, vertices = [], indices = [];
      for (const [y, w, d, z = 0] of rows) {
        for (let i = 0; i < n; i++) {
          const a = i * Math.PI * 2 / n;
          vertices.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
        }
      }
      for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
        const a = j * n + i, b = j * n + (i + 1) % n;
        indices.push(a, b, a + n, b, b + n, a + n);
      }
      const top = (rows.length - 1) * n;
      for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i, top, top + i, top + i + 1);
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      g.setIndex(indices);
      g.computeVertexNormals();
      add(g, color);
    }
    draw(shape, oval);
    const mesh = new T.Mesh(mergeGeometries(pieces), cloth);
    mesh.position.set(x, y, 0);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const feet = [], arms = [], legs = [], knees = [], elbows = [];
  for (const s of [-1, 1]) {
    const thigh = segment(root, s * .096, .925, (shape) => {
      shape(pants, [[-.47, .049, .054], [-.424, .072, .077], [-.34, .075, .09],
      [-.15, .095, .113], [.012, .102, .116], [.068, .09, .092]]);
    });
    const calf = segment(thigh, 0, -.43, (shape, oval) => {
      shape(pants, [[-.404, .06, .073], [-.37, .069, .077], [-.276, .056, .073, .01],
      [-.13, .076, .087, .015], [-.025, .072, .078], [.041, .055, .062]]);
    });
    const foot = segment(calf, 0, -.398, (shape, oval) => {
      shape(id ? 0xe5e6da : shoe, [[-.495, .056, .13, -.056], [-.482, .066, .148, -.056],
      [-.454, .066, .145, -.056]]);
      shape(shoe, [[-.458, .066, .146, -.056], [-.425, .065, .137, -.051],
      [-.404, .06, .105, -.027], [-.361, .054, .068]]);
      if (id) oval(stripe, 0, -.406, -.127, .052, .009, .012);
    });
    foot.geometry.translate(0,.398,0);
    feet.push(foot);
    const arm = segment(root, s * .238, 1.446, (shape, oval) => {
      shape(coat, [[-.35, .052, .058], [-.302, .064, .067], [-.19, .071, .078],
      [-.04, .077, .089], [.021, .074, .082], [.063, .052, .064], [.074, .023, .034]]);
      if (id) shape(stripe, [[-.133, .075, .084], [-.105, .077, .086]]);
    });
    const forearm = segment(arm, 0, -.313, (shape, oval) => {
      shape(coat, [[-.26, .051, .056], [-.19, .052, .055], [-.087, .064, .07],
      [-.016, .063, .071], [.035, .051, .055]]);
      shape(stripe, [[-.278, .044, .047], [-.255, .049, .052]]);
      oval(skin, 0, -.326, 0, .043, .082, .054);
      oval(skin, -s * .028, -.319, -.038, .023, .047, .027);
      if (s === -1) oval(0xccaf6c, -.047, -.259, 0, .009, .025, .025);
    });
    arm.rotation.z = s * .063;
    forearm.rotation.x = .18;
    const side = s < 0 ? "D" : "G";
    thigh.name = "Cuisse"+side;
    calf.name = "Jambe"+side;
    arm.name = "Bras"+side;
    forearm.name = "AvantBras"+side;
    legs.push(thigh);
    knees.push(calf);
    arms.push(arm);
    elbows.push(forearm);
  }

  const body = segment(root, 0, 0, (shape, oval) => {
    shape(pants, [[.824, .14, .088], [.9, .199, .127], [1.055, .168, .113]]);
    shape(coat, [[id ? .967 : .866, .204, .149], [1.02, .191, .14],
    [1.12, id === 2 ? .158 : .18, .125], [1.32, .214, .147, -.008],
    [1.441, .232, .136], [1.494, .202, .112], [1.533, .09, .084]]);
    shape(skin, [[1.49, .082, .076], [1.616, .066, .074, -.009]]);
    if (!id) {
      shape(stripe, [[1.487, .105, .094], [1.55, .085, .081]]);
      oval(stripe, 0, 1.405, -.13, .091, .149, .026, 0, -.18);
      oval(0xb72d31, 0, 1.334, -.164, .025, .152, .013);
      oval(0x922733, 0, 1.458, -.151, .035, .038, .019);
      for (const s of [-1, 1]) {
        oval(0x334562, s * .069, 1.351, -.145, .044, .17, .015, -s * .4);
        oval(0x354968, s * .101, 1.447, -.12, .036, .083, .015, s * .34);
        oval(0x101c32, s * .13, 1.041, -.111, .055, .014, .017);
      }
      oval(stripe, -.145, 1.317, -.125, .036, .012, .014, .1);
      for (const y of [1.064, 1.153]) oval(0x997d54, 0, y, -.132, .012, .012, .009);
    } else if (id === 1) {
      shape(stripe, [[1.304, .219, .152, -.008], [1.38, .228, .151, -.005]]);
      shape(0x822b23, [[.957, .205, .152], [1.014, .197, .145]]);
      shape(0x822b23, [[1.49, .112, .103], [1.548, .094, .093]]);
      oval(0x453531, 0, 1.235, -.138, .009, .262, .022);
    } else {
      shape(0x114e57, [[1.46, .161, .14], [1.545, .121, .115]]);
      oval(0x202639, 0, 1.232, .166, .151, .239, .091);
      oval(0x323d51, 0, 1.216, .223, .126, .159, .05);
      oval(stripe, 0, 1.249, .272, .096, .011, .007);
      for (const s of [-1, 1]) oval(0x212c39, s * .132, 1.363, -.111, .03, .165, .029, -s * .21);
    }
  });
  const head = segment(root, 0, 0, (shape, oval) => {
    // Profil du menton, des pommettes et du crâne.
    shape(skin, [[1.569, .041, .054, -.057], [1.6, .077, .085, -.037],
    [1.674, .097, .109, -.017], [1.753, .098, .112, -.007],
    [1.798, .076, .091], [1.814, .042, .054]]);
    oval(skin, 0, 1.664, -.124, .016, .034, .023, 0, .3);
    oval(0x8c4f43, 0, 1.619, -.123, .028, .004, .004);
    oval(hair, 0, 1.72, .045, .106, .123, .094);
    oval(hair, 0, 1.778, -.002, .11, .073, .127, -.12);
    for (const s of [-1, 1]) {
      oval(skin, s * .097, 1.666, .003, .017, .036, .021);
      oval(hair, s * .092, 1.732, -.025, .015, .055, .044);
      oval(hair, s * .042, 1.719, -.112, .032, .006, .007, -s * .12);
      if (id === 2) {
        oval(0x362524, s * .041, 1.696, -.119, .016, .006, .004);
      } else {
        oval(0x142031, s * .046, 1.691, -.119, .043, .029, .012);
        oval(0x3d5567, s * .046, 1.702, -.129, .032, .006, .003);
        oval(shoe, s * .092, 1.699, -.052, .007, .006, .073);
      }
    }
    if (id === 0) {
      oval(shoe, 0, 1.698, -.124, .033, .005, .006);
      for (let i = -2; i <= 2; i++)
        oval(0x482f23, i * .031, 1.801, -.047, .048, .045, .093, -.3, -.17);
    } else if (id === 1) {
      oval(shoe, 0, 1.698, -.124, .033, .005, .006);
      oval(0xb03422, 0, 1.788, .001, .12, .089, .139);
      oval(coat, 0, 1.765, -.134, .115, .013, .105);
    } else {
      shape(stripe, [[1.748, .113, .132], [1.769, .114, .135]]);
      oval(hair, 0, 1.791, .142, .072, .075, .089);
      oval(hair, 0, 1.652, .192, .053, .155, .05, 0, -.26);
      oval(stripe, 0, 1.755, .163, .061, .023, .066);
    }
  });
  head.geometry.translate(0,-1.57,0);
  head.position.y = 1.57;
  const shade = new T.Mesh(
    new T.CircleGeometry(0.45, 20),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.32,
      color: 0x151526,
      depthWrite: false,
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  scene.add(shade);
  const motion = gait(id, legs, knees, arms, elbows);
  motion.bind(body,head,feet);
  let vy = 0,
    grounded = true;
  const p = root.position;
  function reset(x, z) {
    p.set(x, height(x, z), z);
    vy = 0;
    grounded = true;
    root.rotation.y = 0;
    ride(false);
  }
  const home = [
    [120, -74],
    [-86.5, 48],
    [-326, 112],
  ][id];
  reset(...home);
  const hero = {
    id,
    home,
    name: ["Axel", "Alexander", "Akira"][id],
    color: ["#ff6651", "#ffc452", "#4ae3c1"][id],
    money: [1250, 800, 950][id],
    skill: ["Plaidoirie", "Temps ralenti", "Parkour"][id],
    cd: 0,
    duration: [120, 32, 28][id],
    power: 0,
    car: null,
    stars: 0,
    lost: 0,
    yaw: 0,
    shade,
  };

  function move(dt, keys, yaw) {
    const x = p.x, z = p.z;
    const f = Number(keys.has("w") || keys.has("z")) - Number(keys.has("s")),
      r = Number(keys.has("d")) - Number(keys.has("a") || keys.has("q"));
    const speed =
      id === 2 && hero.power > 0 ? 13 : keys.has("shift") ? 8.6 : 3.75;
    const dir = new T.Vector3(r, 0, -f)
      .normalize()
      .applyAxisAngle(new T.Vector3(0, 1, 0), yaw);
    if (f || r) {
      const delta = Math.atan2(-dir.x, -dir.z) - root.rotation.y;
      root.rotation.y +=
        Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-16 * dt));
      const steps = Math.ceil(speed * dt / .25);
      for (let i = 0; i < steps; i++) {
        for (const axis of ["x", "z"]) {
          if (!dir[axis]) continue;
          const old = p[axis];
          p[axis] += dir[axis] * speed * dt / steps;
          if (world.occupied?.(p.x, p.z)) p[axis] = old;
          else if (!world.clear(p.x, p.z, p.y)) {
            const top = world.ledge(p.x, p.z);
            if (id === 2 && hero.power > 0 && top > p.y && top - p.y <= 2.1 &&
                world.clear(p.x, p.z, top)) p.y = top;
            else p[axis] = old;
          }
        }
      }
    }
    if (keys.has(" ") && grounded) {
      vy = 6.9;
      grounded = false;
      keys.delete(" ");
    }
    const floor = Math.max(height(p.x, p.z), world.ledge(p.x, p.z));
    if (p.y > floor + 0.3) grounded = false;
    vy -= 18 * dt;
    p.y += vy * dt;
    if (grounded || p.y <= floor) {
      grounded = true;
      p.y = floor;
      vy = 0;
    }
    shade.position.set(p.x, floor + 0.046, p.z);
    motion.step(dt, Math.hypot(p.x-x,p.z-z), grounded);
  }
  function ride(seated) {
    motion.rest();
    legs.forEach((leg, i) => {
      leg.position.x = (i ? 1 : -1) * (seated ? 0.207 : 0.096);
      leg.rotation.x = seated ? 1.19 : 0;
      knees[i].rotation.x = seated ? -1.32 : 0;
      arms[i].rotation.x = seated ? .35 : 0;
      elbows[i].rotation.x = seated ? .84 : .18;
    });
  }
  // Réaffecter les articulations en une fois, même si le joueur court déjà.
  function installAvatar(model) {
    const links = [[legs,"Cuisse"], [knees,"Jambe"], [arms,"Bras"], [elbows,"AvantBras"]]
      .flatMap(([pair, name]) => ["D","G"].map((side, i) =>
        ({ pair, i, joint: model.getObjectByName(name + side) })));
    if (links.some(link => !link.joint)) throw Error("Articulations manquantes");
    for (const { pair, i, joint } of links) {
      joint.rotation.x = pair[i].rotation.x;
      if (pair === legs) joint.position.x = pair[i].position.x;
      pair[i] = joint;
    }
    motion.bind(model.getObjectByName("Buste"), model.getObjectByName("Tete"),
      ["D","G"].map(side => model.getObjectByName("Pied"+side)));
    root.clear();
    root.add(model);
  }
  return Object.assign(hero, { p, move, reset, root, ride, installAvatar });
}
