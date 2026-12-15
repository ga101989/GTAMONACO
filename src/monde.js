import { real, altitude } from "./monaco.js";
import { garden, casino, coast, facades } from "./riviera.js";
import * as T from "three";
const clamp = (x) => Math.max(0, Math.min(1, x));
export function height(x, z) {
  if (real) return altitude(x, z);
  const hill = Math.max(0, -z - 120) * 0.33;
  const mc =
    clamp((x + 44) / 125) * clamp((355 - x) / 120) * clamp((-z - 6) / 54);
  const rock =
    clamp((z - 92) / 53) * clamp((x + 268) / 56) * clamp((-82 - x) / 40);
  return 1.5 + hill + mc * 17 + rock * 23;
}
export const places = [
  ["Casino", 120, -74],
  ["Port Hercule", -89, 48],
  ["Palais", -175, 164],
  ["Fontvieille", -326, 112],
  ["Larvotto", 332, -16],
  ["Fairmont", 226, -41],
  ["Tunnel", 98, 2],
  ["Stade Louis-II", -362, 77],
  ["Albert-Ier", -94, 96],
];
export const circuit = [
  [-96, 92],
  [-96, 8],
  [-82, -6],
  [-48, -14],
  [26, -57],
  [65, -61],
  [97, -58],
  [139, -58],
  [181, -64],
  [216, -64],
  [226, -56],
  [230, -46],
  [227, -37],
  [219, -33],
  [183, -33],
  [175, -29],
  [175, -20],
  [194, -10],
  [193, -3],
  [186, 2],
  [36, 2],
  [19, 12],
  [13, 24],
  [-6, 24],
  [-16, 15],
  [-61, 15],
  [-77, 29],
  [-77, 66],
  [-64, 80],
  [-64, 94],
  [-76, 107],
  [-94, 107],
  [-96, 92],
];
export const roads = [
  circuit,
  [
    [-410, 98],
    [-295, 98],
    [-272, 75],
    [-226, 75],
    [-179, 93],
    [-96, 93],
  ],
  [
    [-417, -18],
    [-260, -18],
    [-176, 6],
    [-96, 6],
  ],
  [
    [-312, 126],
    [-312, -72],
    [-204, -72],
    [-158, -52],
    [-35, -52],
    [16, -80],
    [60, -80],
    [60, -59],
  ],
  [
    [-156, 116],
    [-156, -49],
  ],
  [
    [228, -46],
    [260, -26],
    [416, -26],
  ],
  [
    [270, -25],
    [270, -96],
    [326, -96],
    [360, -140],
    [172, -140],
    [172, -63],
  ],
  [
    [-96, 0],
    [-96, -94],
    [-146, -115],
    [-264, -115],
    [-302, -144],
    [-300, -157],
    [-277, -168],
    [38, -168],
    [60, -152],
    [60, -83],
  ],
  [
    [62, -151],
    [115, -151],
    [172, -140],
  ],
  [
    [-400, 98],
    [-400, -17],
  ],
];
function land(x, z) {
  if (Math.abs(x) > 420 || z < -204) return false;
  if (x < -350) return z < 150;
  if (x < -268) return z < 132 || (x < -337 && z < 204);
  if (x < -244) return z < 204;
  if (x < -88) return z < 212;
  if (x < -46) return z < 120;
  if (x < 30) return z < 34;
  if (x < 244) return z < 16;
  return z < 8;
}
function nearRoad(x, z, r) {
  for (const path of roads)
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1],
        [u, v] = path[i],
        dx = u - a,
        dz = v - b,
        t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz));
      if (Math.hypot(x - a - dx * t, z - b - dz * t) < r) return true;
    }
  return false;
}
export function world(scene) {
  const gardenSet = garden(scene),
    urban = facades(scene);
  let seed = 412;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const map = document.createElement("canvas");
  map.width = 4096;
  map.height = 2048;
  const c = map.getContext("2d");
  c.scale(4, 4);
  c.translate(512, 256);
  const rect = (x, z, w, d, col) => {
    c.fillStyle = col;
    c.fillRect(x - w / 2, z - d / 2, w, d);
  };
  rect(0, 0, 1024, 512, "#e1cbb2");
  rect(0, -188, 860, 36, "#91a970");
  rect(330, -5, 176, 26, "#ffe2a1");
  rect(-168, 168, 160, 88, "#f3d9b6");
  rect(120, -84, 84, 48, "#f6dfc9");
  for (let x = 80; x < 162; x += 4)
    for (let z = -106; z < -60; z += 4) rect(x, z, 3.91, 3.91, "#ead2bc");
  function stroke(path, w, col, dash = []) {
    c.lineWidth = w;
    c.lineJoin = "round";
    c.strokeStyle = col;
    c.setLineDash(dash);
    c.beginPath();
    path.forEach(([x, z]) => c.lineTo(x, z));
    c.stroke();
    c.setLineDash([]);
  }
  for (const p of roads) stroke(p, 18, "#c4bcb1");
  stroke(circuit, 13.3, "#f7f0da");
  stroke(circuit, 13.36, "#db4e3b", [2, 2]);
  for (const p of roads) stroke(p, 12, "#515563");
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 3; j++)
      rect(
        -101.63 + i * 0.75,
        48 + 0.75 * j,
        0.75,
        0.75,
        (i + j) % 2 ? "#faf3dd" : "#242a3b",
      );
  for (const p of roads) {
    stroke(p, 0.29, "#fff6dc", [3, 4]);
  }
  for (let i = 0; i < 8; i++) rect(90, -63 + i * 1.4, 3, 0.65, "white");
  for (const [x, z] of [
    [-96, 55],
    [208, -64],
    [197, -33],
    [74, 2],
  ])
    for (let i = 0; i < 16; i++) {
      const v = x === -96;
      rect(x + (v ? 6 : i), z + (v ? i : 6), 1, 1, i % 2 ? "white" : "#ef443a");
    }
  const geo = new T.PlaneGeometry(1024, 512, 512, 256);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position,
    indices = [];
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  for (let i = 0; i < geo.index.count; i += 3) {
    let a = geo.index.getX(i),
      b = geo.index.getX(i + 1),
      d = geo.index.getX(i + 2);
    if (land((pos.getX(a) + pos.getX(d)) / 2, (pos.getZ(a) + pos.getZ(d)) / 2))
      indices.push(a, b, d);
  }
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const texture = new T.CanvasTexture(map);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const ground = new T.Mesh(geo, new T.MeshLambertMaterial({ map: texture }));
  ground.receiveShadow = true;
  scene.add(ground);
  const lamps = [],
    blockers = [],
    batches = new Map(),
    detail = [],
    lightMat = new T.MeshBasicMaterial({ color: 0xffd68c }),
    solid = new T.MeshLambertMaterial();
  const shapes = {
    box: new T.BoxGeometry(),
    round: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    cone: new T.CylinderGeometry(0.04, 0.5, 1, 8),
    orb: new T.SphereGeometry(0.5, 12, 8),
    leaf: new T.IcosahedronGeometry(0.5, 0),
  };
  const temp = new T.Object3D();
  function add(
    k,
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    angle = 0,
    fine = false,
    lamp = false,
    tilt = 0,
  ) {
    const size = fine ? 120 : k === "box" && !lamp ? 180 : 1024;
    const id = [
      k,
      Math.floor((x + 512) / size),
      Math.floor((z + 256) / size),
      fine,
      lamp,
    ].join("/");
    if (!batches.has(id)) batches.set(id, { k, fine, lamp, items: [] });
    temp.position.set(x, y, z);
    temp.scale.set(w, h, d);
    temp.rotation.set(0, angle, tilt, "YXZ");
    temp.updateMatrix();
    batches.get(id).items.push([temp.matrix.clone(), new T.Color(color)]);
  }
  const box = (...args) => add("box", ...args);
  function block(x, z, w, d, top = 200) {
    blockers.push({ x, z, w: w / 2, d: d / 2, top });
  }
  const cream = "#fff2d6",
    glass = "#35516a",
    green = "#397563",
    gold = "#de9c50",
    red = "#e96446";
  function palm(x, z, s = 1) {
    const y = height(x, z);
    block(x, z, 0.56, 0.56, y + 6 * s);
    gardenSet.palm(x, y, z, s);
  }
  function house(x, z, w, d, h, col, classic = false) {
    const y = height(x, z),
      top = y + h;
    block(x, z, w, d, top + 1);
    urban.building(
      [
        [x - w / 2, z - d / 2],
        [x + w / 2, z - d / 2],
        [x + w / 2, z + d / 2],
        [x - w / 2, z + d / 2],
      ],
      y,
      h,
      col,
    );
    box(x, top, z, w + 0.65, 0.32, d + 0.65, cream);
    box(
      x,
      top + 0.38,
      z,
      w * 0.94,
      0.55,
      d * 0.94,
      classic ? "#597180" : "#bc7356",
    );
    if (h > 12) box(x, top + 1, z, w * 0.33, 1.3, d * 0.4, col);
    for (let j = 3.5; j < h; j += 3.4) {
      box(x, y + j, z, w + 1, 0.18, d + 1, cream);
      if (classic)
        for (let k = -w / 2 + 0.5; k < w / 2; k += 3)
          box(x + k, y + j - 1.6, z, 0.43, 3.35, d + 0.46, cream);
    }
  }
  function sign(txt, x, y, z, w) {
    const el = document.createElement("canvas");
    el.width = 1024;
    el.height = 128;
    const ctx = el.getContext("2d");
    ctx.fillStyle = "#153646";
    ctx.fillRect(0, 0, 1024, 128);
    ctx.font = "bold 78px Georgia";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffde94";
    ctx.fillText(txt, 512, 92, 970);
    const tex = new T.CanvasTexture(el);
    tex.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, w / 8),
      new T.MeshBasicMaterial({ map: tex }),
    );
    mesh.position.set(x, y, z);
    scene.add(mesh);
  }
  // Place du Casino, pavillons et lanternons
  const base = height(120, -110);
  casino(scene, gardenSet, 120, base, -108);
  block(120, -116, 52, 16);
  block(120, -106, 51, 4);
  house(80, -96, 22, 32, 22, "#ffdea8", true);
  sign("HÔTEL DE PARIS", 80, base + 6, -79.4, 17);
  for (const x of [72, 88]) add("orb", x, base + 22, -84, 7, 8, 7, "#495d70");
  for (let i = 0; i < 7; i++)
    box(71 + i * 3, base + 3.4, -79, 2.7, 0.55, 2, "#ac3939");
  for (const x of [100, 140, 155])
    for (const z of [-96, -81, -69]) {
      rect(x, z, 8, 9, "#73ab59");
      box(x, base + 0.26, z, 7, 0.6, 7, "#50854a");
      block(x, z, 7, 7, base + 0.6);
      if (x === 155) palm(x, z, 1.28);
      for (let a = 0; a < 15; a++)
        add(
          "leaf",
          x + rand() * 6 - 3,
          base + 0.63,
          z + rand() * 6 - 3,
          0.6,
          0.54,
          0.6,
          a % 2 ? red : "#ffc1cc",
        );
    }
  for (const [d, h, col] of [
    [10, 0.45, cream],
    [9.3, 0.52, "#47bfd6"],
    [2, 0.95, gold],
    [1, 2.25, cream],
    [3, 2.35, gold],
  ])
    add("round", 120, base + h / 2, -91, d, h, d, col);
  block(120, -91, 9, 9, base + 3);
  gardenSet.add(
    "ball",
    120,
    base + 2.67,
    -91,
    3.5,
    3.5,
    0.79,
    "#9db7cf",
    0,
    0,
    2,
  );
  // Palais et ruelles
  house(-175, 148, 38, 12, 10, "#f2c99e", true);
  sign("PALAIS PRINCIER", -175, 31, 154.6, 15);
  for (const x of [-192, -158]) {
    house(x, 151, 7, 9, 16, cream, true);
    for (let i = -3; i <= 3; i += 2) box(x + i, 41.8, 155, 0.9, 1.8, 1, cream);
  }
  box(-175, 38, 148, 0.15, 9, 0.15, cream);
  for (let i = 0; i < 2; i++)
    box(-172.5, 42 - i * 1.35, 148, 5, 1.35, 0.15, i ? cream : red);
  for (let x = -231; x <= -100; x += 16)
    for (let z = 153; z < 207; z += 17)
      if ((x < -202 || x > -146 || z > 183) && x !== -151)
        house(
          x,
          z,
          12,
          13,
          7 + rand() * 5,
          ["#f8ba87", "#ffdfbf", "#ec977b"][Math.floor(rand() * 3)],
        );
  // Murs des quais et falaises du Rocher
  for (let x = -419; x < 420; x += 2)
    for (let z = -203; z <= 211; z += 2) {
      if (!land(x, z)) continue;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (land(x + 2 * a, z + 2 * b)) continue;
        const h = height(x, z);
        box(
          x + a * 0.89,
          h / 2 - 0.16,
          z + b * 0.89,
          a ? 0.25 : 2.02,
          h + 0.27,
          b ? 0.25 : 2.02,
          h > 5 ? "#b68d72" : "#cebaa3",
        );
      }
    }
  const walls = [
    [-320, 104, 13, 1],
    [-182, 136, 19, 1],
    [110, -80, 9, 1],
    [310, -12, 18, 1],
  ];
  for (const [x, z, w, d] of walls) {
    const y = height(x, z);
    box(x, y + 0.8, z, w, 1.6, d, "#cc9876");
    box(x, y + 1.6, z, w + 0.06, 0.12, d + 0.06, cream);
    block(x, z, w, d, y + 1.66);
  }
  // Stade
  rect(-359, 47, 51, 70, "#ae6052");
  rect(-359, 47, 39, 59, "#589651");
  for (let x of [-386, -332]) {
    box(x, 6, 47, 8, 12, 70, "#edc68d");
    block(x, 47, 8, 70);
  }
  for (let i = 0; i < 9; i++) {
    let x = -383 + i * 6;
    box(x, 7, 12, 1.5, 13, 4, cream);
    box(x + 3, 13, 12, 6, 2, 4, cream);
  }
  sign("STADE LOUIS II", -359, 10, 82, 24);
  box(-359, 5, 81, 48, 10, 1, cream);
  block(-359, 81, 48, 1);
  // Galerie du littoral
  box(102, 9, 2, 124, 1, 18, "#d7c6ae");
  box(102, 5, -6, 124, 8, 1, cream);
  block(102, -6, 124, 1);
  for (let x = 42; x < 165; x += 8) {
    box(x, 5, 10, 1, 8, 1, cream);
    block(x, 10, 1, 1);
    box(x, 8.4, 2, 3, 0.15, 0.55, "white", 0, false, true);
  }
  for (let x = 250; x < 410; x += 12) {
    palm(x, -15);
    add("cone", x, 4, -3, 4, 1.2, 4, x % 24 < 12 ? red : cream);
    add("round", x, 2.5, -3, 0.12, 3, 0.12, cream);
    box(x + 1, 1.66, 1, 1.3, 0.3, 3, "#58aacf");
  }
  for (let z = 30; z <= 105; z += 13) palm(-106, z);
  for (let x = -327; x < -270; x += 12) palm(x, 120);
  function yacht(x, z, s) {
    gardenSet.yacht(x, z, s);
  }
  for (let x = -37; x < 26; x += 13)
    for (let z of [49, 81, 115]) yacht(x, z, 0.8 + rand() * 0.45);
  for (let x = -331; x < -268; x += 11) yacht(x, 149, 0.78);
  for (let z of [66, 98]) box(-9, 0.62, z, 76, 1, 2.5, "#c79768");
  for (let i = 0; i < 26; i++)
    yacht(rand() * 690 - 340, 245 + rand() * 220, 0.7 + rand() * 1.5);
  // Îlots bâtis hors de la chaussée
  const palette = [
    "#f5cbab",
    "#ffedae",
    "#f3e5d1",
    "#f5a888",
    "#e5c09f",
    "#f4e3c9",
  ];
  for (let x = -404; x < 414; x += 25)
    for (let z = -187; z < 118; z += 23) {
      if (
        !land(x + 11, z + 11) ||
        !land(x - 11, z + 11) ||
        nearRoad(x, z, 20) ||
        (x > 48 && x < 240 && z > -137) ||
        (x < -320 && z > 0) ||
        (z > 83 && x > -270) ||
        (x > -122 && z > -14) ||
        (x > 240 && z > -48)
      )
        continue;
      house(
        x,
        z,
        15 + rand() * 5,
        14 + rand() * 4,
        8 + rand() * (z < -100 ? 42 : 19),
        palette[Math.floor(rand() * 6)],
      );
    }
  for (const [x, z] of [
    [17, -103],
    [37, -120],
    [-45, -92],
    [202, -102],
    [225, -111],
    [255, -137],
    [302, -64],
    [-281, 42],
    [-220, 36],
    [-128, 50],
    [6, -17],
    [125, -34],
    [86, -32],
  ])
    house(x, z, 21, 17, 14 + rand() * 20, cream);
  for (let i = 0; i < 80; i++) {
    const x = -436 + i * 11,
      z = -212 - 18 * Math.cos(i);
    const h = 14 + Math.abs(Math.sin(i * 173)) * 38;
    urban.building(
      [
        [x, z],
        [x + 10, z],
        [x + 10, z + 10],
        [x, z + 10],
      ],
      29,
      h,
      palette[i % 6],
    );
  }
  for (let i = 0; i < 12; i++) {
    const x = -195 + i * 5.2;
    box(x, 30, 154.6, 3.8, 5.8, 0.4, glass);
    add("orb", x, 32.9, 154.6, 3.8, 3.8, 0.43, glass);
    box(x + 2.3, 30, 154.9, 0.45, 8, 0.5, cream);
  }
  for (let i = 0; i < 8; i++) {
    const x = -381 + i * 6;
    add("orb", x, 10, 14, 4.6, 5, 0.9, glass);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    add(
      "leaf",
      216 + Math.cos(a) * 7,
      height(216 + Math.cos(a) * 7, -48 + Math.sin(a) * 5) + 0.6,
      -48 + Math.sin(a) * 5,
      2,
      1.1,
      2,
      i % 3 ? "#d64c49" : "#3e8b52",
    );
  }
  for (let x = -390; x < 405; x += 19) {
    if (!nearRoad(x, -193, 10))
      add("cone", x, height(x, -193) + 4, -193, 5, 14, 5, green);
  }
  for (const path of roads)
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1],
        [u, v] = path[i],
        l = Math.hypot(u - a, v - b);
      for (let j = 10; j < l; j += 27) {
        const x = a + ((u - a) * j - (v - b) * 7.6) / l,
          z = b + ((v - b) * j + (u - a) * 7.6) / l,
          y = height(x, z);
        if (nearRoad(x, z, 6) || !land(x, z)) continue;
        lamps.push(new T.Vector3(x, y + 4.4, z));
        box(x, y + 2.25, z, 0.15, 4.5, 0.15, glass);
        add("orb", x, y + 4.6, z, 0.82, 0.95, 0.82, "white", 0, false, true);
      }
    }
  for (const { k, fine, lamp, items } of batches.values()) {
    const m = new T.InstancedMesh(
      shapes[k],
      lamp ? lightMat : solid,
      items.length,
    );
    items.forEach(([matrix, col], i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, col);
    });
    m.computeBoundingSphere();
    m.castShadow = !fine && !lamp;
    m.receiveShadow = !lamp;
    scene.add(m);
    if (fine) detail.push(m);
  }
  gardenSet.done();
  urban.done();
  coast(scene);
  const chart = document.createElement("canvas");
  chart.width = 1800;
  chart.height = 1000;
  const ctx = chart.getContext("2d");
  ctx.scale(2, 2);
  ctx.translate(450, 250);
  ctx.fillStyle = "#20617a";
  ctx.fillRect(-450, -250, 900, 500);
  for (let x = -420; x < 420; x += 2)
    for (let z = -204; z < 212; z += 2)
      if (land(x + 1, z + 1)) {
        ctx.fillStyle = height(x, z) > 15 ? "#b8bfaa" : "#dfd7c3";
        ctx.fillRect(x, z, 2, 2);
      }
  ctx.fillStyle = "#968e83";
  for (const b of blockers)
    ctx.fillRect(b.x - b.w, b.z - b.d, 2 * b.w, 2 * b.d);
  roads.forEach((p, i) => {
    ctx.beginPath();
    p.forEach(([x, z]) => ctx.lineTo(x, z));
    ctx.strokeStyle = i ? "#fff9e8" : "#f35742";
    ctx.lineWidth = i ? 7 : 9;
    ctx.stroke();
  });
  function clear(x, z, y, r = 0.39) {
    return (
      land(x - r, z - r) &&
      land(x + r, z + r) &&
      land(x + r, z - r) &&
      land(x - r, z + r) &&
      !blockers.some(
        (b) =>
          y < b.top &&
          Math.abs(x - b.x) < b.w + r &&
          Math.abs(z - b.z) < b.d + r,
      )
    );
  }
  return {
    ledge(x, z) {
      const wall = walls.find(
        ([a, b, w, d]) =>
          Math.abs(a - x) < w / 2 + 0.39 && Math.abs(b - z) < d / 2 + 0.39,
      );
      return wall ? height(wall[0], wall[1]) + 1.66 : 0;
    },
    lamps,
    chart,
    clear,
    update(camera, night) {
      for (const m of detail)
        m.visible =
          camera.position.distanceTo(m.boundingSphere.center) <
          105 + m.boundingSphere.radius;
      lightMat.color.setScalar(0.9 + night * 2);
    },
  };
}
