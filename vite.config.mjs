import { existsSync } from "node:fs";

// Le jeu reste sur index.html, même quand les portraits sont disponibles.
export default {
  root: "dist",
  plugins: [{
    name: "riviera-local",
    transformIndexHtml(html, context) {
      if (context.path === "/index.html" && existsSync("dist/axel.html"))
        return html.replace("<body>", "<body data-gallery>");
      return html;
    },
  }],
};
