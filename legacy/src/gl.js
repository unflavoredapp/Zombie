const VERT = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec2 aUv;
uniform mat4 uMVP;
uniform mat4 uModel;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vW;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vW = world.xyz;
  vN = mat3(uModel) * aNrm;
  vUv = aUv;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec3 vN;
varying vec2 vUv;
varying vec3 vW;
uniform vec3 uEye;
uniform vec3 uFog;
uniform vec3 uColor;
uniform sampler2D uTex;
uniform float uUseTex;
uniform float uCutout;
uniform float uFogNear;
uniform float uFogFar;
void main() {
  vec3 n = normalize(vN);
  float key = max(dot(n, normalize(vec3(0.25, 0.9, 0.2))), 0.0);
  float fill = max(dot(n, normalize(vec3(-0.35, 0.25, -0.4))), 0.0);
  vec4 tex = texture2D(uTex, vUv);
  if (uCutout > 0.5 && tex.a < 0.35) discard;
  vec3 base = uUseTex > 0.5 ? tex.rgb * uColor : uColor;
  vec3 lit = base * (0.42 + key * 0.55 + fill * 0.16);
  float dist = length(vW - uEye);
  float fog = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 0.88);
  gl_FragColor = vec4(mix(lit, uFog, fog), 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || "Shader failed");
  }
  return shader;
}

function mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[r] * b[c * 4] +
        a[4 + r] * b[c * 4 + 1] +
        a[8 + r] * b[c * 4 + 2] +
        a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function lookAt(eye, target) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = zz;
  let xy = 0;
  let xz = -zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  const out = new Float32Array(16);
  out[0] = xx; out[1] = yx; out[2] = zx;
  out[4] = xy; out[5] = yy; out[6] = zy;
  out[8] = xz; out[9] = yz; out[10] = zz;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function trs(x, y, z, sx, sy, sz, yaw = 0) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const out = new Float32Array(16);
  out[0] = c * sx; out[2] = -s * sx;
  out[5] = sy;
  out[8] = s * sz; out[10] = c * sz;
  out[12] = x; out[13] = y; out[14] = z; out[15] = 1;
  return out;
}

function cubeMesh() {
  const p = [];
  const faces = [
    [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]],
    [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]],
    [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [0, 1, 0]],
    [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5], [0, -1, 0]],
    [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [1, 0, 0]],
    [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-1, 0, 0]],
  ];
  for (const face of faces) {
    const n = face[4];
    const idx = [0, 1, 2, 0, 2, 3];
    for (const i of idx) p.push(...face[i], ...n);
  }
  return new Float32Array(p);
}

export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  if (!gl) throw new Error("WebGL is required");
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || "Program failed");
  }
  const buffer = gl.createBuffer();
  const cube = cubeMesh();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, cube, gl.STATIC_DRAW);
  const loc = {
    pos: gl.getAttribLocation(program, "aPos"),
    nrm: gl.getAttribLocation(program, "aNrm"),
    uv: gl.getAttribLocation(program, "aUv"),
    mvp: gl.getUniformLocation(program, "uMVP"),
    model: gl.getUniformLocation(program, "uModel"),
    eye: gl.getUniformLocation(program, "uEye"),
    fog: gl.getUniformLocation(program, "uFog"),
    color: gl.getUniformLocation(program, "uColor"),
    tex: gl.getUniformLocation(program, "uTex"),
    useTex: gl.getUniformLocation(program, "uUseTex"),
    cutout: gl.getUniformLocation(program, "uCutout"),
    fogNear: gl.getUniformLocation(program, "uFogNear"),
    fogFar: gl.getUniformLocation(program, "uFogFar"),
  };
  const white = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, white);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  const meshCache = new WeakMap();

  function gpuMesh(part) {
    let gpu = meshCache.get(part);
    if (gpu) return gpu;
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, part.data, gl.STATIC_DRAW);
    let tex = white;
    if (part.image) {
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, part.image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    gpu = { vbo, tex, count: part.count, color: part.color, cutout: part.cutout, useTex: !!part.image };
    meshCache.set(part, gpu);
    return gpu;
  }

  return {
    gl,
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      return w / h;
    },
    begin(viewProj, eye, fog = [0.55, 0.58, 0.6], fogNear = 10, fogFar = 62) {
      gl.clearColor(fog[0], fog[1], fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform3fv(loc.eye, eye);
      gl.uniform3f(loc.fog, fog[0], fog[1], fog[2]);
      gl.uniform1f(loc.fogNear, fogNear);
      gl.uniform1f(loc.fogFar, fogFar);
      gl.uniform1i(loc.tex, 0);
      this.viewProj = viewProj;
    },
    box(x, y, z, sx, sy, sz, color, yaw = 0) {
      const model = trs(x, y, z, sx, sy, sz, yaw);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(loc.pos);
      gl.enableVertexAttribArray(loc.nrm);
      gl.disableVertexAttribArray(loc.uv);
      gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, 24, 12);
      gl.vertexAttrib2f(loc.uv, 0, 0);
      gl.uniformMatrix4fv(loc.model, false, model);
      gl.uniformMatrix4fv(loc.mvp, false, mul(this.viewProj, model));
      gl.uniform3f(loc.color, color[0], color[1], color[2]);
      gl.uniform1f(loc.useTex, 0);
      gl.uniform1f(loc.cutout, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, white);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
    },
    model(parts, x, y, z, yaw = 0, scale = 1, tint = [1, 1, 1]) {
      if (!parts) return;
      const model = trs(x, y, z, scale, scale, scale, yaw);
      for (const part of parts) {
        const gpu = gpuMesh(part);
        gl.bindBuffer(gl.ARRAY_BUFFER, gpu.vbo);
        gl.enableVertexAttribArray(loc.pos);
        gl.enableVertexAttribArray(loc.nrm);
        gl.enableVertexAttribArray(loc.uv);
        gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 32, 24);
        gl.uniformMatrix4fv(loc.model, false, model);
        gl.uniformMatrix4fv(loc.mvp, false, mul(this.viewProj, model));
        gl.uniform3f(loc.color, part.color[0] * tint[0], part.color[1] * tint[1], part.color[2] * tint[2]);
        gl.uniform1f(loc.useTex, gpu.useTex ? 1 : 0);
        gl.uniform1f(loc.cutout, gpu.cutout ? 1 : 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, gpu.tex);
        gl.drawArrays(gl.TRIANGLES, 0, gpu.count);
      }
    },
  };
}

export function multiply(a, b) {
  return mul(a, b);
}
