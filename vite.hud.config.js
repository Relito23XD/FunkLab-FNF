import { defineConfig } from "vite";
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "src/editors",
    emptyOutDir: false,
    target: "es2020",
    lib: {
      entry: "src/hud/index.js",
      name: "FunkLabHUDBundle",
      formats: ["iife"],
      fileName: () => "hud.js",
    },
  },
});
