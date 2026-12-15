import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dark } from "./riviera.js";

// Un maillage indexé par modèle, une passe par véhicule, roues comprises.
const shells = new Map();
const paint = [0xffffff, 1], glass = [0x142338, 2], chrome = [0xbec9d3, 0.7],
  trim = [0x141920, 0.12], rubber = [0x121417, 0.02], alloy = [0x536273, 0.55],
  head = [0xe3f6ff, -1], tail = [0xff1510, -1];

export function shell(type) {
  if (!shells.has(type)) shells.set(type, build(type));
  return shells.get(type);
}
export function body(type, color) {
  const mat = new T.MeshPhongMaterial({
    vertexColors: true, shininess: 85, specular: 0x777777,
  });
  const motion = { value: new T.Vector2() };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.paint = { value: new T.Color(color) };
    shader.uniforms.motion = motion;
    shader.uniforms.night = dark;
    shader.vertexShader = `
      attribute float finish;
      attribute vec3 hub;
      uniform vec3 paint;
      uniform vec2 motion;
      varying float polish;
      mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    ` + shader.vertexShader
        .replace("#include <color_vertex>", `
        #include <color_vertex>
        polish = finish;
        if (finish == 1.0) vColor.rgb *= paint;
      `)
        .replace("#include <beginnormal_vertex>", `
        #include <beginnormal_vertex>
        vec3 localPos = position;
        if (hub.y > 0.) {
          mat2 roll = turn(motion.x);
          localPos -= hub;
          localPos.yz = roll * localPos.yz;
          objectNormal.yz = roll * objectNormal.yz;
          if (hub.z < 0.) {
            mat2 steer = turn(-motion.y);
            localPos.xz = steer * localPos.xz;
            objectNormal.xz = steer * objectNormal.xz;
          }
          localPos += hub;
        }
      `)
        .replace("#include <begin_vertex>", "vec3 transformed = localPos;");
    shader.fragmentShader = `varying float polish; uniform float night;\n` +
      shader.fragmentShader
        .replace("#include <specularmap_fragment>", "float specularStrength = clamp(polish,0.,1.);")
        .replace("#include <opaque_fragment>", `
          if (polish < 0.) outgoingLight += diffuseColor.rgb * (.62 + night);
          if (polish > .4) {
            vec3 eye = normalize(vViewPosition);
            float horizon = inverseTransformDirection(reflect(-eye,normal),viewMatrix).y;
            vec3 sky = mix(vec3(.13,.11,.09),vec3(.75,.86,.98),smoothstep(.01,.13,horizon));
            sky = mix(sky,vec3(.14,.43,.78),smoothstep(.13,.8,horizon));
            float edge = pow(1. - clamp(dot(eye,normal),0.,1.), 4.);
            outgoingLight += sky * (polish > 1.5 ? .34 : .09) * (.58+2.*edge) * (1.-.91*night);
          }
          #include <opaque_fragment>
        `);
  };
  const mesh = new T.Mesh(shell(type), mat);
  mesh.userData.motion = motion.value;
  mesh.addEventListener("removed", () => mat.dispose());
  return mesh;
}

function build(type) {
  const sport = type === 1, bike = type === 2, cop = type === 3;
  const parts = [];
  let hub = [0, 0, 0];
  function add(g, [color, finish]) {
    const n = g.attributes.position.count, c = new T.Color(color);
    const colors = new Float32Array(3 * n), hubs = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      c.toArray(colors, 3 * i);
      hubs.set(hub, 3 * i);
    }
    g.deleteAttribute("uv");
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    g.setAttribute("finish", new T.BufferAttribute(new Float32Array(n).fill(finish), 1));
    g.setAttribute("hub", new T.BufferAttribute(hubs, 3));
    parts.push(g);
  }
  function box(x, y, z, w, h, d, m, rx = 0, ry = 0) {
    add(new T.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z), m);
  }
  function bar(a, b, r, m) {
    const start = new T.Vector3(...a), dir = new T.Vector3(...b).sub(start);
    const g = new T.CylinderGeometry(r, r, dir.length(), 7);
    start.addScaledVector(dir, .5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()));
    add(g.translate(...start), m);
  }
  // Sections transversales en mètres, du nez (-Z) à la poupe (+Z).
  function loft(rows, m) {
    const points = [], indices = [], n = 12;
    for (const [z, w, b, t, k = .83] of rows) {
      const h = t - b;
      const side = [[w * .87, b], [w * .965, b + .14 * h], [w, b + .65 * h],
      [w * .975, b + .85 * h], [w * k, b + .966 * h], [w * .45, t]];
      for (const [x, y] of side) points.push(x, y, z);
      for (const [x, y] of side.reverse()) points.push(-x, y, z);
    }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + (i + 1) % n;
      indices.push(a, b, a + n, b, b + n, a + n);
    }
    for (const end of [0, rows.length - 1]) {
      const offset = points.length / 3, base = end * n * 3;
      points.push(...points.slice(base, base + n * 3));
      for (let i = 1; i < n - 1; i++)
        indices.push(offset, offset + i + (end ? 0 : 1), offset + i + (end ? 1 : 0));
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g, m);
  }
  function wheel(x, z, r, w) {
    hub = [x, r, z];
    const s = x < 0 ? -1 : 1;
    function disc(dx, radius, width, m) {
      add(new T.CylinderGeometry(radius, radius, width, 24)
        .rotateZ(Math.PI / 2).translate(x + s * dx, r, z), m);
    }
    disc(0, r, w * .91, rubber);
    disc(0, r * .94, w, rubber);
    for (const sign of bike ? [-1, 1] : [s]) {
      const face = x + sign * w * .5;
      disc(sign * s * w * .5, r * .73, .012, chrome);
      disc(sign * s * (w * .5 + .006), r * .665, .014, trim);
      disc(sign * s * (w * .5 + .013), r * .46, .01, alloy);
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7;
        box(face + sign * .024, r + Math.cos(a) * r * .39, z + Math.sin(a) * r * .39,
          .018, r * .61, .033, chrome, a + .18);
      }
      disc(sign * s * (w * .5 + .029), r * .18, .018, trim);
    }
    hub = [0, 0, 0];
  }
  if (bike) {
    for (const z of [-.78, .78]) wheel(0, z, .29, .145);
    box(0, .27, 0, .51, .11, 1.08, trim);
    loft([[-.17, .22, .31, .52], [.13, .31, .28, .84], [.58, .33, .32, .88], [.95, .22, .62, .8]], paint);
    loft([[-.065, .19, .68, .8], [.25, .25, .71, .86], [.6, .24, .77, .94], [.85, .19, .78, .92]], rubber);
    loft([[-.88, .16, .63, .88], [-.71, .31, .5, 1.08], [-.52, .26, .29, .97], [-.34, .2, .3, .44]], paint);
    box(0, 1.2, -.61, .46, .39, .035, glass, .35);
    box(0, .88, -.865, .29, .105, .07, head, .22);
    box(0, .74, .96, .29, .065, .037, tail);
    bar([0, .86, -.62], [0, 1.11, -.37], .054, alloy);
    box(0, 1.11, -.37, .85, .047, .06, trim);
    for (const s of [-1, 1]) {
      bar([s * .127, .29, -.78], [s * .14, .96, -.62], .029, chrome);
      bar([s * .28, 1.1, -.38], [s * .37, 1.29, -.45], .014, trim);
      box(s * .37, 1.29, -.45, .14, .08, .056, alloy);
      bar([s * .135, .29, .78], [s * .19, .39, .2], .049, alloy);
    }
    bar([.23, .29, .38], [.23, .4, .92], .07, chrome);
  } else {
    const l = sport ? 2.23 : 1.92, a = sport ? 1.37 : 1.2;
    const h = sport ? .82 : .97, roof = sport ? 1.18 : 1.47;
    // Le plancher étroit reste en retrait derrière les passages de roues.
    box(0, .46, 0, 1.28, .53, 2 * l - .23, trim);
    const sections = [[-l, .74, .21, h - .2], [-l + .13, .88, .17, h - .135]];
    for (const s of [-1, 1]) {
      sections.push([s * a - .432, .937, .165, h - .04]);
      for (let i = 0; i <= 12; i++) {
        const t = i * Math.PI / 12;
        sections.push([s * a - .397 * Math.cos(t), .951, .34 + .397 * Math.sin(t),
        h + .025 * Math.sin(t) + s * .021]);
      }
      sections.push([s * a + .432, .936, .165, h]);
      if (s === -1) sections.push([0, .916, .17, h + .018]);
    }
    sections.push([l - .12, .896, .19, h + .025], [l, .805, .245, h - .015]);
    loft(sections, paint);
    const front = sport ? -1.31 : -1.08, back = sport ? 1.53 : 1.745;
    const A = sport ? -.39 : -.48, C = sport ? .565 : 1.005;
    loft([[front, .728, h - .095, h + .043], [A, .779, h - .095, roof - .035],
    [.08, .798, h - .095, roof], [C, .783, h - .09, roof - .048],
    [back, .723, h - .064, h + .05]], glass);
    loft([[A - .052, .628, roof - .085, roof - .036], [A + .13, .665, roof - .054, roof + .013],
    [.14, .667, roof - .044, roof + .035], [C, .643, roof - .087, roof - .017],
    [C + .076, .582, roof - .111, roof - .056]], paint);
    for (const s of [-1, 1]) {
      for (const z of [-a, a]) wheel(s * .797, z, .34, .247);
      bar([s * .727, h, front], [s * .633, roof - .058, A], .045, paint);
      bar([s * .637, roof - .05, A], [s * .642, roof - .039, C], .039, paint);
      bar([s * .629, roof - .064, C], [s * .709, h + .016, back], sport ? .065 : .095, paint);
      bar([s * .798, h, .275], [s * .692, roof - .043, .257], .044, trim);
      bar([s * .765, h + .01, -.78], [s * .987, h + .133, -.639], .023, trim);
      box(s * 1.003, h + .144, -.613, .191, .099, .134, paint, 0, -s * .25);
      box(s * 1.003, h + .144, -.542, .154, .072, .012, alloy, 0, -s * .25);
      box(s * .904, .194, 0, .091, .079, 2 * a - .83, trim);
      box(s * .928, h - .154, .192, .03, .032, .18, chrome);
      box(s * .551, h - .293, -l, .355, .101, .048, trim);
      box(s * .551, h - .272, -l - .024, .319, .032, .022, head);
      box(s * .586, h - .126, l, .444, .087, .033, trim);
      box(s * .586, h - .113, l + .016, .415, .029, .015, tail);
      box(s * .608, h - .158, l + .016, .341, .015, .015, tail);
      for (const [r, d, m] of [[.078, .168, chrome], [.059, .175, trim]])
        add(new T.CylinderGeometry(r, r, d, 14).rotateX(Math.PI / 2)
          .translate(s * .604, .273, l - .048), m);
      if (sport) {
        box(s * .928, .508, .639, .044, .247, .322, trim, .44);
        box(s * .475, .848, 1.977, .043, .202, .094, trim, .24);
      }
      if (cop) box(s * .922, .668, 0, .049, .156, 1.53, [0x2559ad, .6]);
    }
    box(0, .343, -l, .87, .157, .052, trim);
    box(0, .199, -l + .034, 1.64, .049, .183, trim);
    box(0, .251, l - .022, 1.516, .127, .123, trim);
    box(0, h - .265, l + .009, .395, .116, .024, [0xe7eeed, .17]);
    box(0, h - .265, l + .024, .29, .037, .01, alloy);
    box(0, h - .11, l + .011, .113, .043, .025, chrome);
    if (sport) {
      for (let i = 0; i < 6; i++) box(0, .855, 1.559 + i * .064, 1.017, .024, .044, trim, .25);
      for (let i = -3; i <= 3; i++) box(i * .134, .207, l, .026, .153, .176, trim);
      box(0, .956, 2.01, 1.782, .046, .202, trim, .07);
    }
    if (cop) box(0, 1.576, 0, 1.288, .126, .285, [0x145aff, -1]);
  }
  return mergeGeometries(parts);
}
