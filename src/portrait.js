import { eyewear } from "./lunettes.js";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function portrait(renderer) {
  const heroes = ["Axel", "Alexander", "Akira"];
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 1, .02, 30);
  const get = id => document.getElementById(id);
  const accessories = [];
  const previews = await Promise.all(heroes.map(async (hero, id) => {
    const source = get("avatar" + id);
    if (!source) return null;
    try {
      const bytes = Uint8Array.from(atob(source.textContent), c => c.charCodeAt(0));
      const { scene: model } = await new GLTFLoader().parseAsync(bytes.buffer, "");
      model.traverse(o => {
        if (o.isMesh) o.receiveShadow = o.castShadow = true;
      });
      const item = accessories[id] = eyewear(model);
      if (item) {
        try {
          const saved = sessionStorage.getItem("lunettes."+hero);
          if (saved && saved !== item.mode)
            item.toggle(saved === "none" ? item.mode : saved);
        } catch { /* Stockage facultatif. */ }
      }
      return model;
    } catch (error) {
      console.warn("Modèle indisponible", hero, error);
      return null;
    }
  }));
  let preview, angle = 0;
  const tools = document.querySelector(".portraitTools");
  const controls = document.createElement("span");
  controls.className = "eyewear";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Lunettes");
  tools.insertBefore(controls, tools.querySelector("small"));

  function showEyewear(item, name) {
    controls.replaceChildren();
    controls.hidden = !item;
    if (!item) return;
    function option(mode, label, description) {
      const button = document.createElement("button");
      button.textContent = label;
      button.title = description;
      button.dataset.mode = mode;
      button.setAttribute("aria-pressed", String(item.mode === mode));
      button.onclick = () => {
        item.toggle(mode);
        try { sessionStorage.setItem("lunettes."+name,item.mode); } catch { /* Facultatif. */ }
        for (const other of controls.children)
          other.setAttribute("aria-pressed", String(item.mode === other.dataset.mode));
      };
      controls.appendChild(button);
    }
    option("sun", item.hasClear ? "Solaires" : "Lunettes", "Mettre ou retirer les lunettes de soleil");
    if (item.hasClear) option("clear", "Claires", "Mettre ou retirer les lunettes à verres clairs");
  }
  function select(index) {
    if (!previews[index]) return;
    if (preview) scene.remove(preview);
    preview = previews[index];
    scene.add(preview);
    showEyewear(accessories[index],heroes[index]);
    angle = 0;
    get("portraitName").textContent = heroes[index];
    for (const b of get("cast").children)
      b.setAttribute("aria-pressed", String(b.textContent === heroes[index]));
  }
  previews.forEach((model, i) => {
    if (!model) return;
    const b = document.createElement("button");
    b.textContent = heroes[i];
    b.onclick = () => select(i);
    get("cast").appendChild(b);
  });
  const first = previews.findIndex(Boolean);
  if (first < 0) throw Error("Aucun portrait lisible");
  select(first);
  const sky = new T.HemisphereLight(0xfffaff, 0xbab9cd, 1.65);
  const key = new T.DirectionalLight(0xfff3e5, 1.72);
  key.position.set(3, 4, -5);
  const rim = new T.DirectionalLight(0xc4e4ff, 2.8);
  rim.position.set(-2, 3, 3);
  const fill = new T.DirectionalLight(0xe3f0ff, .67);
  fill.position.set(-4, 1, -3);
  scene.add(sky, key, rim, fill);
  const backdrop = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    depthWrite: false,
    vertexShader: `varying vec2 v;
      void main(){v=uv; gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `varying vec2 v;
      void main(){
        float light=exp(-6.*dot(v-vec2(.5,.53),v-vec2(.5,.53)));
        gl_FragColor=vec4(mix(vec3(.004,.016,.027),vec3(.115,.235,.29),light),1.);
        #include <colorspace_fragment>
      }`,
  }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -1;
  scene.add(backdrop);
  const shadow = new T.Mesh(new T.PlaneGeometry(1.7, 1.2),new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      void main(){gl_FragColor=vec4(.01,.04,.05,.82*exp(-20.*dot(v-.5,v-.5)));}`,
  }));
  shadow.rotation.x = -Math.PI/2;
  scene.add(shadow);

  const panel = get("portrait");
  let zoom = .94, lastX;
  function setZoom(v) {
    zoom = T.MathUtils.clamp(v, 0, 1);
    get("framing").textContent = zoom > .45 ? "Plein pied" : "Visage";
  }
  function turn(step) { angle += step * Math.PI / 4; }
  get("turnLeft").onclick = () => turn(-1);
  get("turnRight").onclick = () => turn(1);
  get("framing").onclick = () => setZoom(zoom > .45 ? 0 : .94);
  panel.onwheel = e => setZoom(zoom - Math.sign(e.deltaY) * .06);
  panel.onpointerdown = e => {
    if (e.target.closest("button")) return;
    panel.setPointerCapture(e.pointerId);
    lastX = e.clientX;
  };
  panel.onpointermove = e => {
    if (lastX === undefined) return;
    angle += (e.clientX - lastX) * .012;
    lastX = e.clientX;
  };
  panel.onlostpointercapture = () => { lastX = undefined; };
  return {
    turn,
    selectFrom(query) {
      const i = heroes.findIndex((h, index) => previews[index] && query.has(h.toLowerCase()));
      if (i < 0) return false;
      select(i);
      return true;
    },
    render() {
      camera.aspect = innerWidth / innerHeight;
      const span = 2.55 * Math.pow(.156, zoom) * Math.max(1, .56 / camera.aspect);
      const distance = span / (2 * Math.tan(camera.fov * Math.PI / 360));
      const y = 1.66 - .399 * (Math.min(span, 2.55) - .398) - (innerWidth <= 740 ? .046 * span : 0);
      preview.rotation.y = angle;
      camera.position.set(0, y + .048 * distance, -distance);
      camera.lookAt(0, y, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
  };
}
