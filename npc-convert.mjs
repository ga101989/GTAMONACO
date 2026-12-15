// Reconstruction facultative depuis les GLB d'origine, hors dépôt.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Document, Logger, NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  copyToDocument, dedup, meshopt, prune, simplify, textureCompress,
  transformMesh, unpartition, weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";
import { Matrix4 } from "three";

const dir = process.argv[2];
if (!dir) throw Error('Usage – node npc-convert.mjs "/chemin/NPC caracters"');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({"meshopt.encoder":MeshoptEncoder});
await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready]);

// Hauteurs de jeu, accessoires inclus. Le modèle assis comprend son bureau.
const heights = {
  "bartender-character":1.81, "coast-guard-rescuer":1.88,
  "construction-worker-character":1.87, "fast-food-worker":1.76,
  "female-bartender":1.66, "female-construction-worker":1.73,
  "female-office-worker":1.68, "female-security-guard":1.72,
  "garbage-collector-worker":1.82, "office-worker-character":1.79,
  "office-worker-sitting-at-desk":1.34, "power-line-worker":1.86,
  "prison-guard-character":1.83, "rice-farmer-in-conical-hat":1.8,
  "road-worker-with-jackhammer":1.85, "security-guard-character":1.85,
  "security-guard-in-white-shirt":1.87, "shopkeeper-in-apron":1.76,
  "street-sweeper-worker":1.77, "traveler-with-suitcase":1.7,
  "walking-pedestrian-man":1.8, "walking-pedestrian-woman":1.69,
  "warehouse-worker-character":1.8,
};
const doc = new Document();
doc.setLogger(new Logger(Logger.Verbosity.WARN));
const scene = doc.createScene("Passants");
doc.getRoot().setDefaultScene(scene);
const seen = new Set();
// Lire les noms canoniques avant les copies « (1) », puis ignorer les doublons binaires.
const files = (await readdir(dir)).filter(f=>f.endsWith(".glb"))
  .sort((a,b)=>a.length-b.length || (a<b?-1:1));
for (const file of files) {
  const input = await readFile(path.join(dir,file));
  const hash = createHash("sha256").update(input).digest("hex");
  if (seen.has(hash)) continue;
  seen.add(hash);
  const name = path.basename(file,".glb");
  if (!Object.hasOwn(heights,name)) throw Error("Taille inconnue pour "+file);
  const src = await io.readBinary(input);
  const [node] = src.getRoot().listNodes();
  if (!node.getMesh() || src.getRoot().listNodes().length!==1)
    throw Error("Le modèle doit être une seule pièce statique – "+file);
  const {min,max} = getBounds(node);
  const scale = heights[name]/(max[1]-min[1]);
  // Les 23 sujets sont debout ou assis face à +Z. Le jeu avance vers −Z.
  const transform = new Matrix4().makeScale(-scale,scale,-scale)
    .multiply(new Matrix4().makeTranslation(-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2))
    .multiply(new Matrix4().fromArray(node.getWorldMatrix()));
  const m = node.getMesh();
  transformMesh(m,transform.toArray());
  const copy = copyToDocument(doc,src,[m]).get(m);
  scene.addChild(doc.createNode(name).setMesh(copy).setExtras({height:heights[name]}));
}
if (seen.size!==Object.keys(heights).length) throw Error("Collection incomplète");
await doc.transform(
  unpartition(), dedup(), weld(),
  simplify({simplifier:MeshoptSimplifier,ratio:.55,error:.002}),
  prune(),
  textureCompress({encoder:sharp,targetFormat:"webp",resize:[512,512],quality:85,slots:/^baseColorTexture$/}),
  textureCompress({encoder:sharp,targetFormat:"webp",resize:[256,256],quality:82,slots:/^(normal|metallicRoughness)Texture$/}),
  meshopt({encoder:MeshoptEncoder,level:"medium",quantizePosition:13,quantizeNormal:8}),
);
const out = await io.writeBinary(doc);
await mkdir("assets/pnj",{recursive:true});
await writeFile("assets/pnj/pnj.glb",out);
console.log(seen.size+" personnages, "+out.length+" octets.");
