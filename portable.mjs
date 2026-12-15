import fs from "node:fs";
import { build } from "esbuild";
const out = await build({
  entryPoints: ["src/main.js"],
  bundle: true,
  loader: { ".glb": "base64", ".jpg": "dataurl" },
  minify: true,
  write: false,
  outdir: "out",
  format: "iife",
});
const [js, css] = out.outputFiles;
fs.writeFileSync(
  "dist/index.html",
  fs
    .readFileSync("index.html", "utf8")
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
        fs.readFileSync("node_modules/meshoptimizer/LICENSE.md", "utf8") +
        "--></body>",
    ),
);
