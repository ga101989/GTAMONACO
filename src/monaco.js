import { hotelParis } from "./hotel-paris.js";
import { fairmont } from "./fairmont.js";
import buildings from "./emprises.js";
import { obstacles } from "./obstacles.js";
import { circuit } from "./circuit.js";
import { streets, mobilier } from "./rues.js";
import * as T from "three";
import data from "../dist/monaco.json" with { type: "json" };
import { coast, garden, facades, casino } from "./riviera.js";
import { niveaux, circuitPort } from "./quais.js";
import { ports } from "./ports.js";
import { chaussee } from "./chaussee.js";
import { coteaux } from "./littoral.js";
let relief = niveaux(data);
export function useTerrain(heights) {
  relief = niveaux({...data, heights});
}
export const real =
  typeof location !== "undefined" && !location.search.includes("missions");
const destinations = [
  ["Casino", 57, -127],
  ["Port Hercule", -710, 124],
  ["Fontvieille", -1242, 259],
  ["Palais", -920, 310],
  ["Larvotto", 864, -489],
  ["Fairmont", 250, -79],
  ["Tunnel", -25, 47],
  ["Stade Louis-II", -1320, 367],
  ["Albert-Ier", -619, -63],
  ["Tour Odéon", 763, -717],
];
export const spots = destinations.map(p=>p.slice());
export function altitude(x, z) {
  const u = T.MathUtils.clamp((x + 2048) / 8, 0, 511.99),
    v = T.MathUtils.clamp((z + 1024) / 8, 0, 255.99);
  const i = Math.floor(u),
    j = Math.floor(v),
    t = j * 513 + i,
    a = u - i,
    b = v - j,
    H = relief;
  return a + b <= 1
    ? H[t] * (1 - a - b) + H[t + 1] * a + H[t + 513] * b
    : H[t + 514] * (a + b - 1) + H[t + 1] * (1 - b) + H[t + 513] * (1 - a);
}
export function monaco(scene, finishes) {
  const g = garden(scene),
    f = facades(scene),
    lamps = [];
  let seed = 217;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const map = document.createElement("canvas");
  map.width = 4096;
  map.height = 2048;
  const c = map.getContext("2d", { willReadFrequently: true });
  c.translate(2048, 1024);
  c.lineJoin = "round";
  c.lineCap = "round";
  function path(p, color, w = 0) {
    c.beginPath();
    for (const [x, z] of p) c.lineTo(x, z);
    if (w) {
      c.lineWidth = w;
      c.strokeStyle = color;
      c.stroke();
    } else {
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
  }
  const land = [...data.shore, [1980, -1190], [-2020, -1190]];
  path(land, "#d7cabc");
  c.save();
  c.clip();
  coteaux(g, c, data, altitude);
  for (const [beach, p] of data.parks) path(p, beach ? "#ffe5ac" : "#73964d");
  for (const [w, p] of data.roads)
    path(p, w < 4 ? "#ede0c6" : "#b8b2a8", w + 3.4);
  for (const [w, p] of data.roads) if (w > 4) path(p, "#414551", w);
  c.setLineDash([4, 5]);
  for (const [w, p] of data.roads) if (w > 6) path(p, "#fff5dc", 0.48);
  c.setLineDash([]);
  c.restore();
  c.save();
  c.translate(82, -92);
  c.rotate(2.54);
  c.fillStyle = "#ebd9c4";
  c.fillRect(-18, 1, 36, 37);
  for (let i = 0; i < 34; i++) {
    c.strokeStyle = i % 2 ? "#cfa78a" : "#f5e8d2";
    c.lineWidth = 0.55;
    c.beginPath();
    c.arc(0, 22, i * 0.54, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
  const tex = new T.CanvasTexture(map);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  const grid = new T.PlaneGeometry(4096, 2048, 512, 256);
  grid.rotateX(-Math.PI / 2);
  const pos = grid.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, relief[i]);
  grid.computeVertexNormals();
  const ground = new T.Mesh(
    grid,
    new T.MeshLambertMaterial({ map: tex, alphaTest: 0.49 }),
  );
  // Grain fin à hauteur de rue, estompé avant de scintiller en vue aérienne.
  ground.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
      #include <map_fragment>
      vec2 m = vMapUv * vec2(4096.,2048.);
      float nearWeight = 1.-smoothstep(12.,100.,length(vViewPosition));
      vec3 cell = fract(vec3(floor(m*16.).xyx)*.1031);
      cell += dot(cell,cell.yzx+33.33);
      float noise = fract((cell.x+cell.y)*cell.z);
      diffuseColor.rgb *= 1.+(noise-.5)*nearWeight*.22;
    `);
  };
  const network = streets(data.roads);
  const updateRoad = chaussee(ground.material, data.roads, network.crossings, finishes);
  ground.receiveShadow = true;
  scene.add(ground);
  const chart = document.createElement("canvas");
  chart.width = 4096;
  chart.height = 2048;
  const ctx = chart.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(map, 0, 0);
  ctx.translate(2048, 1024);
  const blocks = obstacles(land);
  const {clear} = blocks;
  const free = (x,z) => clear(x,z,altitude(x,z),.03);
  function shape(ctx, p, col) {
    ctx.beginPath();
    for (const [x, z] of p) ctx.lineTo(x, z);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }

  const palette = [
    "#f7d8b8",
    "#f4e3d3",
    "#eab194",
    "#ffe6ba",
    "#f7ebd8",
    "#e5bda9",
    "#f6d7a2",
  ];
  for (const [h, p] of buildings) {
    if (p.length < 3) continue;
    let x = 0,
      z = 0;
    for (const [a, b] of p) {
      x += a / p.length;
      z += b / p.length;
    }
    const y = altitude(x, z),
      col = palette[Math.floor(random() * palette.length)];
    blocks.polygon(p);
    shape(ctx, p, "#aa9480");
    f.building(p, y, h, col, h < 19 ? "#bd7256" : "#d6cec3");
  }
  const hotelBlock = p => {
    blocks.polygon(p);
    shape(ctx,p,"#aa9480");
  };
  const landmarks = [];
  function landmark(kind,x,z,build) {
    const group = new T.Group();
    g.group(group,build);
    scene.add(group);
    landmarks.push({kind,x,z,group});
  }
  // Centroïdes des contours extérieurs des deux hôtels.
  landmark("fairmont",218.62,-11.46,group => fairmont(group,g,hotelBlock,finishes?.fairmont));
  landmark("hotel-paris",-10.17,-88.67,group => hotelParis(group,g,altitude,hotelBlock,finishes?.paris));
  circuitPort(g, data.roads, altitude, p => {
    blocks.polygon(p);
    shape(ctx, p, "#788faa");
  }, blocks);
  const hideFacades = f.done();
  // Le corps central et les quatre ailes du Casino suivent les volumes de riviera.js.
  const yaw = -2.54;
  function wing(u,v,w,d) {
    blocks.box(82+1.36*(u*Math.cos(yaw)+v*Math.sin(yaw)),
      -92+1.36*(v*Math.cos(yaw)-u*Math.sin(yaw)),w*1.36,d*1.36,yaw);
  }
  wing(0,-7.5,51,17);
  wing(0,2,12.8,4);
  for(const u of [-23,-8,8,23]) wing(u,1.6,6.2,5.3);
  blocks.circle(69.55,-110.1,5.5);
  for (let i = 1; i < data.shore.length; i++) {
    const [a, b] = data.shore[i - 1],
      [x, z] = data.shore[i],
      h = Math.max(altitude(x, z), altitude(a, b));
    g.add(
      "box",
      (a + x) / 2,
      h / 2 - 0.16,
      (b + z) / 2,
      Math.hypot(x - a, z - b) + 0.2,
      h + 0.2,
      0.44,
      "#aea393",
      -Math.atan2(z - b, x - a),
    );
  }
  for (const [x, z] of data.trees) {
    if (!free(x, z) || network.occupied(x,z,.43) || Math.hypot(x - 57, z + 127) < 50) continue;
    const y = altitude(x, z),
      s = 0.65 + random() * 0.72;
    blocks.circle(x,z,.2*s);
    if (random() < 0.1) g.palm(x, y, z, s);
    else {
      g.add("tube", x, y + 1.65 * s, z, 0.34, 3.3 * s, 0.34, "#805e47");
      g.add(
        "bush",
        x,
        y + 4.1 * s,
        z,
        5 * s,
        4.2 * s,
        5 * s,
        random() < 0.5 ? "#44784b" : "#699341",
      );
    }
  }
  for (const [w, p] of data.roads) {
    if (w < 7) continue;
    let len = 0;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = p[i - 1],
        [u, v] = p[i],
        d = Math.hypot(u - a, v - b);
      len += d;
      if (len < 29 || !d) continue;
      len = 0;
      const x = u - ((v - b) * (w / 2 + 1)) / d,
        z = v + ((u - a) * (w / 2 + 1)) / d,
        y = altitude(x, z);
      if (!free(x, z) || network.occupied(x,z,.3)) continue;
      if (random() < 0.34) {
        blocks.circle(x,z,.2);
        g.palm(x, y, z, 0.92);
        continue;
      }
      blocks.circle(x,z,.09);
      lamps.push(new T.Vector3(x, y + 5, z));
      g.add("tube", x, y + 2.5, z, 0.15, 5, 0.15, "#2c4153");
      g.add("ball", x, y + 5, z, 0.6, 0.77, 0.6, "#fff8df", 0, 0, 1);
    }
  }
  for (let i = 1; i < data.tunnel.length; i++) {
    const [a, b] = data.tunnel[i - 1],
      [u, v] = data.tunnel[i],
      d = Math.hypot(u - a, v - b),
      angle = -Math.atan2(v - b, u - a),
      x = (u + a) / 2,
      z = (v + b) / 2,
      y = altitude(x, z);
    blocks.box(u+7*Math.sin(angle),v+7*Math.cos(angle),1.2,1.2,angle);
    blocks.box(x,z,d+2,17,angle,y+6.1,y+7.8);
    g.add("box", x, y + 7, z, d + 2, 1.2, 17, "#eee0cc", angle);
    g.add("box", x, y + 6.32, z, d * 0.7, 0.12, 0.43, "#fff4bf", angle, 0, 1);
    g.add(
      "box",
      u + 7 * Math.sin(angle),
      y + 3,
      v + 7 * Math.cos(angle),
      1.2,
      7,
      1.2,
      "#eadac0",
      angle,
    );
  }
  ports(g, data.shore);
  const cy = altitude(82, -92);
  landmark("casino",82,-92,group => casino(group, g, 82, cy, -92, -2.54, 1.36, true, finishes?.casino));
  for (const [r, y, col] of [
    [11, 0.42, "#fff5d8"],
    [10.5, 0.51, "#337851"],
    [8.6, 0.59, "#efeee3"],
    [8.15, 0.62, "#439abc"],
  ])
    g.add("tube", 69.55, cy + y * 0.5, -110.1, r, y, r, col);
  g.add(
    "ball",
    69.55,
    cy + 2.35,
    -110.1,
    4.2,
    4.2,
    0.69,
    "#b3d5ec",
    -2.54,
    0.21,
    2,
  );
  for (let i = 0; i < 40; i++)
    g.add(
      "bush",
      69.55 + 4.9 * Math.cos(i * 0.157),
      cy + 0.77,
      -110.1 + 4.9 * Math.sin(i * 0.157),
      1,
      0.69,
      0.89,
      i % 3 ? "#fbf1de" : "#df2842",
    );
  for (let i = 0; i < 12; i++) {
    const x = 820 + 27 * i,
      z = -420 - 5 * i;
    if (free(x, z)) {
      g.add(
        "spire",
        x,
        altitude(x, z) + 2.5,
        z,
        4,
        1,
        4,
        i % 2 ? "#f05f47" : "#fff4d8",
      );
      g.add("tube", x, altitude(x, z) + 1.2, z, 0.1, 2.4, 0.1, "#eee4c9");
    }
  }
  mobilier(scene, g, network, altitude, free, lamps, blocks);
  circuit(scene, g, data, altitude, free, network, blocks);
  // Réserver la place du joueur et du véhicule après tout le mobilier.
  for (const [k,[name,a,b]] of destinations.entries()) {
    outer: for (let radius=0; radius<85; radius+=1)
      for (let i=0; i<24; i++) {
        const x=a+radius*Math.cos(i*Math.PI/12), z=b+radius*Math.sin(i*Math.PI/12);
        const u=x+(k?3:2.8), v=z-(k?0:1.8);
        if (clear(x,z,altitude(x,z),.75) && clear(u,v,altitude(u,v),3) &&
            clear((x+u)/2,(z+v)/2,altitude(x,z),1.45)) {
          spots[k]=[name,x,z];
          break outer;
        }
      }
  }
  g.done();
  coast(scene, 4.35);
  return {
    real: true,
    roads: data.roads,
    onRoad: network.occupied,
    chart,
    lamps,
    clear,
    // Changer le rendu uniquement. Les emprises de collision et le plan
    // restent actifs pendant le chargement et le retrait des tuiles.
    hideBuildings(covered) {
      let changed = hideFacades(covered);
      for (const {x,z,kind,group} of landmarks) {
        const visible = !covered?.(x,z,kind);
        if (group.visible !== visible) {
          group.visible = visible;
          changed = true;
        }
      }
      return changed;
    },
    ledge: () => 0,
    update: updateRoad,
  };
}
