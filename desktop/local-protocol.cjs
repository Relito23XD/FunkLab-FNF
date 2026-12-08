/* Private packaged origin, without localhost, an HTTP server or renderer Node.
 * Kept separate so path/method isolation is tested without installing Electron.
 */
const { realpath, stat } = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

function createLocalHandler(directory, readLocal) {
  const rootPromise = realpath(directory);
  return async (request) => {
    const fail = (code) => new Response("No disponible", { status: code });
    try {
      const url = new URL(request.url);
      if (
        url.protocol !== "funklab:" ||
        url.host !== "app" ||
        url.username ||
        url.password
      )
        return fail(403);
      if (!["GET", "HEAD"].includes(request.method)) return fail(405);
      const root = await rootPromise;
      const relative =
        decodeURIComponent(url.pathname).replace(/^\//, "") || "index.html";
      // Reject both path separator conventions even when tested on Linux.
      if (relative.includes("\\") || relative.includes("\0")) return fail(403);
      const absolute = path.resolve(root, relative);
      if (!absolute.startsWith(root + path.sep)) return fail(403);
      const real = await realpath(absolute);
      if (!real.startsWith(root + path.sep)) return fail(403);
      if (!(await stat(real)).isFile()) return fail(404);
      return await readLocal(pathToFileURL(real).href, request.method);
    } catch {
      return fail(404);
    }
  };
}
module.exports = { createLocalHandler };
