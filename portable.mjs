import fs from "node:fs";
import { build } from "esbuild";

const earth=process.argv.includes("--cesium");
const target=earth?"dist-cesium":"dist";
const read=path=>fs.readFileSync(path,"utf8");
const out = await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  define: {__CESIUM__: String(earth)},
  loader: { ".glb": "base64", ".jpg": "dataurl" },
  minify: true,
  write: false,
  outdir: "out",
  format: "iife",
});
const [js, css] = out.outputFiles;
let html=read("index.html");
if(earth){
  fs.mkdirSync(target+"/cesium",{recursive:true});
  for(const name of ["Assets","ThirdParty","Workers","Widgets","Cesium.js"])
    fs.cpSync("node_modules/cesium/Build/Cesium/"+name,target+"/cesium/"+name,{recursive:true});
  for(const name of ["LICENSE.md","ThirdParty.json","ThirdParty.extra.json"])
    fs.copyFileSync("node_modules/cesium/"+name,target+"/cesium/"+name);
  fs.copyFileSync("dist/monaco.json",target+"/monaco.json");
  html=html.replace("</head>",`
    <link rel="stylesheet" href="cesium/Widgets/widgets.css">
    <script>window.CESIUM_BASE_URL="./cesium/"</script>
    <script src="cesium/Cesium.js"></script></head>`)
    .replace("<body>",()=>"<body>"+read("src/cesium-ui.html"))
    .replace('<button id="garageButton"', '<button id="drivePort" hidden>Conduire au port</button><button id="garageButton"')
    .replace('<button id="land"', '<button id="tour" hidden>Visite du port</button><button id="earthMode" hidden>Mixte · C</button><button id="land"');
}
fs.writeFileSync(
  target+"/index.html",
  html.replace(/<script type="module".*?<\/script>/, () =>
    "<style>"+css.text+(earth?read("src/cesium.css"):"")+"</style><script>"+
    js.text.replaceAll("</script", "<\\/script")+"</script>")
    .replace("</body>", () => "<!--"+read("node_modules/three/LICENSE")+
      read("node_modules/meshoptimizer/LICENSE.md")+"--></body>"),
);
