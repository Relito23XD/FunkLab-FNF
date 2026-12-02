import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import postcss from "postcss";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// Only the editor stylesheet is neutralized. Stage images, shaders, user color
// values and canvas artwork are deliberately not desaturated.
function gray(r, g, b) {
  if (Math.max(r, g, b) - Math.min(r, g, b) < 1) return [r, g, b];
  const v = Math.round(
    Math.min(245, 30 + 0.86 * (0.2126 * r + 0.7152 * g + 0.0722 * b)),
  );
  return [v, v, v];
}
const grayChrome = {
  postcssPlugin: "funklab-stage-gray-chrome",
  Declaration(decl) {
    if (decl.prop.startsWith("--fl-")) return;
    // Keep the explicitly requested light-blue Erect badges in an otherwise gray UI.
    if (decl.parent.type === "rule" && decl.parent.selector === ".pss-erect-badge") return;
    decl.value = decl.value
      .replace(
        /#([\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\da-f])/gi,
        (_, hex) => {
          const long =
            hex.length < 5 ? [...hex].map((c) => c + c).join("") : hex;
          return (
            "#" +
            gray(...[0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16)))
              .map((v) => v.toString(16).padStart(2, "0"))
              .join("") +
            long.slice(6)
          );
        },
      )
      .replace(
        /rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)([^)]*)\)/g,
        (_, r, g, b, suffix) =>
          `rgb${suffix.trim().startsWith(",") ? "a" : ""}(${gray(+r, +g, +b).join(",")}${suffix})`,
      )
      .replace(/oklch\(\s*([^\s]+)\s+[^\s]+\s+([^)]*)\)/g, "oklch($1 0 $2)");
  },
};

export default defineConfig({
  publicDir: false,
  plugins: [
    tailwindcss(),
    {
      name: "stage-gray-chrome",
      writeBundle(options, bundle) {
        for (const asset of Object.values(bundle)) {
          if (asset.type !== "asset" || !asset.fileName.endsWith(".css"))
            continue;
          const path = resolve(options.dir, asset.fileName);
          const css = postcss.parse(readFileSync(path, "utf8"));
          // @property registrations inside a shadow root are not recognized by
          // every browser. Initialize Tailwind's non-inherited variables in its
          // first cascade layer so translate, gradients and shadows still work.
          const defaults = [];
          css.walkAtRules("property", (rule) => {
            rule.walkDecls("initial-value", (decl) =>
              defaults.push(`${rule.params}:${decl.value}`),
            );
          });
          css.append(
            `@layer properties{*,::before,::after{${defaults.join(";")}}}`,
          );
          css.walkDecls((decl) => grayChrome.Declaration(decl));
          writeFileSync(path, css.toString());
        }
      },
    },
  ],
  esbuild: { jsx: "automatic" },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "src/editors",
    emptyOutDir: false,
    target: "es2020",
    lib: {
      entry: "src/stages/workspace.tsx",
      name: "FunkLabStageBundle",
      formats: ["iife"],
      fileName: () => "stages.js",
    },
    rollupOptions: {
      output: {
        assetFileNames: (asset) =>
          asset.names?.some((n) => n.endsWith(".css"))
            ? "stages.css"
            : "[name][extname]",
      },
    },
  },
});
