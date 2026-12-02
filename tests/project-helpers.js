export function decodeProject(text) {
  const str = String(text);
  return str.startsWith("FUNKLAB/1\n")
    ? JSON.parse(str.slice("FUNKLAB/1\n".length)).payload
    : JSON.parse(str);
}
