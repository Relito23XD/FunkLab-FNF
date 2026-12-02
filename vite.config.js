import { defineConfig } from "vite";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  server: { host: "0.0.0.0", allowedHosts: true },
  preview: { host: "0.0.0.0", allowedHosts: true },
  plugins: [
    {
      name: "native-workspace-assets",
      closeBundle() {
        // Classic scripts and relative assets intentionally support direct file:// use.
        const htmlPath = resolve("dist/index.html");
        writeFileSync(
          htmlPath,
          readFileSync(htmlPath, "utf8").replace(
            / crossorigin(?:="[^"]*")?/g,
            "",
          ),
        );
        cpSync(resolve("src"), resolve("dist/src"), { recursive: true });
        cpSync(resolve("public"), resolve("dist/public"), { recursive: true });
        cpSync(resolve("EditorMusic.mp3"), resolve("dist/EditorMusic.mp3"));
      },
    },
  ],
});
