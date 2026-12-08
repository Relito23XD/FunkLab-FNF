// Refresh only the catalogue (not the large FLA files). Public GitHub API, no credentials.
import { writeFile } from "node:fs/promises";
const definitions = [
  {
    id: "midi",
    name: "MIDIs FNF",
    note: "MIDIs de las semanas del juego base",
    repo: "Relito23XD/Midi-FNF-",
    branch: "Midi",
    dir: "Midi Fnf Base",
    exts: ["mid", "midi"],
  },
  {
    id: "pack",
    name: "Pack FLA · FNF Base",
    note: "Archivos .fla de personajes y escenarios",
    repo: "Relito23XD/Pack-Fla-FNF-Base",
    branch: "main",
    dir: "Pack Fla",
    exts: ["fla", "zip", "swf", "xml"],
  },
];
const projects = [];
for (const p of definitions) {
  const response = await fetch(
    `https://api.github.com/repos/${p.repo}/git/trees/${p.branch}?recursive=1`,
  );
  if (!response.ok) throw new Error(`GitHub ${response.status}: ${p.repo}`);
  const tree = await response.json();
  if (tree.truncated || !Array.isArray(tree.tree))
    throw new Error("Incomplete GitHub tree");
  const items = tree.tree
    .filter(
      (n) =>
        n.type === "blob" &&
        n.path.startsWith(p.dir + "/") &&
        p.exts.includes(n.path.split(".").pop().toLowerCase()),
    )
    .map((n) => {
      const file = n.path.split("/").pop();
      return {
        name: file
          .replace(/\.[^.]+$/, "")
          .replace(/[_.]+/g, " ")
          .trim(),
        file,
        path: n.path,
        size: n.size,
        sha: n.sha,
        kind: p.id === "midi" ? "MIDI" : file.split(".").pop().toUpperCase(),
        folder: n.path.split("/").slice(1, -1).join(" / "),
      };
    })
    .sort((a, b) =>
      (a.folder + "/" + a.name).localeCompare(b.folder + "/" + b.name, "es", {
        numeric: true,
      }),
    );
  projects.push({ ...p, items, fetchedAt: new Date().toISOString() });
}
await writeFile(
  "src/funkfiles-catalog.js",
  `/* Public GitHub catalogue. Regenerate with npm run update:funkfiles. */\nwindow.FunkfilesCatalog = ${JSON.stringify(projects, null, 2)};\n`,
);
console.log(
  projects.map((p) => `${p.id}: ${p.items.length} archivos`).join("\n"),
);
