import { WebGLRenderer } from "three";
import { portrait } from "./portrait.js";

const status = document.getElementById("galleryStatus");
function turn(view, key) {
  if (key === "arrowleft") view.turn(-1);
  if (key === "arrowright") view.turn(1);
}
addEventListener("keydown", event => {
  if (event.key === "Escape" && parent !== window) parent.postMessage("close-gallery", location.origin);
});
async function openGallery() {
  const renderer = new WebGLRenderer({canvas: document.getElementById("view"), antialias:true});
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  const resize = () => renderer.setSize(innerWidth, innerHeight, false);
  resize();
  addEventListener("resize", resize);
  const view = await portrait(renderer);
  view.selectFrom(new URLSearchParams(location.search));
  addEventListener("keydown", e => turn(view,e.key.toLowerCase()));
  addEventListener("message", e => {
    if (e.source === parent && e.origin === location.origin) turn(view,e.data);
  });
  status.hidden = true;
  renderer.setAnimationLoop(view.render);
  addEventListener("pagehide", () => {
    renderer.setAnimationLoop(null);
    renderer.dispose();
  }, {once:true});
}
openGallery().catch(error => {
  status.textContent = "Aperçu indisponible. Le jeu reste accessible via Retour.";
  console.warn("Galerie locale indisponible",error);
});
