import data from "../dist/monaco.json" with { type: "json" };
import { ports } from "./ports.js";
import { real } from "./monaco.js";
import { jobs } from "./missions.js";
// Projection oblique sur Canvas pour les navigateurs privés de WebGL 2.
export function atlas3d(canvas) {
  const c = canvas.getContext("2d");
  const buildings = data.buildings.map(([h, p], i) => ({
    h,
    p,
    x: p[0][0],
    z: p[0][1],
    i,
  }));
  const boats = [];
  if (real) ports({ add() {}, yacht: (...args) => boats.push(args) }, data.shore);
  function poly(p, col) {
    c.fillStyle = col;
    c.beginPath();
    for (const [x, y] of p) c.lineTo(x, y);
    c.closePath();
    c.fill();
  }
  function dot(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, 6.284);
    c.fill();
  }
  function draw(city, run, yaw, state, night, time) {
    const w = canvas.width,
      h = canvas.height,
      title = state === "title",
      player = run.h;
    const a = title ? -0.36 + 0.045 * Math.sin(time * 0.15) : yaw,
      s = Math.sin(a),
      k = Math.cos(a);
    const scale = title
      ? real
        ? Math.max(w / 1420, h / 860)
        : Math.max(w / 566, h / 321)
      : Math.min(w, h) / (player.car ? 170 : 128);
    const x = title ? (real ? -373 : 0) : player.p.x,
      z = title ? (real ? 51 : 0) : player.p.z;
    const heightRatio = title ? 0.67 : 0.85;
    const point = (u, v) => [
      w / 2 + ((u - x) * k - (v - z) * s) * scale,
      h * 0.57 + ((u - x) * s + (v - z) * k) * heightRatio * scale,
    ];
    const gradient = c.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, "#1b4964");
    gradient.addColorStop(0.6, "#1083a3");
    gradient.addColorStop(1, "#06466d");
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(w / 2, h * 0.57);
    c.scale(scale, scale * heightRatio);
    c.rotate(a);
    c.translate(-x, -z);
    if (real) c.drawImage(city.chart, -2048, -1024);
    else c.drawImage(city.chart, -450, -250, 900, 500);
    if (real) {
      c.save();
      c.translate(82, -92);
      c.rotate(2.54);
      c.fillStyle = "#fae1b4";
      c.fillRect(-35, -21, 70, 26);
      c.fillStyle = "#c08357";
      c.fillRect(-33, -19, 66, 21);
      for (const d of [-1, 1])
        for (const x of [11, 30]) {
          dot(d * x, 1, 5.6, "#ffe5b6");
          dot(d * x, 1, 4.6, "#42867b");
          dot(d * x, 1, 1.7, "#ffdea2");
        }
      dot(0, 22, 5.5, "#3f824d");
      dot(0, 22, 4, "#61aec5");
      dot(0, 22, 2, "#ede6d7");
      for (const x of [-21, 21])
        for (const z of [16, 30, 44]) {
          dot(x, z, 4, "#538a42");
          dot(x, z, 2.8, "#315938");
        }
      c.restore();
      for (const [u, v, size, angle] of boats) {
        c.save();
        c.translate(u, v);
        c.rotate(-angle);
        c.scale(.82*size, .82*size);
        poly(
          [
            [-4, -13],
            [4, -13],
            [4, 6],
            [0, 14],
            [-4, 6],
          ],
          "#f5eee2",
        );
        c.fillStyle = "#2e5261";
        c.fillRect(-3, -8, 6, 14);
        c.fillStyle = "white";
        c.fillRect(-2, -6, 4, 9);
        c.restore();
      }
      for (const [u, v] of data.trees) {
        if (Math.abs(u - x) * scale > w) continue;
        dot(u + 1, v + 2, 3.8, "#264e4270");
        dot(u, v, 3, "#377b54");
        dot(u - 1, v - 1, 2.1, "#81ad60");
      }
    }
    c.restore();
    if (real) {
      const visible = [];
      for (const b of buildings) {
        const [u, v] = point(b.x, b.z);
        if (
          u < -100 * scale ||
          u > w + 100 * scale ||
          v < -100 * scale ||
          v > h + 110 * scale
        )
          continue;
        visible.push([v, b]);
      }
      visible.sort((a, b) => a[0] - b[0]);
      for (const [, b] of visible) {
        const p = b.p.map((q) => point(...q)),
          rise = b.h * scale * (title ? 0.62 : 0.18);
        const roof = p.map(([u, v]) => [u, v - rise]);
        for (let i = 0; i < p.length; i++) {
          const j = (i + 1) % p.length;
          poly(
            [p[i], p[j], roof[j], roof[i]],
            p[i][1] > p[j][1] ? "#a49585" : "#e0c3a5",
          );
        }
        poly(
          roof,
          b.h < 19
            ? ["#cb8563", "#e8996e", "#bd7553"][b.i % 3]
            : ["#fff0cf", "#e9d8bd", "#efe7de"][b.i % 3],
        );
      }
    }
    if (night) {
      c.fillStyle = "rgba(4,17,56," + night * 0.53 + ")";
      c.fillRect(0, 0, w, h);
    }
    if (title) return;
    const g = run.mission.goal(player);
    for (const j of g ? [g] : real ? [] : jobs) {
      const [u, v] = point(j.x, j.z);
      c.strokeStyle = "#ffae3e";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(u, v, scale * 3, 0, 6.29);
      c.stroke();
    }
    for (const v of [...run.cars, ...run.alarm.units]) {
      if (v.off) continue;
      const [u, y] = point(v.p.x, v.p.z);
      c.save();
      c.translate(u, y);
      c.rotate(a - v.yaw);
      c.scale(
        scale * (v.type === 2 ? 0.5 : 1),
        scale * (v.type === 2 ? 0.48 : 1),
      );
      c.fillStyle = "#162433aa";
      c.fillRect(-0.9, -1.92, 2.08, 4.23);
      c.fillStyle = v.police ? "#4c8cff" : v.driver?.color || "#efebe3";
      c.fillRect(-0.97, -2.05, 1.94, 4.1);
      c.fillStyle = "#15354b";
      c.fillRect(-0.81, -1.16, 1.62, 2.3);
      c.fillStyle = v.police ? "#f34332" : v.driver?.color || "#ddd3b1";
      c.fillRect(-0.75, -0.53, 1.5, 1.1);
      c.restore();
    }
    for (const hero of run.heroes)
      if (!hero.car) {
        const [u, v] = point(hero.p.x, hero.p.z);
        dot(u, v, scale * 0.64, "#152c41");
        dot(u, v - 3, scale * 0.5, hero.color);
      }
  }
  return {
    draw,
    shadowMap: {},
    info: { render: { calls: 0 } },
    setPixelRatio() {},
    setSize(w, h) {
      canvas.width = w;
      canvas.height = h;
    },
  };
}
