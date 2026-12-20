import fs from "node:fs";
import { build } from "esbuild";
import buildings, {baseHotel} from "./src/emprises.js";
const out = await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  metafile: true,
  // Fournir les contours prédécoupés sans embarquer l'outil de découpe.
  plugins: [{
    name: "emprises",
    setup(builder) {
      builder.onLoad({filter: /[\\/]emprises\.js$/}, () => ({
        contents: `export default ${JSON.stringify(buildings)}; export const baseHotel=${JSON.stringify(baseHotel)};`, loader: "js",
      }));
    },
  }],
  loader: { ".glb": "base64", ".jpg": "dataurl", ".png": "dataurl", ".mp3": "dataurl" },
  minify: true,
  write: false,
  outdir: "out",
  format: "iife",
});
if (Object.keys(out.metafile.inputs).some(path =>
  path.startsWith("avatars.local/") || /^src\/(portrait|galerie|lunettes)\.js$/.test(path)))
  throw Error("Le jeu ne doit pas importer la galerie des personnages.");
const [js, css] = out.outputFiles;
// Modèles des trois joueurs, intégrés au jeu et à la galerie quand ils existent.
const avatars = ["Axel", "Alexander", "Akira"].map((name, i) => {
  const file = "avatars.local/" + name + ".glb";
  if (!fs.existsSync(file)) return "";
  const data = fs.readFileSync(file).toString("base64");
  return '<script type="application/octet-stream" id="avatar' + i + '">' + data + '</script>';
}).join("");
const html = fs
    .readFileSync("index.html", "utf8")
    .replace("<body>", () => "<body>" + avatars)
    .replace(
      /<script type="module".*?<\/script>/,
      () =>
        "<style>" +
        css.text +
        "</style><script>" +
        js.text.replaceAll("</script", "<\\/script") +
        "</script>",
    )
    .replace(
      "</body>",
      () =>
        "<!--" +
        fs.readFileSync("node_modules/three/LICENSE", "utf8") +
        fs.readFileSync("node_modules/3d-tiles-renderer/LICENSE", "utf8") +
        fs.readFileSync("node_modules/meshoptimizer/LICENSE.md", "utf8") +
        "--></body>",
    );
fs.writeFileSync("dist/index.html", html);
// Les anciens liens lancent désormais le mode jouable.
fs.writeFileSync("dist/cesium.html", '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=./index.html?cesium"><a href="./index.html?cesium">Jouer avec Cesium</a>');

// Entrée indépendante, sans import de la carte locale ou de ses collisions.
const photo = await build({
  entryPoints:["src/riviera-photo.js"], bundle:true, minify:true, metafile:true,
  outfile:"dist/riviera-photo.js", format:"iife",
  footer:{js:"/*! "+fs.readFileSync("node_modules/three/LICENSE","utf8")+" */"},
});
if(Object.keys(photo.metafile.inputs).some(path=>path.startsWith("dist/") || path==="src/monaco.js"))
  throw Error("La scène photo dépend de la carte locale.");
fs.copyFileSync("riviera-photo.html","dist/riviera-photo.html");
fs.copyFileSync("assets/voitures/gt3.glb","dist/gt3.glb");
fs.copyFileSync("facades.html","dist/facades.html");
fs.cpSync("assets/facades","dist/facades",{recursive:true});

// La compilation des scènes jouables ne dépend pas de la galerie.
try {
  // Le fichier suivi par Git reste indépendant des données personnelles.
  const local = "dist/axel.html";
  if (avatars) {
    const gallery = await build({
      entryPoints: ["src/galerie.js"], bundle:true, write:false, minify:true, format:"iife",
    });
    const page = fs.readFileSync("galerie.html","utf8")
      .replace("<body>", () => "<body>" + avatars)
      .replace(/<script type="module".*?<\/script>/, () =>
        "<style>" + css.text + "</style><script>" +
        gallery.outputFiles[0].text.replaceAll("</script", "<\\/script") +
        "</script><!--" + fs.readFileSync("node_modules/three/LICENSE","utf8") + "-->");
    fs.writeFileSync(local, page);
  } else if (fs.existsSync(local)) {
    fs.unlinkSync(local);
  }
} catch (error) {
  console.warn("Galerie locale non reconstruite", error.message);
}
