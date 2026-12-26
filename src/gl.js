const VERT = `
attribute vec3 aPos;
attribute vec3 aNrm;
attribute vec3 aCol;
uniform mat4 uMVP;
uniform mat4 uModel;
varying vec3 vN;
varying vec3 vC;
varying vec3 vW;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  vW = world.xyz;
  vN = mat3(uModel) * aNrm;
  vC = aCol;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec3 vN;
varying vec3 vC;
varying vec3 vW;
uniform vec3 uEye;
uniform vec3 uFog;
void main() {
  vec3 n = normalize(vN);
  float key = max(dot(n, normalize(vec3(0.35, 0.85, 0.25))), 0.0);
  float fill = max(dot(n, normalize(vec3(-0.4, 0.35, -0.3))), 0.0);
  vec3 lit = vC * (1.05 + key * 0.18 + fill * 0.08);
  float dist = length(vW - uEye);
  float fog = clamp((dist - 28.0) / 55.0, 0.0, 0.72);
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
    col: gl.getAttribLocation(program, "aCol"),
    mvp: gl.getUniformLocation(program, "uMVP"),
    model: gl.getUniformLocation(program, "uModel"),
    eye: gl.getUniformLocation(program, "uEye"),
    fog: gl.getUniformLocation(program, "uFog"),
  };
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);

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
    begin(viewProj, eye, fog = [0.42, 0.46, 0.48]) {
      gl.clearColor(fog[0], fog[1], fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(loc.pos);
      gl.enableVertexAttribArray(loc.nrm);
      gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(loc.nrm, 3, gl.FLOAT, false, 24, 12);
      gl.uniform3fv(loc.eye, eye);
      gl.uniform3f(loc.fog, fog[0], fog[1], fog[2]);
      this.viewProj = viewProj;
    },
    box(x, y, z, sx, sy, sz, color, yaw = 0) {
      const model = trs(x, y, z, sx, sy, sz, yaw);
      gl.uniformMatrix4fv(loc.model, false, model);
      gl.uniformMatrix4fv(loc.mvp, false, mul(this.viewProj, model));
      gl.vertexAttrib3f(loc.col, color[0], color[1], color[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
    },
  };
}

export function multiply(a, b) {
  return mul(a, b);
}
