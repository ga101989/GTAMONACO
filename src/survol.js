import { MathUtils } from "three";
import { altitude } from "./monaco.js";

// Centre (x, z), distance en mètres, azimut et élévation en radians.
const views = [
  ["Port Hercule", -517, 70, 505, .64, .54],
  ["Grille de départ", -698, 92, 63, -.36, .34],
  ["Tribunes et piscine", -629, 23, 205, 1.09, .64],
  ["Casino", 77, -104, 120, -2.44, .54],
  ["Épingle du Fairmont", 252, -128, 169, -.14, .94],
  ["Hôtel de Paris", 12, -89, 107, 1.86, .37],
  ["Fairmont Monte Carlo", 242, -43, 149, -2.91, .48],
  ["Fontvieille", -1129, 337, 395, .1, .77],
  ["Le Rocher", -847, 344, 440, -.42, .65],
  ["Larvotto", 897, -434, 481, -.41, .58],
  ["Toute la ville", 0, -49, 1950, 0, 1.55],
];

// Inverse du repère tourné décrit dans docs/DONNEES.md.
export function panoramaURL(x,z) {
  const east=.8*(x+400)+.6*(z-150);
  const north=.6*(x+400)-.8*(z-150);
  const lat=43.735+north/111100, lon=7.425+east/80500;
  return "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint="+
    lat.toFixed(6)+"%2C"+lon.toFixed(6);
}

export function survol(canvas, camera, panel) {
  const street = panel.querySelector("#street");
  const ruler = panel.querySelector("span");
  const select = panel.querySelector("select");
  let x, z, distance, angle, elevation, drag;
  for (const [i, [name]] of views.entries())
    select.add(new Option(name, i));
  function focus(index) {
    [,x,z,distance,angle,elevation] = views[index];
    if (index === views.length-1) {
      // En portrait, aligner la côte sur le grand côté de l'écran.
      if (camera.aspect<.94) {
        angle = -1.26;
        distance = 4650;
      } else distance = Math.min(4650, Math.max(2230, 4250/camera.aspect));
    }
    select.value = String(index);
    street.href = panoramaURL(x,z);
  }
  select.onchange = () => focus(+select.value);
  const clamp = MathUtils.clamp;
  function zoom(delta) {
    distance = clamp(distance*Math.exp(delta), 40, 4650);
  }
  panel.querySelector("#closer").onclick = () => zoom(-.28);
  panel.querySelector("#farther").onclick = () => zoom(.28);
  panel.querySelector("#vertical").onclick = () => { elevation = 1.569; angle = 0; };
  canvas.addEventListener("wheel", e => {
    if (panel.hidden) return;
    e.preventDefault();
    zoom(clamp(e.deltaY * (e.deltaMode ? .035 : .0016), -.28,.28));
  }, {passive:false});
  canvas.oncontextmenu = e => { if (!panel.hidden) e.preventDefault(); };
  canvas.onpointerdown = e => {
    if (panel.hidden) return;
    drag = {x:e.clientX, y:e.clientY, pan:e.button !== 0 || e.shiftKey};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onpointermove = e => {
    if (!drag || panel.hidden) return;
    const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    drag.x=e.clientX;
    drag.y=e.clientY;
    if (drag.pan) {
      const m = distance*.96/innerHeight, c = Math.cos(angle), s = Math.sin(angle);
      x = clamp(x-m*(dx*c+dy*s), -1810, 1810);
      z = clamp(z-m*(dy*c-dx*s), -924, 883);
      street.href = panoramaURL(x,z);
    } else {
      angle -= dx*.005;
      elevation = clamp(elevation+dy*.005, .25, 1.569);
    }
  };
  function update() {
    const radius = distance*Math.cos(elevation);
    const y = altitude(x,z), u = x+radius*Math.sin(angle), v = z+radius*Math.cos(angle);
    camera.position.set(u, Math.max(altitude(u,v)+15, y+distance*Math.sin(elevation)), v);
    camera.lookAt(x,y,z);
    // Largeur en mètres au centre de la perspective, hors variation du relief.
    const range = Math.hypot(radius,camera.position.y-y);
    const m = 2*range*Math.tan(camera.fov*Math.PI/360)/innerHeight;
    const length = [2,5,10,20,50,100,200,500,1000,2000].find(n => n/m>=55) || 2000;
    ruler.style.width = (length/m)+"px";
    const label = "≈ "+length+" m";
    if (ruler.textContent !== label) ruler.textContent = label;
    return distance;
  }
  return {focus, update};
}
