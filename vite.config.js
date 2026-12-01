import { defineConfig } from "vite";
import { cpSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
  server: { host: "0.0.0.0", allowedHosts: true },
  preview: { host: "0.0.0.0", allowedHosts: true },
  plugins: [
    {
      name: "include-original-editors",
      configureServer(server) {
        // Serve the self-contained editors verbatim, without Vite's HTML parser.
        server.middlewares.use((req, res, next) => {
          const pathname = decodeURIComponent((req.url || "").split("?")[0]);
          const files = [
            "Character Editor.html",
            "NoteSkin Editor.html",
            "Spritesheet-XML-Atlas.html",
          ];
          const file = files.find(
            (name) => pathname === `/Editores Web FNF/${name}`,
          );
          if (!file) return next();
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(readFileSync(resolve("Editores Web FNF", file)));
        });
      },
      closeBundle() {
        cpSync(resolve("Editores Web FNF"), resolve("dist/Editores Web FNF"), {
          recursive: true,
        });
      },
    },
  ],
});
