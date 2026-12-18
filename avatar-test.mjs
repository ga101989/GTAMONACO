import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import * as T from "three";
import {NodeIO, getBounds} from "@gltf-transform/core";
import sharp from "sharp";
import {eyewear} from "./src/lunettes.js";
import {axel} from "./src/personnages.js";

function checkEyewear(initial) {
  const model = new T.Group();
  assert.equal(eyewear(model), null);
  const frame = new T.Group();
  frame.name = "Solaires";
  if (initial !== "sun") frame.userData.eyewear = initial;
  model.add(frame);
  const clear = new T.MeshStandardMaterial({name: "Verre clair", transparent: true});
  if (initial === "clear") frame.add(new T.Mesh(new T.PlaneGeometry(), clear));
  const control = eyewear(model);
  assert.equal(control.hasClear, initial === "clear");
  function check(mode) {
    assert.equal(control.mode, mode);
    {
      const glasses = model.getObjectByName("Solaires");
      assert.equal(glasses.visible, mode !== "none");
      if (initial === "clear") {
        const lens = glasses.children[0].material;
        assert.equal(lens.transparent, mode !== "sun");
        if (mode === "clear") assert.equal(lens, clear);
      }
    }
  }
  check(initial);
  if (initial === "sun") { control.toggle("sun"); check("none"); }
  control.toggle("sun");
  check("sun");
  control.toggle("sun");
  check("none");
  control.toggle("clear");
  check(initial === "clear" ? "clear" : "none");
  if (initial === "clear") { control.toggle("clear"); check("none"); }
}
for (const mode of ["none", "sun", "clear"]) checkEyewear(mode);
console.log("Lunettes vérifiées dans la galerie.");

const io = new NodeIO();
const city = {clear: () => true, ledge: () => -100};
const joints = ["CuisseD", "CuisseG", "JambeD", "JambeG", "BrasD", "BrasG", "AvantBrasD", "AvantBrasG"];

for (const id of [0,1,2]) {
  const hero = axel(new T.Scene(), city, id);
  assert.equal(typeof hero.installAvatar, "function");
  const file = "avatars.local/" + hero.name + ".glb";
  const model = new T.Group();
  function add(name, parent) {
    const node = new T.Group();
    node.name = name;
    parent.add(node);
    return node;
  }
  if (existsSync(file)) {
    const doc = await io.read(file);
    const root = doc.getRoot();
    const scene = root.getDefaultScene();
    const {min, max} = getBounds(scene);
    assert(Math.abs(min[1]) < .001 && max[1] > 1.5 && max[1] < 2.1);
    assert(root.listTextures().length >= 1);
    for (const texture of root.listTextures()) {
      const metadata = await sharp(texture.getImage()).metadata();
      assert.equal(metadata.exif, undefined);
    }
    function visit(node, parent) {
      const item = add(node.getName(), parent);
      item.position.fromArray(node.getTranslation());
      item.quaternion.fromArray(node.getRotation());
      item.scale.fromArray(node.getScale());
      for (const child of node.listChildren()) visit(child, item);
    }
    for (const node of scene.listChildren()) visit(node, model);
    assert(model.getObjectByName("Tete"));
    assert(model.getObjectByName("Buste"));
    for (const s of ["G","D"]) {
      assert.equal(model.getObjectByName("Jambe"+s).parent.name, "Cuisse"+s);
      assert.equal(model.getObjectByName("AvantBras"+s).parent.name, "Bras"+s);
    }
    // Installer le squelette du GLB sur un joueur et vérifier qu'il s'anime.
    const player = axel(new T.Scene(), city, id);
    player.installAvatar(model);
    assert.equal(player.root.children[0], model);
    const start = model.getObjectByName("CuisseD").rotation.x;
    let moved = false;
    for (let frame=0; frame<30; frame++) {
      player.move(1/60, new Set(["z","shift"]), 0);
      if (Math.abs(model.getObjectByName("CuisseD").rotation.x - start) > .3) moved = true;
    }
    assert(moved, "Les jambes du GLB doivent suivre la course");
    player.ride(true);
    assert.equal(model.getObjectByName("CuisseD").rotation.x, 1.19);
    console.log("GLB local vérifié pour", hero.name);
  }
  const pos = hero.p.clone();
  hero.ride(true);
  assert(hero.p.equals(pos));
  const joint = name => hero.root.getObjectByName(name);
  assert.equal(joint("CuisseD").rotation.x, 1.19);
  hero.ride(false);
  assert.equal(joint("JambeG").rotation.x, 0);
  assert.equal(joint("CuisseG").position.x, .096);
  const active = new Set();
  for (let frame=0; frame<60; frame++) {
    hero.move(1/60, new Set(["z","shift"]), 0);
    for (const name of joints) {
      if (Math.abs(joint(name).rotation.x) > .3) active.add(name);
    }
  }
  assert.equal(active.size, joints.length);
  assert(hero.p.z < pos.z);
  const shoulder = joint("BrasD").parent;
  assert(shoulder.rotation.x < -.15, "Le buste doit pencher vers l'avant du modèle (−Z)");
  hero.ride(true);
  assert.equal(shoulder.rotation.x,0);
  assert.equal(joint("CuisseD").rotation.x,1.19);
}
console.log("Isolation, position assise et course des trois personnages vérifiés.");

// Contrôler les semelles du modèle intégré, sans dépendance aux GLB de la galerie.
for (const fps of [30,60,120]) {
  let clear = true;
  const hero = axel(new T.Scene(), {...city, clear: () => clear}, 0);
  const feet = hero.root.children.slice(0,2).map(thigh => thigh.children[0].children[0]);
  const box = new T.Box3();
  for (const sprint of [false,true]) {
    const keys = new Set(sprint ? ["z","shift"] : ["z"]);
    let flight = false;
    const planted = [false,false];
    for (let frame=0; frame<fps*2; frame++) {
      hero.move(1/fps,keys,0);
      if (frame<fps) continue;
      hero.root.updateMatrixWorld();
      const heights = feet.map(foot => box.setFromObject(foot,true).min.y-hero.p.y);
      for (let i=0;i<2;i++) {
        assert(heights[i]>-.012, "Semelle enfoncée dans le sol");
        if (heights[i]<.01) planted[i]=true;
      }
      if (Math.min(...heights)>.03) flight=true;
    }
    assert(planted.every(Boolean));
    assert.equal(flight,sprint);
  }
  clear = false;
  const stop = hero.p.clone();
  for(let n=0;n<fps;n++) hero.move(1/fps,new Set(["z","shift"]),0);
  assert(hero.p.distanceTo(stop)<.001);
  for(const foot of feet) assert(Math.abs(foot.parent.rotation.x)<.005);
}
console.log("Appuis, suspension en course et arrêt contre un obstacle vérifiés à 30, 60 et 120 Hz.");
