import { facadePhoto } from "./facades-photo.js";
import * as T from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
export const dark = { value: 0 },
  clock = { value: 0 };
export function coast(scene, scale = 1) {
  const ocean = new T.Mesh(
    new T.PlaneGeometry(11000, 11000),
    new T.ShaderMaterial({
      uniforms: { night: dark, seconds: clock },
      vertexShader: `varying vec3 wp;
 void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: `varying vec3 wp;uniform float seconds,night;
 float hash(vec2 p){return fract(sin(dot(mod(p,800.),vec2(23.41,72.31)))*1717.77);}
 float noise(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
 void main(){
 vec3 eye=normalize(cameraPosition-wp);float dist=distance(cameraPosition,wp);
 vec2 p=wp.xz*vec2(.55,2.1);float t=seconds;
 float a=noise(p+vec2(t*.3,t*.62)),b=noise(p*2.6-t*.55),c=noise(p*.07-t*.11);
 float f=pow(1.-eye.y,3.);
 vec3 normal=normalize(vec3((b-.5)*.24,1.,(a-.5)*.38));
 vec3 reflection=reflect(-eye,normal);
 float shine=pow(max(0.,dot(reflection,normalize(vec3(-.69,.34,.64)))),180.);
 vec3 col=mix(vec3(.009,.085,.17),vec3(.008,.31,.39),c*.72+0.12*a);
 col=mix(col,vec3(.4,.8,.93),f*.76);col*=.8+.26*a+.14*b;
 col=mix(col,vec3(.004,.025,.076)*(.7+a),night);
 col+=vec3(.95,.83,.62)*((1.-night)*2.8*shine+.5*smoothstep(.81,.98,.52*a+.48*b));
 col+=night*vec3(.75,.49,.21)*pow(noise(vec2(p.x*.9,p.y*.031)+a*.35),8.)*a;
 gl_FragColor=vec4(mix(col,mix(vec3(.73,.85,.96),vec3(.034,.052,.11),night),smoothstep(600.,2450.,dist*max(.04,1.-eye.y))),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  ocean.rotation.x = -Math.PI / 2;
  scene.add(ocean);
  // Ombres projetées des yachts et des quais sur la surface animée.
  const ombres = new T.Mesh(ocean.geometry, new T.ShadowMaterial({
    opacity: .43, depthWrite: false, color: 0x021427,
  }));
  ombres.rotation.copy(ocean.rotation);
  ombres.position.y = .015;
  ombres.receiveShadow = true;
  scene.add(ombres);
  const hills = new T.PlaneGeometry(2100 * scale, 700 * scale, 144, 36);
  hills.rotateX(-Math.PI / 2);
  const p = hills.attributes.position,
    cols = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / scale,
      z = p.getZ(i) / scale;
    const k = (350 - z) / 700,
      r = Math.sin(i * 37.31);
    const y =
      18 +
      Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.8) *
        (177 +
          44 * Math.sin(x * 0.018) +
          17 * Math.cos(x * 0.043 + k * 6) +
          14 * r +
          32 * Math.sin(x * 0.007));
    p.setY(i, y * scale);
    p.setZ(i, (z - 557) * scale);
    const c = new T.Color(
      y > 140 + 35 * r ? "#a2a292" : y > 95 + 30 * r ? "#6a836e" : "#467558",
    ).multiplyScalar(0.78 + r * 0.14);
    cols.push(c.r, c.g, c.b);
  }
  hills.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
  hills.computeVertexNormals();
  scene.add(
    new T.Mesh(
      hills,
      new T.MeshLambertMaterial({
        vertexColors: true,
        flatShading: true,
        side: T.DoubleSide,
      }),
    ),
  );
}
import { createFacades } from "./architecture.js";
export function facades(scene) {
  return createFacades(scene, dark);
}
export function garden(scene) {
  const frond = new T.PlaneGeometry(1, 1, 16, 2);
  const p = frond.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5,
      w = p.getY(i);
    p.setXYZ(
      i,
      t * 3.65,
      Math.sin(t * 2.97) * 1.14 - 0.68 * t - Math.abs(w) * 0.41,
      (1.27 + 0.21 * Math.sin(t * 70)) * w * Math.pow(Math.sin(t * 3.14), 0.74),
    );
  }
  frond.computeVertexNormals();
  const geo = {
    leaf: frond,
    box: new T.BoxGeometry(),
    ball: new T.SphereGeometry(0.5, 16, 10),
    tube: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    spire: new T.CylinderGeometry(0.02, 0.5, 1, 12),
    bush: new T.IcosahedronGeometry(0.5, 1),
  };
  const materials = [
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    new T.MeshBasicMaterial({ color: 0xffe6aa }),
    new T.MeshPhongMaterial({ shininess: 95, specular: 0xffffff }),
  ];
  const groups = new Map(),
    obj = new T.Object3D();
  // Isoler les instances d'un monument de celles des rues voisines tout
  // en conservant les mêmes primitives et les mêmes matériaux.
  let parent = scene;
  function group(target, build) {
    const previous = parent;
    parent = target;
    try { build(target); }
    finally { parent = previous; }
  }
  function add(k, x, y, z, w, h, d, col, a = 0, tilt = 0, m = 0) {
    const sector = parent === scene ? Math.floor(x / 340) + "/" + Math.floor(z / 340) : parent.id;
    const key = k + "/" + m + "/" + sector;
    if (!groups.has(key)) groups.set(key, { k, m, parent, items: [] });
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.set(0, a, tilt, "YXZ");
    obj.updateMatrix();
    groups.get(key).items.push([obj.matrix.clone(), new T.Color(col)]);
  }
  function palm(x, y, z, s = 1) {
    add("tube", x, y + 3.3 * s, z, 0.43 * s, 6.6 * s, 0.43 * s, "#926950");
    add("bush", x, y + 6.46 * s, z, 1.16 * s, 1.4 * s, 1.16 * s, "#705341");
    for (let i = 0; i < 17; i++)
      add(
        "leaf",
        x,
        y + 6.72 * s,
        z,
        s,
        s,
        s,
        ["#378553", "#689840", "#246a46", "#497c32"][i % 4],
        i * 2.4 + x,
        -0.48 + i * 0.069,
      );
  }
  // Coque de 23 m, poupe en -Z. Chaque variante partage une seule
  // géométrie colorée entre tous les exemplaires d'un secteur.
  function yachtGeometry(flybridge) {
    const positions = [], colors = [];
    const white = "#fffdf7", glass = "#213e55", teak = "#d7af80";
    function triangle(a, b, c, color) {
      positions.push(...a, ...b, ...c);
      for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
    }
    function loft(profile, sections) {
      const outline = profile.concat(profile.slice().reverse().map(([x, z]) => [-x, z]));
      let last;
      for (const [y, halfWidth, aft, bow, paint, top] of sections) {
        const ring = outline.map(([x, z]) => [x * halfWidth, y, aft + (bow - aft) * z]);
        const color = new T.Color(paint);
        const lid = top && new T.Color(top);
        ring.forEach((p, i) => {
          const j = (i + 1) % ring.length;
          if (last) {
            triangle(last[i], p, ring[j], color);
            triangle(last[i], ring[j], last[j], color);
          }
          if (lid) triangle([0, y, (aft + bow) / 2], ring[j], p, lid);
        });
        last = ring;
      }
    }
    const hull = [[.73,0],[.9,.025],[.98,.12],[1,.44],[.96,.61],[.82,.76],[.54,.89],[.24,.97],[.04,1]];
    const cabin = [[.8,0],[1,.06],[1,.71],[.86,.89],[.56,.98],[.25,1]];
    loft(hull, [
      [-.68, 2.45, -9.4, 8.6, glass],
      [.24, 2.95, -10.6, 9.9, glass],
      [1.32, 3.17, -10.6, 10.96, white],
      [1.71, 3.2, -10.6, 11.2, glass],
      [2.26, 3.27, -10.6, 11.5, white, white],
    ]);
    loft(hull, [
      [2.26, 2.94, -10.4, 10.6, white],
      [2.29, 2.94, -10.4, 10.6, teak, teak],
    ]);
    loft(cabin, [
      [2.27, 2.77, -7, 6.1, white],
      [2.92, 2.76, -6.86, 5.85, white],
      [4.06, 2.44, -6.48, 4.2, glass],
      [4.06, 2.84, -8.43, 4.58, "#a9b5b6"],
      [4.39, 2.63, -8.3, 4.33, white, white],
    ]);
    loft(cabin, flybridge ? [
      [4.38, 2.22, -5.9, 3, white],
      [5.47, 1.94, -5.7, 1.8, glass],
      [5.47, 2.18, -6.4, 2.14, "#afbbbf"],
      [5.74, 2.09, -6.17, 1.94, white, white],
    ] : [
      [4.38, 1.83, -5.9, 2.3, glass],
      [4.49, 1.72, -5.7, 2, glass, "#485665"],
    ]);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
  geo.cruiser = yachtGeometry(false);
  geo.flybridge = yachtGeometry(true);
  // Ces matériaux ne lisent aucune texture. Sans les coutures UV, les
  // instances partagent aussi les sommets de même normale et même couleur.
  for (const k of ["bush", "tube", "spire", "ball", "cruiser", "flybridge"]) {
    geo[k].deleteAttribute("uv");
    geo[k] = mergeVertices(geo[k], 1e-7);
  }
  materials.push(new T.MeshPhongMaterial({ vertexColors: true, shininess: 42 }));
  function yacht(x, z, s, a = 0) {
    const bridge = s > 1 || (s > 0.72 && Math.sin(x + z) > 0);
    const white = "#fffdf7";
    add(bridge ? "flybridge" : "cruiser", x, 0, z, s, s, s,
      Math.sin(x * 3) > .3 ? "#ebf5ff" : "#ffffff", a, 0, 3);
    function detail(dx, y, dz, w, h, d, col) {
      add("box", x + (dx * Math.cos(a) + dz * Math.sin(a)) * s,
        y * s, z + (dz * Math.cos(a) - dx * Math.sin(a)) * s,
        w * s, h * s, d * s, col, a);
    }
    detail(0, .63, -10.94, 4.6, .23, 1.08, "#c8a07b");
    detail(0, 2.45, 7.24, 2.64, .31, 1.9, "#f7eaca");
    if (bridge) {
      detail(0, 6.81, -2.72, .18, 2.24, .28, white);
      detail(0, 7.09, -2.72, 2.53, .16, .21, white);
      detail(.54, 7.69, -2.72, .99, .32, .055, "#e73537");
      detail(.54, 7.37, -2.72, .99, .32, .055, white);
    }
  }
  function done() {
    for (const { k, m, parent, items } of groups.values()) {
      const mesh = new T.InstancedMesh(geo[k], materials[m], items.length);
      items.forEach(([mx, c], i) => {
        mesh.setMatrixAt(i, mx);
        mesh.setColorAt(i, c);
      });
      mesh.castShadow = mesh.receiveShadow = m === 0 || m === 3;
      // Les transformations sont portées par les matrices d'instances.
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    groups.clear();
  }
  return { add, palm, yacht, group, done };
}
export function casino(scene, g, X, Y, Z, a = 0, s = 1, terrace = false, texture) {
  const photo=texture && facadePhoto(scene,texture,850*1800/1590,850*1470/1590,"Façade · Casino");
  const C = "#fff2d6",
    stone = "#edc89e",
    gold = "#c3904b",
    roof = "#43857b",
    ink = "#153648";
  const tx = (x, z) => X + s * (x * Math.cos(a) + z * Math.sin(a)),
    tz = (x, z) => Z + s * (z * Math.cos(a) - x * Math.sin(a));
  function part(k, x, y, z, w, h, d, col, m = 0) {
    g.add(k, tx(x, z), Y + y * s, tz(x, z), s * w, s * h, s * d, col, a, 0, m);
  }
  const b = (...v) => part("box", ...v),
    o = (...v) => part("ball", ...v);
  function pillar(x, z, h) {
    part("tube", x, h * 0.5, z, 0.55, h, 0.55, C);
    for (let y of [0.45, h - 0.55, h - 0.25]) b(x, y, z, 0.85, 0.23, 0.85, C);
  }
  function arch(x, y, z, w, h) {
    o(x, y + h - w / 2, z, w + 0.45, w + 0.45, 0.48, C);
    o(x, y + h - w / 2, z + 0.15, w, w, 0.44, ink);
    b(x, y + (h - w * 0.5) * 0.5, z + 0.19, w, h - w * 0.5, 0.34, ink);
    for (let dx of [-0.22, 0.22])
      b(x + dx * w, y + h * 0.45, z + 0.39, 0.063, h * 0.89, 0.08, gold);
    b(x, y + h - w * 0.5, z + 0.39, w, 0.09, 0.08, gold);
    for (let dx of [-1, 1])
      b(
        x + dx * (w * 0.5 + 0.1),
        y + (h - w * 0.5) * 0.5,
        z + 0.24,
        0.21,
        h - w * 0.5,
        0.38,
        C,
      );
    b(x, y, z + 0.23, w + 0.63, 0.21, 0.65, C);
  }
  function front(x,y,z,w,h,rect) {
    photo.pan(tx(x,z),Y+y*s,tz(x,z),a,w*s,h*s,rect);
  }
  b(0, 5, -8, 51, 18, 16, stone);
  for (let y of [0.5, 6.8, 12, 13, 13.8]) b(0, y, 0, 52, 0.35, 0.9, C);
  for (let i = -6; i <= 6; i++) {
    arch(i * 3.85, 0.45, 0.32, 2.4, 5.6);
    if(photo) front(i*3.85,6.9,.05,3.85,5,[226,309,365,550]);
    else arch(i * 3.85, 7.14, 0.29, 2.05, 4.2);
    pillar(i * 3.85 + 1.91, 0.54, 12);
    for (let j = 0; j < 6; j++)
      b(i * 3.85 + j * 0.61 - 1.6, 12.49, 0.38, 0.16, 0.95, 0.18, C);
  }
  for (let x of [-23, -8, 8, 23]) {
    const h = Math.abs(x) === 8 ? 18.7 : 14.6;
    b(x, h / 2, 1.3, 5.8, h, 4.7, stone);
    for (let y of [1, 6.7, 12, h - 1, h]) b(x, y, 1.32, 6.55, 0.37, 5.2, C);
    for (let dx of [-2.4, 2.4]) pillar(x + dx, 3.8, h);
    arch(x, 1, 3.72, 2.75, 5.15);
    if(photo) {
      front(x,6.8,3.69,5.78,5.16,x<0?[53,305,220,550]:[710,305,876,550]);
      front(x,12.05,3.69,5.78,h-12.05,[59,84,231,300]);
    } else {
      arch(x, 7.17, 3.7, 2.65, 4.33);
      if (h > 16) arch(x, 12.65, 3.72, 2.64, 4);
    }
    o(x, h + 0.5, 1.25, 6.53, 7.6, 5.54, roof);
    for (let j = 0; j < 12; j++) {
      const t = (j * Math.PI) / 6;
      part(
        "tube",
        x + 2.63 * Math.cos(t),
        h + 1.34,
        1.25 + 2.25 * Math.sin(t),
        0.13,
        2.33,
        0.13,
        gold,
      );
    }
    part("tube", x, h + 4.4, 1.25, 1.55, 1.6, 1.55, C);
    part("spire", x, h + 6.32, 1.25, 1.94, 2.74, 1.94, roof);
    o(x, h + 7.82, 1.25, 0.58, 0.58, 0.58, gold);
  }
  b(0, 6.9, 1, 12.8, 13.8, 3.9, stone);
  for (const x of [-3.88, 0, 3.88]) {
    arch(x, 0.24, 3.14, 3, 5.82);
    if(!photo) arch(x, 7, 3.14, 2.67, 4.6);
  }
  if(photo){
    front(0,6.1,3.01,11.65,5.94,[227,305,702,552]);
    front(0,12.34,3.66,10.36,1.28,[230,249,695,305]);
    photo.disc(tx(0,4.03),Y+14.4*s,tz(0,4.03),a,1.9*s,470,192,54);
    photo.finish();
  }
  for (const x of [-5.8, -1.92, 1.92, 5.8]) pillar(x, 3.7, 12.3);
  b(0, 12.1, 3, 12.5, 0.51, 2, C);
  o(0, 13.3, 2.45, 12, 7, 2.35, C);
  o(0, 14.4, 3.36, 3.98, 3.98, 0.83, gold);
  o(0, 14.4, 3.68, 3.43, 3.43, 0.44, C);
  if(!photo) for (let j = 0; j < 12; j++)
    o(
      1.47 * Math.sin((j * Math.PI) / 6),
      14.4 + 1.47 * Math.cos((j * Math.PI) / 6),
      3.91,
      0.16,
      0.16,
      0.06,
      ink,
    );
  if(!photo) b(0, 15, 3.94, 0.09, 1.2, 0.09, ink);
  if(!photo) b(0.48, 14.4, 3.94, 1, 0.1, 0.1, ink);
  o(0, 14, -4, 12, 9.5, 10, roof);
  b(0, 5.32, 5.2, 12.8, 0.34, 4.8, roof);
  b(0, 5.1, 7.61, 12.83, 0.21, 0.16, gold);
  for (let i = -12; i <= 12; i++)
    o(i * 0.51, 4.94, 7.64, 0.15, 0.15, 0.15, "#fff6b8", 1);
  for (const x of [-5.92, 5.92]) pillar(x, 7, 5.1);
  const el = document.createElement("canvas");
  el.width = 1024;
  el.height = 128;
  const ctx = el.getContext("2d");
  ctx.fillStyle = "#153e40";
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = "#ffe2a2";
  ctx.textAlign = "center";
  ctx.font = "bold 80px Georgia";
  ctx.fillText("C A S I N O", 512, 93);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(
    new T.PlaneGeometry(10 * s, 1.25 * s),
    new T.MeshBasicMaterial({ map: tex }),
  );
  sign.position.set(tx(0, 7.69), Y + 5.88 * s, tz(0, 7.69));
  sign.rotation.y = a;
  scene.add(sign);
  for (let dx of [-1, 1]) {
    for (let i of [12, 22, 32]) {
      // Côté est, le café occupe les deux premiers emplacements.
      if (terrace && dx < 0 && i < 32) continue;
      const x = dx * 16;
      g.palm(tx(x, i), Y, tz(x, i), s * 1.36);
      part("tube", x, 0.26, i, 6, 0.52, 6, C);
      part("tube", x, 0.54, i, 5.84, 0.22, 5.84, "#478139");
      for (let j = 0; j < 23; j++)
        part(
          "bush",
          x + 2.4 * Math.cos(j * 2.4),
          0.84,
          i + 2.4 * Math.sin(j * 2.4),
          1.05,
          0.68,
          1.05,
          ["#f6cdc8", "#ec4a55", "#dd2961"][j % 3],
        );
    }
  }
}
