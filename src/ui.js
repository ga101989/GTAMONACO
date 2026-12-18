import { real, spots } from "./monaco.js";
import { places as storyPlaces } from "./monde.js";
export const el = (id) => document.getElementById(id);
import { jobs } from "./missions.js";
import { engineProfile } from "./moteur.js";
import { dist, names } from "./vehicules.js";
export function ui(chart, game, travel) {
  const places = real ? spots : storyPlaces,
    sx = real ? 1800 / 4096 : 2,
    sz = real ? 1000 / 2048 : 2;
  const radar = el("radar").getContext("2d"),
    plan = el("plan").getContext("2d");
  for (const [name, x, z] of places) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => travel(x, z);
    el("atlas").querySelector("nav").append(b);
  }
  function dot(ctx, x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  function pins(ctx, large, yaw = 0) {
    const { h, heroes, mission, alarm } = game;
    const route = mission.route(h);
    if (route.length) {
      ctx.save();
      ctx.beginPath();
      for (const [x, z] of route)
        ctx.lineTo(
          large ? 900 + x * sx : 2 * (x - h.p.x),
          large ? 500 + z * sz : 2 * (z - h.p.z),
        );
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#112e49";
      ctx.lineWidth = large ? 9 : 6;
      ctx.stroke();
      ctx.setLineDash([6, 7]);
      ctx.lineWidth = large ? 5 : 3.5;
      ctx.strokeStyle = "#ffea6e";
      ctx.stroke();
      ctx.restore();
    }
    function pin(x, z, color, label, r = 12) {
      let a = large ? 900 + x * sx : 2 * (x - h.p.x),
        b = large ? 500 + z * sz : 2 * (z - h.p.z);
      if (!large) {
        const scale = Math.min(1, 151 / Math.max(1, Math.hypot(a, b)));
        a *= scale;
        b *= scale;
      }
      ctx.save();
      ctx.translate(a, b);
      ctx.rotate(-yaw);
      dot(ctx, 0, 0, r, color);
      ctx.fillStyle = "#082237";
      ctx.font = "bold " + Math.round(r * 1.22) + "px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }
    for (const v of alarm.units) pin(v.p.x, v.p.z, "#659fff", "!", 10);
    for (const v of game.cars)
      if (!v.ai && !v.driver && (large || dist(h.p, v.p) < 64))
        pin(v.p.x, v.p.z, "#cfe4ee", "", 5);
    if (!real)
      jobs.forEach((j, i) => {
        if (mission.active < 0)
          pin(j.x, j.z, j.color, String(i + 1), large ? 16 : 13);
      });
    for (const p of heroes)
      if (large || p !== h)
        pin(
          p.p.x + (large ? 18 : 0),
          p.p.z + (large ? 9 : 0),
          p.color,
          ["AX", "AL", "AK"][p.id],
          large ? 18 : 15,
        );
    const g = mission.goal(h);
    if (g) pin(g.x, g.z, "#ffdf69", "◆", large ? 19 : 15);
  }
  function atlas() {
    plan.fillStyle = "#266984";
    plan.fillRect(0, 0, 1800, 1000);
    plan.drawImage(chart, 0, 0, 1800, 1000);
    plan.font = "bold 24px Arial";
    plan.textAlign = "center";
    places.forEach(([name, x, z], i) => {
      const a = 900 + x * sx,
        b = 500 + z * sz;
      dot(plan, a, b, 8, "#103349");
      const w = plan.measureText(name).width + 18,
        tx = Math.min(1796 - w / 2, Math.max(w / 2 + 4, a)),
        ty = b + (i === 3 || i === 6 || i === 8 ? 33 : -29);
      plan.fillStyle = "#153647";
      plan.fillRect(tx - w / 2, ty - 18, w, 34);
      plan.fillStyle = "white";
      plan.fillText(name, tx, 7 + ty);
    });
    pins(plan, true);
    const disabled = Boolean(
      game.h.car || game.h.stars || game.mission.active >= 0,
    );
    document
      .querySelectorAll("nav button")
      .forEach((b) => (b.disabled = disabled));
    el("legend").textContent = real
      ? "Monaco · OpenStreetMap   /   AX Axel · AL Alexander · AK Akira   /   Voyage rapide à pied, sans recherche"
      : "AX Axel  /  AL Alexander  /  AK Akira　 •　 1 Livraison express　 2 Grand tour　 3 Les trois clés　 •　 " +
        (disabled
          ? "Voyage indisponible en véhicule, en mission ou en poursuite"
          : "Voyage rapide ↓");
  }
  function draw(yaw, hour) {
    const { h: player, mission, alarm } = game;
    const { x, z } = player.p;
    el("profile").style.setProperty("--tone", player.color);
    el("who").textContent = player.name.toUpperCase();
    el("money").textContent = player.money.toLocaleString("fr-FR") + " €";
    el("power").style.width =
      (player.power
        ? player.power / (player.id === 1 ? 7 : 12)
        : 1 - player.cd / player.duration) *
        100 +
      "%";
    el("skill").textContent =
      "R · " +
      player.skill +
      "  " +
      (player.power
        ? Math.ceil(player.power) + " s"
        : player.cd
          ? Math.ceil(player.cd) + " s"
          : "✓");
    el("stars").textContent = game.godMode ? "GOD MODE · POLICE OFF" : player.stars
      ? "★".repeat(player.stars) +
        "☆".repeat(5 - player.stars) +
        (alarm.held
          ? "  " + Math.ceil(4 - alarm.held) + " s"
          : player.lost
            ? "  " + Math.ceil(6 - player.lost) + " s"
            : "")
      : "";
    const car = player.car;
    el("speed").hidden = !car;
    if (car) {
      const profile = engineProfile(car), rpm = car.engine?.rpm ?? profile.idle;
      const gear = car.engine?.gear ?? 1;
      el("vehicleName").textContent = (car.spec?.name || names[car.type]) + (car.drift > .35 ? " · DRIFT" : "");
      el("speedNumber").textContent = Math.round(Math.abs(car.speed) * 3.6);
      el("gearNumber").textContent = gear < 0 ? "R" : car.type === 2 ? "D" : gear;
      el("rpmNumber").textContent = Math.round(rpm/100)*100 + " tr/min";
      el("rpmFill").style.width = Math.min(100,rpm/profile.limit*100) + "%";
      el("speed").classList.toggle("redline",rpm > profile.limit*.88);
      el("rpmMiddle").textContent = profile.limit/2000 + "k";
      el("rpmLimit").textContent = profile.limit/1000 + "k";
    }
    const g = mission.goal(player),
      n = mission.nearest(player),
      v = game.nearest(player);
    let desc = "";
    if (g)
      desc =
        jobs[mission.active].name +
        " · " +
        Math.ceil(mission.left) +
        " s\n" +
        g.text +
        " · " +
        Math.round(dist(player.p, g)) +
        " m";
    else if (n >= 0)
      desc =
        "F · " +
        jobs[n].name +
        "\n" +
        jobs[n].pay +
        " €" +
        (mission.won[n] ? "  ✓" : "") +
        (n === 2 ? " · Akira" : "");
    el("job").textContent = desc;
    el("tip").textContent =
      game.message ||
      (player.car
        ? "E · Descendre　 Espace + direction · Drift　 T · Replacer"
        : v
          ? "E · " +
            (v.owner === player.id ? "Conduire" : "Voler") +
            " · " +
            (v.spec?.name || names[v.type])
          : "");
    const area =
      x < -266
        ? "Fontvieille"
        : z > 116
          ? "Le Rocher"
          : x > 243
            ? "Larvotto"
            : x > 35 && z > -6
              ? "Tunnel du littoral"
              : x > 18
                ? "Monte-Carlo"
                : "La Condamine";
    el("place").textContent = real
      ? places.reduce((a, b) =>
          Math.hypot(a[1] - x, a[2] - z) < Math.hypot(b[1] - x, b[2] - z)
            ? a
            : b,
        )[0]
      : area;
    el("clock").textContent = [Math.floor(hour), Math.floor(hour * 60) % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(" : ");
    radar.save();
    radar.fillStyle = "#20617a";
    radar.fillRect(0, 0, 360, 360);
    radar.translate(180, 180);
    radar.rotate(yaw);
    if (real) radar.drawImage(chart, -4096 - x * 2, -2048 - z * 2, 8192, 4096);
    else radar.drawImage(chart, -900 - x * 2, -500 - z * 2);
    for (const [, a, b] of places)
      dot(radar, 2 * (a - x), 2 * (b - z), 7, "#102d40");
    pins(radar, false, yaw);
    radar.font = "bold 21px Arial";
    radar.textAlign = "center";
    radar.fillStyle = "#112939";
    radar.fillText("N", 0, -147);
    radar.restore();
    radar.beginPath();
    radar.moveTo(180, 157);
    radar.lineTo(195, 196);
    radar.lineTo(180, 189);
    radar.lineTo(165, 196);
    radar.closePath();
    radar.fillStyle = player.color;
    radar.fill();
    radar.lineWidth = 4;
    radar.strokeStyle = "white";
    radar.stroke();
  }
  return { draw, atlas };
}
