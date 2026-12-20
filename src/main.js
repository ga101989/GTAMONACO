import paris from "../assets/facades/paris.jpg";
import fairmont from "../assets/facades/fairmont.jpg";
import casino from "../assets/facades/casino.jpg";
import { animateCrowd } from "./pnj.js";
import { loadAvatars } from "./avatars.js";
import stone from "../assets/rue/pavement_01_diff_1k.jpg";
import asphalt from "../assets/rue/asphalt_02_diff_1k.jpg";
import { mirrors } from "./retroviseurs.js";
import { instruments } from "./instruments.js";
import { repairVehicle, damagePercent } from "./degats.js";
import { garage } from "./garage.js";
import { cockpit, driverCamera, driverPitch } from "./camera-voiture.js";
import { equip } from "./parc.js";
import { survol } from "./survol.js";
import { effects } from "./effets.js";
import { atlas3d } from "./atlas3d.js";
import { buildingsIon } from "./batiments-ion.js";
import { monaco, real, altitude } from "./monaco.js";
import { dark, clock } from "./riviera.js";
import "./style.css";
import * as T from "three";
import { world, height, roads as compactRoads } from "./monde.js";
import { game } from "./jeu.js";
import { sounds } from "./sons.js";
import { delta } from "./vehicules.js";
import { ui, el } from "./ui.js";

import { prepareTerrain } from "./cesium.js";

const online = real && new URLSearchParams(location.search).has("cesium");
if (online) prepareTerrain(launch);
else launch(false);

function launch(ion) {
const canvas = el("view"),
  gl = canvas.getContext("webgl2", {
    antialias: true,
    powerPreference: "high-performance",
  }),
  renderer = gl
    ? new T.WebGLRenderer({
        context: gl,
        canvas,
        antialias: true,
        powerPreference: "high-performance",
      })
    : atlas3d(canvas);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(60, 1, 0.12, real ? 5300 : 2400);
let scale = 1;
function resize() {
  renderer.setPixelRatio(Math.min(1.35, devicePixelRatio) * scale);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
resize();
addEventListener("resize", resize);
const sky = new T.Mesh(
  new T.SphereGeometry(real ? 4800 : 1900, 36, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { night: { value: 0 } },
    vertexShader:
      "varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 v;uniform float night;
 void main(){vec3 d=normalize(v);float t=smoothstep(-.06,.56,d.y);
 vec3 col=mix(mix(vec3(.91,.91,.85),vec3(.046,.31,.73),sqrt(t)),mix(vec3(.13,.105,.22),vec3(.004,.008,.045),t),night);
 col+=vec3(1.,.75,.4)*pow(max(0.,dot(d,normalize(vec3(-.6,.45,.6)))),140.);
 float haze=sin(14.*d.x+8.*d.z)+.49*sin(41.*d.x-28.*d.z)+.22*cos(92.*d.z);
 col=mix(col,vec3(.98,.96,.93),.38*(1.-night)*smoothstep(.41,1.54,haze)*exp(-45.*pow(abs(d.y-.25),2.)));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
  }),
);
scene.add(sky);
const ambient = new T.HemisphereLight(0xfffaff, 0xffd5bd, 1.7);
const sun = new T.DirectionalLight(0xffecce, 2.1);
scene.add(ambient, sun, sun.target);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -76,
  right: 76,
  top: 76,
  bottom: -76,
  near: 1,
  far: 340,
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = 0.09;
sun.shadow.bias = -0.0002;
sun.shadow.autoUpdate = false;
scene.fog = new T.FogExp2(0xffedda, 0.00275);
const photos = real && gl ? new T.TextureLoader() : null;
const city = real ? monaco(scene, photos ? {
  asphalt, stone, paris:photos.load(paris), fairmont:photos.load(fairmont), casino:photos.load(casino)
} : null) : world(scene),
  run = game(scene, city),
  keys = run.keys,
  audio = sounds();
const buildings = ion && gl ? buildingsIon({...ion,scene,camera,city,altitude,
  status:text=>{el("tileStatus").textContent=text;}
}) : null;
if (gl) loadAvatars(run.heroes);
let player = run.h,
  p = player.p,
  flight = null,
  manual = 0,
  muted = false,
  inside = false,
  lookYaw = 0,
  lookPitch = driverPitch;
const lights = [];
for (let i = 0; i < 4; i++) {
  const light = new T.PointLight(0xffac55, 0, 31, 1.5);
  scene.add(light);
  lights.push(light);
}
const menu = el("menu"),
  play = el("play"),
  atlas = el("atlas"),
  stats = document.querySelector("output");
let state = "title",
  yaw = real ? 2.51 : 0,
  pitch = -0.045,
  hour = 15,
  time = 0,
  modeBeforeMap = "play",
  drag = false;
const roadLines = real ? city.roads.map((r) => r[1]) : compactRoads;
const hud = ui(city.chart, run, (x, z) => {
  if (!run.travel(x, z)) return;
  yaw = real
    ? x > 230 && x < 275 && z > -100 && z < -60 ? -2.80
    : x > 45 && x < 70
      ? -2.54
      : -Math.PI / 2
    : z === 2
      ? Math.PI / 2
      : 0;
  pitch = real && x>230 && x<275 ? -.10 : 0.15;
  atlas.close();
  start();
}, roadLines);
const panel = el("survol");
const orbit = real && gl ? survol(canvas, camera, panel) : null;
let beforeFlight, wideShadow = false;
if (orbit) {
  el("ion").hidden = !!ion;
  el("fly").hidden = false;
  el("help").textContent += "　 B · Survol";
}
function toggleFlight() {
  if (state === "fly") {
    panel.hidden = true;
    camera.near = .12;
    camera.fov = 60;
    camera.updateProjectionMatrix();
    if (beforeFlight === "play") start();
    else {
      state = beforeFlight;
      menu.hidden = false;
    }
  } else {
    beforeFlight = state;
    state = "fly";
    keys.clear();
    audio.stop();
    document.exitPointerLock();
    menu.hidden = el("hud").hidden = true;
    panel.hidden = false;
    camera.up.set(0,1,0);
    camera.near = 1;
    camera.fov = 50;
    camera.updateProjectionMatrix();
    orbit.focus(0);
  }
}
el("fly").onclick = el("land").onclick = toggleFlight;
const crowd = gl ? animateCrowd(scene) : null;
const fx = gl ? effects(scene) : null;
const showroom = gl ? garage(renderer,scene,run.cars) : null;
const updateMirrors = gl ? mirrors(renderer,scene,sky) : null;
const updateInstruments = gl ? instruments(el("radar")) : null;
const fallbackCockpit = gl ? cockpit() : null;
if(gl) el("help").textContent += "　 I · Caméra";
// La galerie locale ne reçoit ni les joueurs ni le renderer du jeu.
if (gl && document.body.hasAttribute("data-gallery")) {
  const button = el("portraitButton"), panel = el("portrait");
  let beforePortrait, frame;
  button.hidden = false;
  button.onclick = () => {
    if (!["title", "pause"].includes(state)) return;
    beforePortrait = state;
    state = "portrait";
    menu.hidden = true;
    panel.hidden = false;
    frame = document.createElement("iframe");
    frame.title = "Modèles 3D en aperçu";
    frame.src = "./axel.html" + location.search;
    panel.append(frame);
    el("backPortrait").focus({preventScroll:true});
  };
  el("backPortrait").onclick = () => {
    if (state !== "portrait") return;
    frame.remove();
    frame = null;
    panel.hidden = true;
    state = beforePortrait;
    menu.hidden = false;
    button.focus({preventScroll:true});
  };
  addEventListener("message", event => {
    if (frame && event.source === frame.contentWindow && event.data === "close-gallery")
      el("backPortrait").click();
  });
  const query = new URLSearchParams(location.search);
  if (["axel","alexander","akira"].some(name => query.has(name))) button.click();
}
let fromGarage, garageCar;
function openGarage(){
  if(!showroom || flight || !["play","title","pause"].includes(state)) return;
  const v=player.car || run.nearest(player);
  if(!v || v.owner!==player.id || Math.abs(v.speed)>.5 || run.mission.active>=0 || player.stars) {
    const message = player.stars || run.mission.active>=0
      ? "Garage indisponible en mission ou pendant une recherche"
      : "Approche-toi de ton véhicule à l’arrêt";
    if(state==="pause") start();
    run.notify(message);
    return;
  }
  garageCar=v;
  fromGarage=state;
  state="garage";
  keys.clear();
  audio.stop();
  document.exitPointerLock();
  menu.hidden=el("hud").hidden=true;
  showroom.open(v);
  updateRepairStatus();
}
function updateRepairStatus(){
  const percent=damagePercent(garageCar);
  el("damageStatus").textContent=percent ? "Votre véhicule · "+percent+" % de dégâts · Réparation gratuite" : "Votre véhicule · Carrosserie intacte";
  el("repairCar").disabled=percent===0;
}
function closeGarage(apply){
  if(apply && el("applyCar").disabled) return;
  if(apply && !equip(garageCar,showroom.index,city,run.cars)){
    el("carInfo").textContent="Espace insuffisant pour ce modèle";
    return;
  }
  el("garage").hidden=true;
  if(apply || fromGarage==="play"){
    if(apply){
      player.ride(false);
      if(!player.car) run.action("e");
      player.root.visible=false;
      yaw=garageCar.yaw;
      pitch=.24;
      manual=0;
    }
    start();
  } else {
    state=fromGarage;
    menu.hidden=false;
  }
}
if(showroom){
  el("garageButton").hidden=false;
  el("garageButton").onclick=openGarage;
  el("backGarage").onclick=()=>closeGarage(false);
  el("applyCar").onclick=()=>closeGarage(true);
  el("repairCar").onclick=()=>{
    repairVehicle(garageCar);
    showroom.refresh();
    updateRepairStatus();
    run.notify("Véhicule réparé");
  };
  el("help").textContent+="　 G · Garage";
}
let ignoreUntil = 0;
function start() {
  audio.start();
  ignoreUntil = performance.now() + 240;
  frames = 0;
  stamp = performance.now();
  state = "play";
  menu.hidden = true;
  el("hud").hidden = false;
  try {
    canvas.requestPointerLock()?.catch(() => {});
  } catch {}
}
function pause() {
  keys.clear();
  state = "pause";
  audio.stop();
  document.exitPointerLock();
  menu.hidden = false;
  menu.className = "pause";
  el("ion").hidden = true;
  el("controls").hidden = false;
  menu.querySelector("h1").textContent = "Pause";
  play.textContent = "Reprendre";
  el("hud").hidden = true;
}
function toggleMap() {
  if (state === "map") {
    atlas.close();
    if (modeBeforeMap === "pause") pause();
    else start();
    return;
  }
  modeBeforeMap = state;
  state = "map";
  audio.stop();
  keys.clear();
  document.exitPointerLock();
  hud.atlas();
  atlas.showModal();
}
el("close").onclick = toggleMap;
atlas.oncancel = (e) => {
  e.preventDefault();
  toggleMap();
};
play.disabled = false;
play.textContent = real ? "Jouer à Monaco" : "Jouer les missions";
el("mode").textContent = real ? "Mode missions" : "Carte OpenStreetMap";
el("mode").href = real ? "?missions" : "?";
el("sub").textContent = real
  ? ion ? "MONACO   /   BÂTIMENTS CESIUM 3D" : "MONACO   /   CARTE OPENSTREETMAP"
  : "TROIS DESTINS   /   CIRCUIT ET MISSIONS";

if (!gl) el("sub").textContent += " · VUE AÉRIENNE (WEBGL 2 INDISPONIBLE)";
play.onclick = start;
function toggleGodMode() {
  run.action("k");
  const button = el("godMode");
  button.textContent = run.godMode ? "God Mode activé · K" : "Police activée · K";
  button.setAttribute("aria-pressed", String(run.godMode));
}
el("godMode").onclick = toggleGodMode;
canvas.onmousedown = () => {
  drag = true;
  if (state === "play" && !document.pointerLockElement) start();
};
addEventListener("mouseup", () => (drag = false));
addEventListener("mousemove", (e) => {
  if (
    performance.now() < ignoreUntil ||
    Math.abs(e.movementX) + Math.abs(e.movementY) > 165 ||
    state !== "play" ||
    (!drag && !document.pointerLockElement)
  )
    return;
  manual = 1.5;
  if(inside) {
    lookYaw = T.MathUtils.clamp(lookYaw-e.movementX*.003,-1.25,1.25);
    lookPitch = T.MathUtils.clamp(lookPitch+e.movementY*.003,-.40,.48);
  } else {
    yaw -= e.movementX * 0.003;
    pitch = T.MathUtils.clamp(pitch + e.movementY * 0.003, -0.12, 1.19);
  }
});
addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "tab" && state==="play") e.preventDefault();
  if (e.repeat || e.ctrlKey || e.metaKey) return;
  if (state === "portrait") {
    if (k === "escape") el("backPortrait").click();
    if (k === "arrowleft" || k === "arrowright") el("portrait").querySelector("iframe").contentWindow.postMessage(k, location.origin);
    return;
  }
  if (k === "enter" && e.target.closest("button,a")) return;
  if(state==="garage"){
    if(k==="escape" || k==="g") closeGarage(false);
    if(k==="arrowleft" || k==="arrowright") showroom.next(k==="arrowleft"?-1:1);
    if(k==="enter" && !e.target.closest("button,a")) closeGarage(true);
    return;
  }
  if(k==="g" && showroom) { openGarage(); return; }
  if (k === "c" && buildings) { buildings.toggle(); return; }
  if (k === "f3") {
    e.preventDefault();
    stats.hidden = !stats.hidden;
    return;
  }
  if (orbit && state !== "map" && (k === "b" || (state === "fly" && k === "escape"))) {
    toggleFlight();
    return;
  }
  if (state === "fly") {
    if (k === "n") hour = hour >= 6 && hour < 19 ? 22 : 14;
    return;
  }
  if (k === "k" && ["title", "play", "pause"].includes(state)) {
    toggleGodMode();
    return;
  }
  if (state === "title") {
    if (k === "enter") start();
    return;
  }
  if (k === "m") {
    toggleMap();
    return;
  }
  if (state === "map") return;
  if (k === "escape" || k === "p") {
    state === "play" ? pause() : start();
    return;
  }
  if (state !== "play") return;
  if (k === "i") {
    if (!gl || !player.car || flight) return;
    inside = !inside;
    if (inside) camera.fov = 72;
    lookYaw = 0;
    lookPitch = driverPitch;
    yaw = player.car.yaw;
    pitch = .25;
    manual = 0;
    run.notify(inside ? "Vue conducteur" : "Vue extérieure");
    return;
  }
  if (k === "tab") {
    inside = false;
    flight = { from: p.clone(), start: camera.position.clone(), t: 0 };
    player = run.change(yaw);
    p = player.p;
    yaw = player.yaw;
    pitch = player.car ? 0.24 : 0.12;
    manual = 0;
    el("switch").textContent = player.name;
    return;
  }
  if (k === "v") {
    muted = !muted;
    run.notify(muted ? "Son coupé" : "Son activé");
  }
  if (k === "e" || k === "f" || k === "r" || k === "x" || k === "t") {
    run.action(k);
    if (!player.car) inside = false;
    if ((k === "e" || k === "t") && player.car) {
      yaw = player.car.yaw;
      pitch = 0.25;
      manual = 0;
    }
    return;
  }
  if (k === "n") hour = hour >= 6 && hour < 19 ? 22 : 14;
  keys.add(k);
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => {
  if (state === "play") pause();
});
document.addEventListener("pointerlockchange", () => {
  if (!document.pointerLockElement && state === "play") pause();
});
const target = new T.Vector3(),
  offset = new T.Vector3(),
  q = new T.Vector3();
function follow(dt) {
  const v = player.car;
  if (!v) inside = false;
  const cameraTurn = (Number(keys.has("arrowleft")) - Number(keys.has("arrowright"))) * dt * 2;
  const cameraTilt = (Number(keys.has("arrowdown")) - Number(keys.has("arrowup"))) * dt;
  if (inside) {
    lookYaw = T.MathUtils.clamp(lookYaw+cameraTurn,-1.25,1.25);
    lookPitch = T.MathUtils.clamp(lookPitch+cameraTilt,-.40,.48);
  } else {
    yaw += cameraTurn;
    pitch = T.MathUtils.clamp(pitch+cameraTilt,-.12,1.19);
  }
  if (keys.has("arrowleft") || keys.has("arrowright")) manual = 1.3;
  manual -= dt;
  if (inside && manual <= 0) {
    lookYaw *= Math.exp(-5*dt);
    lookPitch += (driverPitch-lookPitch)*(1-Math.exp(-4*dt));
  }
  if (v && !inside && manual <= 0) {
    yaw += delta(v.yaw - yaw) * (1 - Math.exp(-7 * dt));
    pitch += (0.26 - pitch) * (1 - Math.exp(-4 * dt));
  }
  camera.near = inside ? .035 : .12;
  const fov = (inside ? 72 : 60) + Math.min(inside ? 5 : 11, Math.abs(v?.speed || 0) * 0.32);
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  if (flight) {
    flight.t += dt / 1.45;
    if (flight.t >= 1) {
      flight = null;
      el("switch").textContent = "";
    }
  }
  if (!flight) {
    const steps = Math.max(1, Math.ceil(dt * 90));
    for (let i = 0; i < steps; i++) run.step(dt / steps, yaw);
  }
  audio.update(
    muted ? null : v,
    keys.has("h"),
    !muted && run.alarm.units.length > 0,
  );

  if (inside && v) {
    driverCamera(camera,v,lookYaw,lookPitch,target);
    yaw = v.yaw + lookYaw;
    player.root.visible = false;
    return;
  }
  camera.up.set(0,1,0);
  target.copy(p);
  target.y += v ? 1.52 : 1.36;
  offset.set(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  );
  let dist = 0.2;
  for (let d = 0.35; d <= (v ? 8.2 : 5.4); d += 0.15) {
    q.copy(target).addScaledVector(offset, d);
    if (
      q.y < height(q.x, q.z) + 0.24 ||
      !city.clear(q.x, q.z, q.y, 0.22) ||
      (!real && q.x > 39 && q.x < 165 && Math.abs(q.z - 2) < 9.3 && q.y > 8.22)
    )
      break;
    dist = d;
  }
  camera.position.copy(target).addScaledVector(offset, dist);
  camera.lookAt(target);
  player.root.visible = (!v || v.type === 2) && dist > 0.85;
  if (flight) {
    const t = flight.t,
      m = T.MathUtils.smoothstep(t, 0.17, 0.83);
    const end = camera.position.clone();
    camera.position.lerpVectors(flight.start, end, m);
    camera.position.y += Math.sin(t * Math.PI) * 175;
    target.lerpVectors(flight.from, p, m);
    target.y += 1.36;
    camera.lookAt(target);
  }
}
let last = performance.now(),
  frames = 0,
  stamp = last,
  previousNight = -1;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.06, (now - last) / 1000);
  last = now;
  if (state === "portrait") return;
  if (state === "garage") return showroom.render(dt);
  if (state === "pause" || state === "map") return;
  const redraw = frames % 2 === 0 || dt > 0.035;
  let distance = 0;
  if (state === "fly") distance = orbit.update();
  else if (state === "title") {
    time += dt;
    if (real) {
      camera.position.set(-235 + Math.sin(time * 0.06) * 60, 177, 298);
      camera.lookAt(-536, 22, 38);
    } else {
      camera.position.set(75 + Math.sin(time * 0.075) * 36, 49, 164);
      camera.lookAt(-26, 12, 10);
    }
  } else {
    hour = (hour + dt / 36) % 24;
    follow(dt);
    if (redraw) hud.draw(yaw, hour);
  }
  const night = T.MathUtils.smoothstep(Math.abs(hour - 12), 5, 7.7);
  dark.value = night;
  clock.value += dt;
  const wide = real && (state === "fly" || state === "title");
  scene.fog.density = wide ? .00048 / Math.max(1, distance / 510) : real ? .00099 : .00205;
  sky.position.copy(camera.position);
  sky.material.uniforms.night.value = night;
  scene.fog.color.set(0xd3e2ed).lerp(new T.Color(0x1e2b4a), night);
  ambient.intensity = 1.45 - night * 0.69;
  ambient.color.set(0xfffaff).lerp(new T.Color(0x879dff), night);
  sun.intensity = 2.32 - night * 2.18;
  const shadowFocus = wide ? camera.getWorldDirection(q)
    .multiplyScalar(distance || 425).add(camera.position) : p;
  const span = wide ? Math.min(750, Math.max(120, (distance || 440)*.75)) : 76;
  if (wide !== wideShadow || sun.target.position.distanceTo(shadowFocus) > span*.23 ||
      Math.abs(sun.shadow.camera.right-span) > span*.18 || previousNight < 0) {
    wideShadow = wide;
    Object.assign(sun.shadow.camera, {left:-span, right:span, top:span, bottom:-span, far:span*5});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = span*.0012;
    sun.target.position.copy(shadowFocus);
    sun.position.set(-.86, 1.22, .76).multiplyScalar(span*1.35).add(shadowFocus);
    sun.shadow.needsUpdate = true;
  }
  previousNight = night;
  if (night > 0)
    city.lamps.sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p));
  lights.forEach((l, i) => {
    if (real && i < 2) l.position.set(64 + 18 * i, 47, -104);
    else if (i < 2) l.position.set(110 + i * 20, 24, -101);
    else l.position.copy(city.lamps[i - 2]);
    l.intensity = night * (i < 2 ? 95 : 38);
  });
  city.update(camera, night);
  const viewedCar = state === "play" && inside ? player.car : null;
  showroom?.update(camera,night,viewedCar);
  fallbackCockpit?.update(viewedCar);
  updateInstruments?.(viewedCar,night,camera.aspect,redraw,hour);
  el("hud").classList.toggle("cockpit",Boolean(viewedCar && viewedCar.type!==2));
  crowd?.(camera,dt);
  fx?.update(dt, run.cars);
  if (buildings?.update(canvas.width,canvas.height)) sun.shadow.needsUpdate=true;
  updateMirrors?.(viewedCar,now/1000,camera);
  if (gl) renderer.render(scene, camera);
  else renderer.draw(city, run, yaw, state, night, time);
  frames++;
  if (now - stamp > 1000) {
    const fps = (1000 * frames) / (now - stamp);
    const next =
      fps < 48
        ? Math.max(0.7, scale - 0.1)
        : fps > 58
          ? Math.min(1, scale + 0.05)
          : scale;
    if (gl && Math.abs(next - scale) > 0.01) {
      scale = next;
      resize();
    }
    stats.textContent =
      Math.round((1000 * frames) / (now - stamp)) +
      " FPS · " +
      renderer.info.render.calls +
      " appels · " +
      Math.round(p.x) +
      " / " +
      Math.round(p.z);
    stamp = now;
    frames = 0;
  }
}
requestAnimationFrame(frame);
if (orbit && new URLSearchParams(location.search).has("survol")) toggleFlight();
if (ion) {
  run.action("e");
  if (player.car) { yaw=player.car.yaw; pitch=.25; }
  start();
}
}
