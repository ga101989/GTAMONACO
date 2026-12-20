import { real, spots } from "./monaco.js";
import { places as storyPlaces } from "./monde.js";
export const el = (id) => document.getElementById(id);
import { jobs } from "./missions.js";
import { engineProfile } from "./moteur.js";
import { dist, names } from "./vehicules.js";
import { guide } from "./navigation.js";
import { network } from "./reseau.js";
import { exteriorTachometer } from "./compteur-exterieur.js";
export function ui(chart, game, travel, roads = []) {
  const drawTachometer=exteriorTachometer(el("exteriorTach"));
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
  // Destination posée sur la carte et itinéraire calculé sur le réseau routier.
  let net = null, destination = null, customRoute = null, lastRecalc = 0;
  const router = () => (net ||= network(roads));
  function setDestination(x, z) {
    destination = { x, z };
    const p = game.h.p;
    customRoute = router().route(p.x, p.z, x, z) || [[p.x, p.z], [x, z]];
    lastRecalc = performance.now();
    game.notify?.("Destination définie");
  }
  function clearDestination() {
    destination = customRoute = null;
  }
  // Vue du plan : zoom à la molette et déplacement au glissé pour viser
  // précisément un point. Un simple clic pose la destination sans quitter la carte.
  let scale = 1, panX = 0, panY = 0;
  const planEl = el("plan");
  function clampPan() {
    panX = Math.min(0, Math.max(1800 * (1 - scale), panX));
    panY = Math.min(0, Math.max(1000 * (1 - scale), panY));
  }
  function planToWorld(e) {
    const cx = e.offsetX * (1800 / planEl.clientWidth);
    const cy = e.offsetY * (1000 / planEl.clientHeight);
    return [((cx - panX) / scale - 900) / sx, ((cy - panY) / scale - 500) / sz];
  }
  let dragStart = null, moved = 0;
  planEl.addEventListener("pointerdown", (e) => {
    dragStart = { x: e.offsetX, y: e.offsetY, panX, panY };
    moved = 0;
    planEl.setPointerCapture?.(e.pointerId);
  });
  planEl.addEventListener("pointermove", (e) => {
    if (!dragStart) return;
    const dx = e.offsetX - dragStart.x, dy = e.offsetY - dragStart.y;
    moved = Math.max(moved, Math.hypot(dx, dy));
    if (scale > 1) {
      panX = dragStart.panX + dx * (1800 / planEl.clientWidth);
      panY = dragStart.panY + dy * (1000 / planEl.clientHeight);
      clampPan();
      renderPlan();
    }
  });
  planEl.addEventListener("pointerup", (e) => {
    const wasDrag = moved > 6;
    dragStart = null;
    if (!wasDrag) {
      const [wx, wz] = planToWorld(e);
      setDestination(wx, wz);
      renderPlan();
    }
  });
  planEl.addEventListener("wheel", (e) => {
    e.preventDefault();
    const cx = e.offsetX * (1800 / planEl.clientWidth);
    const cy = e.offsetY * (1000 / planEl.clientHeight);
    const bx = (cx - panX) / scale, by = (cy - panY) / scale;
    scale = Math.min(6, Math.max(1, scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
    panX = cx - bx * scale;
    panY = cy - by * scale;
    clampPan();
    renderPlan();
  }, { passive: false });
  // Itinéraire actif : la mission est prioritaire, sinon la destination posée.
  function activeRoute() {
    const r = game.mission.route(game.h);
    if (r && r.length) return { route: r, custom: false };
    if (destination && customRoute) return { route: customRoute, custom: true };
    return null;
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
  // Flèche de manœuvre dessinée : pointe vers le haut puis pivote de `angle`
  // (0 tout droit, positif à droite), comme sur un navigateur de bord.
  function navArrow(ctx, cx, cy, s, angle, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.strokeStyle = "rgba(0,0,0,.4)";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.62, -s * 0.05);
    ctx.lineTo(s * 0.24, -s * 0.05);
    ctx.lineTo(s * 0.24, s * 0.82);
    ctx.lineTo(-s * 0.24, s * 0.82);
    ctx.lineTo(-s * 0.24, -s * 0.05);
    ctx.lineTo(-s * 0.62, -s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  // Guidage dessiné dans un canevas dédié, au-dessus du radar rond, pour qu'il
  // ne soit jamais rogné par le cercle (problème de la vue extérieure).
  // Mémoire du recalcul avec hystérésis pour éviter le clignotement.
  let offRoute = false;
  const gpsEl = el("gps"), gps = gpsEl.getContext("2d");
  const round = (m) => (m >= 100 ? Math.round(m / 10) * 10 : Math.round(m / 5) * 5);
  function navBanner(player, yaw) {
    const active = activeRoute();
    const g = active && guide(active.route, player.p.x, player.p.z, yaw);
    if (!g) {
      gpsEl.hidden = true;
      offRoute = false;
      return;
    }
    // Destination posée atteinte : on efface le point.
    if (active.custom && g.goalDist < 7) {
      clearDestination();
      gpsEl.hidden = true;
      offRoute = false;
      game.notify?.("Destination atteinte");
      return;
    }
    const enter = real ? 26 : 20, exit = real ? 15 : 12;
    if (!offRoute && g.off > enter) offRoute = true;
    else if (offRoute && g.off < exit) offRoute = false;
    // Recalcul effectif de l'itinéraire posé quand on s'en écarte durablement.
    if (offRoute && active.custom && performance.now() - lastRecalc > 1500) {
      customRoute =
        router().route(player.p.x, player.p.z, destination.x, destination.z) || customRoute;
      lastRecalc = performance.now();
    }
    let angle, dist, turn, accent;
    if (offRoute) {
      angle = g.rejoin; dist = round(g.off) + " m"; turn = "Recalcul…"; accent = "#ff9f43";
    } else if (g.arrival) {
      angle = g.goal; dist = round(g.goalDist) + " m";
      turn = g.goalDist < 30 ? "Arrivée" : "Tout droit"; accent = "#7df0a8";
    } else {
      const a = g.turn; angle = a; dist = round(g.distance) + " m";
      turn = Math.abs(a) > 2.3 ? "Demi-tour"
        : a > 0 ? (a > 0.9 ? "Serrez à droite" : "À droite")
        : (a < -0.9 ? "Serrez à gauche" : "À gauche");
      accent = "#ffea6e";
    }
    gpsEl.hidden = false;
    gps.clearRect(0, 0, 300, 72);
    gps.beginPath();
    if (gps.roundRect) gps.roundRect(1, 1, 298, 70, 14);
    else gps.rect(1, 1, 298, 70);
    gps.fillStyle = "rgba(7,17,26,.86)";
    gps.fill();
    gps.lineWidth = 2;
    gps.strokeStyle = "rgba(255,255,255,.12)";
    gps.stroke();
    navArrow(gps, 40, 37, 21, angle, accent);
    gps.textAlign = "left";
    gps.textBaseline = "alphabetic";
    gps.fillStyle = "#eef6fc";
    gps.font = "bold 32px Arial";
    gps.fillText(dist, 78, 37);
    gps.fillStyle = accent;
    gps.font = "600 17px Arial";
    gps.fillText(turn, 78, 60);
  }
  function pins(ctx, large, yaw = 0) {
    const { h, heroes, mission, alarm } = game;
    const route = activeRoute()?.route || [];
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
    else if (destination)
      pin(destination.x, destination.z, "#8fd3ff", "◆", large ? 19 : 15);
  }
  // Dessine le plan selon le zoom/déplacement courant (appelé à chaque interaction).
  function renderPlan() {
    plan.setTransform(scale, 0, 0, scale, panX, panY);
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
    plan.setTransform(1, 0, 0, 1, 0, 0);
  }
  function atlas() {
    scale = 1;
    panX = panY = 0;
    renderPlan();
    const disabled = Boolean(
      game.h.car || game.h.stars || game.mission.active >= 0,
    );
    document
      .querySelectorAll("nav button")
      .forEach((b) => (b.disabled = disabled));
    el("legend").textContent = real
      ? "Monaco · OpenStreetMap　•　Molette : zoom · glisser : déplacer · clic : destination GPS"
      : "Molette : zoom · glisser · clic : destination GPS　•　1 Livraison express　2 Grand tour　3 Les trois clés　•　" +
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
      drawTachometer(rpm,profile.limit);
      el("speed").classList.toggle("redline",rpm > profile.limit*.88);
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
    navBanner(player, yaw);
  }
  return { draw, atlas, setDestination, clearDestination };
}
