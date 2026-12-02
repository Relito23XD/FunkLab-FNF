import { defineConfig } from "vite";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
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
        // File URLs cannot load stylesheets in anonymous CORS mode.
        const htmlPath = resolve("dist/index.html");
        writeFileSync(
          htmlPath,
          readFileSync(htmlPath, "utf8").replace(
            / crossorigin(?:="[^"]*")?/g,
            "",
          ),
        );
        // The entry is intentionally a classic script for file:// support.
        cpSync(resolve("src/main.js"), resolve("dist/src/main.js"), {
          recursive: true,
        });
        cpSync(
          resolve("public/favicon.svg"),
          resolve("dist/public/favicon.svg"),
          { recursive: true },
        );
        cpSync(resolve("Editores Web FNF"), resolve("dist/Editores Web FNF"), {
          recursive: true,
        });
      },
    },
  ],
});
