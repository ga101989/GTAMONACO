import { existsSync } from "node:fs";

// Préserver les paramètres (?missions, ?survol…) et le fichier portable public.
export default {
  root: "dist",
  plugins: [{
    name: "riviera-local",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (/^\/(index\.html)?(\?|$)/.test(req.url) && existsSync("dist/axel.html")) {
          req.url = req.url.replace(/^\/(index\.html)?/, "/axel.html");
        }
        next();
      });
    },
  }],
};
