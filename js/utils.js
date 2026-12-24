/* Shared math, PRNG, noise, and WebGL helpers for Nocturnal Garden */
(function (root) {
  'use strict';
  const S = root.Sanctuary = root.Sanctuary || {};
  S.scenes = S.scenes || {};

  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi), b = hash2(xi + 1, yi);
    const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function makeRng(seed) {
    let s = seed | 0;
    return function rng() {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mulv = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  const vlen = a => Math.hypot(a[0], a[1], a[2]);
  const nrm = a => {
    const l = vlen(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const mix3 = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  ];
  const tint = (c, s) => [c[0] * s, c[1] * s, c[2] * s];
  const bez = (a, b, c, d, t) => {
    const m = 1 - t;
    return m * m * m * a + 3 * m * m * t * b + 3 * m * t * t * c + t * t * t * d;
  };
  const bezV = (p, t) => [0, 1, 2].map(i => bez(p[0][i], p[1][i], p[2][i], p[3][i], t));

  function getDpr() {
    return Math.min(window.devicePixelRatio || 1, 2.0);
  }

  function isMobileLike() {
    return window.innerWidth < 768 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  function compileShader(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error('Shader compile error: ' + gl.getShaderInfoLog(s));
    }
    return s;
  }

  function createProgram(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
    }
    return p;
  }

  function getUniforms(gl, prog, names) {
    const out = {};
    for (let i = 0; i < names.length; i++) {
      out[names[i]] = gl.getUniformLocation(prog, names[i]);
    }
    return out;
  }

  function bindLayout(gl, prog, buf, stride, layout, maxAttrs) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const limit = maxAttrs || 8;
    for (let i = 0; i < limit; i++) gl.disableVertexAttribArray(i);
    for (let i = 0; i < layout.length; i++) {
      const [name, size, off] = layout[i];
      const loc = gl.getAttribLocation(prog, name);
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
    }
  }

  const mmul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = sum;
      }
    }
    return o;
  };
  const MT = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
  const MRX = a => {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  };
  const MRY = a => {
    const c = Math.cos(a), s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  };
  const persp = (fy, asp, n, f) => {
    const t = 1 / Math.tan(fy / 2);
    return new Float32Array([
      t / asp, 0, 0, 0,
      0, t, 0, 0,
      0, 0, (f + n) / (n - f), -1,
      0, 0, (2 * f * n) / (n - f), 0
    ]);
  };

  S.utils = {
    TAU, clamp, lerp, sstep, hash2, vnoise, makeRng,
    add, sub, mulv, dot, cross, vlen, nrm, mix3, tint, bez, bezV,
    getDpr, isMobileLike, compileShader, createProgram, getUniforms, bindLayout,
    mmul, MT, MRX, MRY, persp
  };
})(window);
