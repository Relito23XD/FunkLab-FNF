import JSZip from "jszip";

// Keep JSZip's compression and CRC implementation, but emit explicit classic
// ZIP 2.0/DOS headers. JSZip 3.10 writes minimum version 1.0 even for DEFLATE.
// Do not use ZIP64, split archives, encryption or streaming data descriptors.
export async function createWindowsZip(zip) {
  const data = await zip.generateAsync({
    type: "nodebuffer",
    platform: "DOS",
    streamFiles: false,
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  const end = data.length - 22; // generator writes no archive comment
  if (
    end < 0 ||
    data.readUInt32LE(end) !== 0x06054b50 ||
    data.readUInt16LE(end + 20) !== 0
  )
    throw new Error("ZIP final incompleto");
  const entries = data.readUInt16LE(end + 10);
  let position = data.readUInt32LE(end + 16);
  if (
    data.readUInt16LE(end + 4) ||
    data.readUInt16LE(end + 6) ||
    entries === 0xffff ||
    data.readUInt16LE(end + 8) !== entries
  )
    throw new Error("Solo se admite ZIP clasico de un volumen");
  for (let i = 0; i < entries; i++) {
    if (data.readUInt32LE(position) !== 0x02014b50)
      throw new Error("Directorio ZIP incompleto");
    const local = data.readUInt32LE(position + 42);
    if (data.readUInt32LE(local) !== 0x04034b50)
      throw new Error("Cabecera ZIP incompleta");
    const method = data.readUInt16LE(position + 10),
      flags = data.readUInt16LE(position + 8);
    if (![0, 8].includes(method) || flags & 9)
      throw new Error("Metodo ZIP no compatible");
    data.writeUInt16LE(20, position + 4); // made by DOS / ZIP 2.0
    data.writeUInt16LE(20, position + 6); // minimum ZIP 2.0
    data.writeUInt16LE(20, local + 4);
    position +=
      46 +
      data.readUInt16LE(position + 28) +
      data.readUInt16LE(position + 30) +
      data.readUInt16LE(position + 32);
  }
  if (position !== end)
    throw new Error("Directorio ZIP no coincide con el final");
  // Never publish an archive before decompressing and checking every CRC.
  await JSZip.loadAsync(data, { checkCRC32: true });
  return data;
}
