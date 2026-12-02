import { defineConfig } from "vite";
// Standalone classic script: no modules/server/CDN needed on file://.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: "src/editors",
    emptyOutDir: false,
    target: "es2020",
    lib: {
      entry: "src/stages/src/lib/codeEditorRuntime.ts",
      name: "FunkLabCodeBundle",
      formats: ["iife"],
      fileName: () => "code-editor.js",
    },
  },
});
