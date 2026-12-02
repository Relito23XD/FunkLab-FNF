/* Editable project container. This is an application format, not encryption or DRM. */
(() => {
  const magic = "FUNKLAB/1\n";
  const editors = ["character", "notes", "sprites", "stages", "hud"];
  const encode = (editor, payload) => {
    if (!editors.includes(editor))
      throw Error("Editor de proyecto desconocido.");
    const text =
      magic +
      JSON.stringify({ format: "funklab", version: 1, editor, payload });
    if (new Blob([text]).size > 150000000)
      throw Error("El proyecto supera 150 MB; reduce sus recursos.");
    return text;
  };
  const decode = (text, editor) => {
    if (typeof text !== "string" || !text.startsWith(magic))
      throw Error("No es un archivo .funklab válido.");
    let data;
    try {
      data = JSON.parse(text.slice(magic.length));
    } catch {
      throw Error("El archivo .funklab está dañado.");
    }
    if (
      data?.format !== "funklab" ||
      data.version !== 1 ||
      !editors.includes(data.editor) ||
      !data.payload ||
      typeof data.payload !== "object"
    )
      throw Error("Versión o estructura de proyecto no compatible.");
    if (editor && data.editor !== editor)
      throw Error(
        `Este proyecto pertenece a ${data.editor}, no a ${editor}. Ábrelo desde su editor.`,
      );
    return data.payload;
  };
  const download = (editor, payload, name = "proyecto") => {
    const url = URL.createObjectURL(
      new Blob([encode(editor, payload)], { type: "application/x-funklab" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      name.replace(/\.(funklab|json|slice|psychstage)$/i, "") + ".funklab";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const imageData = (image) => {
    if (image.src?.startsWith("data:")) return image.src;
    const c = document.createElement("canvas");
    c.width = image.naturalWidth || image.width;
    c.height = image.naturalHeight || image.height;
    c.getContext("2d").drawImage(image, 0, 0);
    return c.toDataURL();
  };
  async function pack(value) {
    if (value instanceof HTMLImageElement || value instanceof HTMLCanvasElement)
      return { $resource: "image", data: imageData(value) };
    if (value instanceof File)
      return {
        $resource: "file",
        name: value.name,
        type: value.type,
        data: await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.onerror = reject;
          r.readAsDataURL(value);
        }),
      };
    if (value instanceof Set)
      return {
        $resource: "set",
        values: await Promise.all([...value].map(pack)),
      };
    if (value instanceof Map)
      return {
        $resource: "map",
        values: await Promise.all([...value].map(pack)),
      };
    if (Array.isArray(value)) return Promise.all(value.map(pack));
    if (value && typeof value === "object") {
      const out = Object.create(null);
      for (const [k, v] of Object.entries(value))
        if (!["__proto__", "constructor", "prototype"].includes(k))
          out[k] = await pack(v);
      return out;
    }
    return value;
  }
  async function unpack(value, budget = { count: 0 }, depth = 0) {
    if (++budget.count > 200000 || depth > 60)
      throw Error("Proyecto demasiado complejo.");
    if (value?.$resource === "image") {
      if (
        typeof value.data !== "string" ||
        !/^data:image\/(png|jpeg|webp|gif);base64,/.test(value.data)
      )
        throw Error("Recurso de imagen no válido.");
      const image = new Image();
      image.src = value.data;
      await image.decode();
      if (
        image.width > 8192 ||
        image.height > 8192 ||
        image.width * image.height > 16777216
      )
        throw Error("Imagen demasiado grande.");
      return image;
    }
    if (value?.$resource === "file") {
      if (
        typeof value.data !== "string" ||
        !/^data:[^,]*;base64,/.test(value.data) ||
        typeof value.name !== "string"
      )
        throw Error("Recurso de archivo no válido.");
      const blob = await (await fetch(value.data)).blob();
      return new File([blob], value.name, { type: value.type });
    }
    const next = (v) => unpack(v, budget, depth + 1);
    if (value?.$resource === "set")
      return new Set(await Promise.all(value.values.map(next)));
    if (value?.$resource === "map")
      return new Map(await Promise.all(value.values.map(next)));
    if (Array.isArray(value)) return Promise.all(value.map(next));
    if (value && typeof value === "object") {
      const out = Object.create(null);
      for (const [k, v] of Object.entries(value))
        if (!["__proto__", "constructor", "prototype"].includes(k))
          out[k] = await next(v);
      return out;
    }
    return value;
  }
  const captureUI = (doc) =>
    Object.fromEntries(
      [...doc.querySelectorAll("input[id],select[id]")]
        .filter((el) => !["file", "hidden"].includes(el.type))
        .map((el) => [el.id, el.type === "checkbox" ? el.checked : el.value]),
    );
  const restoreUI = (doc, values = {}) => {
    for (const [id, value] of Object.entries(values)) {
      const el = doc.getElementById(id);
      if (
        !el ||
        !["INPUT", "SELECT"].includes(el.tagName) ||
        ["file", "hidden"].includes(el.type)
      )
        continue;
      if (el.type === "checkbox") el.checked = !!value;
      else if (typeof value === "string" && value.length < 20000)
        el.value = value;
    }
  };
  window.FunkLabProject = {
    encode,
    decode,
    download,
    pack,
    unpack,
    captureUI,
    restoreUI,
  };
})();
