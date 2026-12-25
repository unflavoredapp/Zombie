import { defineConfig } from "vite";

function fairdumpRoutes() {
  const rewrite = (req, res, next) => {
    const raw = req.url || "/";
    const q = raw.indexOf("?");
    const path = q === -1 ? raw : raw.slice(0, q);
    const search = q === -1 ? "" : raw.slice(q);
    if (path === "/zombie" || path === "/studio") {
      res.statusCode = 302;
      res.setHeader("Location", `${path}/${search}`);
      res.end();
      return;
    }
    if (path.startsWith("/zombie/") || path.startsWith("/studio/")) {
      const rest = path.replace(/^\/(zombie|studio)/, "") || "/";
      req.url = (rest === "/" ? "/index.html" : rest) + search;
    }
    next();
  };
  return {
    name: "fairdump-routes",
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [fairdumpRoutes()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  build: {
    target: "es2019",
  },
});
