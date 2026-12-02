// Minimal OpenFL-style fragment preview; all compilation is local WebGL1.
export class ShaderPreview {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.gl = this.canvas.getContext("webgl", {
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    this.cache = new Map();
    const gl = this.gl;
    if (gl) {
      this.buffer = gl.createBuffer();
      this.texture = gl.createTexture();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      );
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    }
  }
  compile(source) {
    if (this.cache.has(source)) return this.cache.get(source);
    const gl = this.gl;
    if (!gl)
      throw Error(
        "WebGL no disponible. Puedes guardar sin validar para probar el shader dentro del motor.",
      );
    const shader = (type, code) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const error = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw Error(error);
      }
      return s;
    };
    const header = `precision mediump float; varying vec2 openfl_TextureCoordv; uniform sampler2D bitmap; uniform vec2 openfl_TextureSize; vec4 flixel_texture2D(sampler2D texture, vec2 coord){return texture2D(texture,coord);}\n`;
    const vertex = shader(
      gl.VERTEX_SHADER,
      `attribute vec2 a; varying vec2 openfl_TextureCoordv; void main(){openfl_TextureCoordv=vec2((a.x+1.0)*0.5,(1.0-a.y)*0.5);gl_Position=vec4(a,0.,1.);}`,
    );
    let fragment;
    try {
      fragment = shader(
        gl.FRAGMENT_SHADER,
        header + source.replace(/^\s*#pragma header\s*$/gm, ""),
      );
    } catch (error) {
      gl.deleteShader(vertex);
      throw error;
    }
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw Error(message);
    }
    const result = { program };
    if (this.cache.size >= 20) {
      const [key, old] = this.cache.entries().next().value;
      gl.deleteProgram(old.program);
      this.cache.delete(key);
    }
    this.cache.set(source, result);
    return result;
  }
  apply(image, source, time) {
    const { program } = this.compile(source),
      gl = this.gl;
    if (this.canvas.width !== image.width) this.canvas.width = image.width;
    if (this.canvas.height !== image.height) this.canvas.height = image.height;
    gl.viewport(0, 0, image.width, image.height);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(gl.getUniformLocation(program, "bitmap"), 0);
    gl.uniform1f(gl.getUniformLocation(program, "iTime"), time);
    gl.uniform2f(
      gl.getUniformLocation(program, "openfl_TextureSize"),
      image.width,
      image.height,
    );
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    return this.canvas;
  }
}
