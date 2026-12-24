/* Realm 5: Starlight Lotus — Procedural WebGL 3D Lotus floating in a Starfield (#starlight) */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const { TAU, clamp, lerp, getDpr, createProgram, getUniforms, bindLayout, mmul, MT, MRX, MRY, persp, makeRng } = S.utils;

  S.scenes.starlight = function createStarlightScene(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (_) {}

    let raf = 0, running = false, last = 0, T = 0;
    let W = 1, H = 1, asp = 1;
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    let openTarget = 0.72, openCurrent = 0.42;
    let built = false;

    let prog, starProg, bgProg;
    let U, SU, BU;
    let lotusBuf, lotusCount = 0;
    let starBuf, starCount = 900;
    let bgBuf;

    function buildGeometry() {
      if (!gl || built) return;
      built = true;
      const rng = makeRng(0x7c19e2);

      // Build translucent layered 3D lotus petals (vertex attrs: pos3, nrm3, tier, u, v, hueShift)
      const verts = [];
      const tiers = [
        { count: 6,  len: 0.72, width: 0.34, tiltBase: 0.18, tiltOpen: 0.56, yOff: 0.08, tier: 0.0 },
        { count: 8,  len: 1.04, width: 0.44, tiltBase: 0.34, tiltOpen: 0.88, yOff: 0.02, tier: 0.35 },
        { count: 10, len: 1.32, width: 0.52, tiltBase: 0.56, tiltOpen: 1.18, yOff: -0.05, tier: 0.70 },
        { count: 12, len: 1.48, width: 0.56, tiltBase: 0.82, tiltOpen: 1.42, yOff: -0.14, tier: 1.0 }
      ];

      const U_SEG = 14, V_SEG = 10;

      function pushVert(x, y, z, nx, ny, nz, tier, u, v, ang, baseTilt, openTilt, yOff, hueShift) {
        verts.push(x, y, z, nx, ny, nz, tier, u, v, ang, baseTilt, openTilt, yOff, hueShift);
      }

      tiers.forEach((tr, ti) => {
        for (let p = 0; p < tr.count; p++) {
          const ang = (p / tr.count) * TAU + ti * 0.31 + (rng() - 0.5) * 0.06;
          const hueShift = (rng() - 0.5) * 0.12;
          const grid = [];
          for (let iu = 0; iu <= U_SEG; iu++) {
            const u = iu / U_SEG;
            const row = [];
            for (let iv = 0; iv <= V_SEG; iv++) {
              const v = (iv / V_SEG) * 2 - 1;
              const widthProf = Math.sin(Math.pow(u, 0.72) * Math.PI) * (1 - 0.18 * u * u);
              const px = v * tr.width * widthProf;
              const cup = (1 - Math.cos(v * 1.15)) * 0.16 * (1 - u * 0.3) * tr.width;
              const arch = Math.sin(u * Math.PI * 0.86) * 0.18 - u * u * 0.12;
              const py = u * tr.len;
              const pz = cup + arch;
              // Rough petal normal pointing inward/upward
              const nx = -v * 0.45;
              const ny = -0.12;
              const nz = 0.92;
              row.push([px, py, pz, nx, ny, nz, u, v]);
            }
            grid.push(row);
          }

          for (let iu = 0; iu < U_SEG; iu++) {
            for (let iv = 0; iv < V_SEG; iv++) {
              const a = grid[iu][iv];
              const b = grid[iu + 1][iv];
              const c = grid[iu + 1][iv + 1];
              const d = grid[iu][iv + 1];
              const tris = [a, b, c, a, c, d];
              for (let k = 0; k < 6; k++) {
                const pt = tris[k];
                pushVert(pt[0], pt[1], pt[2], pt[3], pt[4], pt[5], tr.tier, pt[6], pt[7], ang, tr.tiltBase, tr.tiltOpen, tr.yOff, hueShift);
              }
            }
          }
        }
      });

      const arr = new Float32Array(verts);
      lotusCount = arr.length / 14;
      lotusBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, lotusBuf);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);

      // 3D Starfield + glowing core pollen
      const sd = new Float32Array(starCount * 5);
      for (let i = 0; i < starCount; i++) {
        const isCore = i < 160;
        if (isCore) {
          const r = 0.05 + Math.pow(rng(), 0.7) * 0.52;
          const th = rng() * TAU;
          const h = rng() * 0.42;
          sd.set([Math.cos(th) * r, h + 0.02, Math.sin(th) * r, rng(), 1.0], i * 5);
        } else {
          const r = 4.5 + rng() * 14;
          const th = rng() * TAU;
          const ph = Math.acos(2 * rng() - 1);
          sd.set([
            r * Math.sin(ph) * Math.cos(th),
            r * Math.cos(ph),
            r * Math.sin(ph) * Math.sin(th),
            rng(),
            0.0
          ], i * 5);
        }
      }
      starBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
      gl.bufferData(gl.ARRAY_BUFFER, sd, gl.STATIC_DRAW);

      bgBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      const VS = `
        precision mediump float;
        attribute vec3 aLocal;
        attribute vec3 aNrm;
        attribute vec4 aMeta;   // tier, u, v, ang
        attribute vec4 aBloom;  // tiltBase, tiltOpen, yOff, hueShift
        uniform mat4 uView, uProj;
        uniform float uT, uOpen;
        varying float vTier, vU, vV, vHue, vFresnel, vLit;
        void main() {
          float tier = aMeta.x, u = aMeta.y, v = aMeta.z, ang = aMeta.w;
          float breathe = sin(uT * 0.85 - tier * 1.1) * 0.055;
          float tilt = mix(aBloom.x, aBloom.y, clamp(uOpen + breathe, 0.0, 1.0));
          tilt += sin(uT * 0.65 + ang * 2.0 + u * 2.2) * 0.03 * u;

          // Tilt outward in local petal frame (rotate around X)
          float ct = cos(tilt), st = sin(tilt);
          vec3 p = aLocal;
          float py = p.y * ct - p.z * st;
          float pz = p.y * st + p.z * ct;
          vec3 n = aNrm;
          float ny = n.y * ct - n.z * st;
          float nz = n.y * st + n.z * ct;

          // Place petal radially around center axis Y
          float rBase = 0.08 + tier * 0.14;
          p = vec3(p.x, py + aBloom.z + sin(uT * 0.7) * 0.06, pz + rBase);
          float ca = cos(ang), sa = sin(ang);
          vec3 wp = vec3(p.x * ca + p.z * sa, p.y, -p.x * sa + p.z * ca);
          vec3 wn = normalize(vec3(n.x * ca + nz * sa, ny, -n.x * sa + nz * ca));

          vec4 vp = uView * vec4(wp, 1.0);
          vec3 V = normalize(-vp.xyz);
          vec3 vn = normalize((uView * vec4(wn, 0.0)).xyz);
          vFresnel = pow(1.0 - abs(dot(vn, V)), 2.2);
          vLit = 0.45 + 0.55 * max(dot(wn, normalize(vec3(0.4, 0.9, 0.5))), 0.0);
          vTier = tier; vU = u; vV = v; vHue = aBloom.w;
          gl_Position = uProj * vp;
        }`;

      const FS = `
        precision mediump float;
        varying float vTier, vU, vV, vHue, vFresnel, vLit;
        uniform float uT;
        void main() {
          vec3 innerCol = vec3(1.0, 0.84, 0.62);
          vec3 midCol = mix(vec3(0.95, 0.62, 0.82), vec3(0.72, 0.64, 1.0), vTier + vHue);
          vec3 tipCol = mix(vec3(0.98, 0.92, 1.0), vec3(0.84, 0.76, 1.0), vTier * 0.6);
          vec3 col = mix(innerCol, midCol, smoothstep(0.0, 0.45, vU));
          col = mix(col, tipCol, smoothstep(0.45, 0.96, vU));

          float edge = smoothstep(0.68, 1.0, abs(vV));
          float vein = 0.90 + 0.10 * cos(vV * 22.0);
          col *= vein * vLit;
          col += vec3(0.98, 0.88, 1.0) * (vFresnel * 0.58 + edge * 0.28);
          float alpha = mix(0.44, 0.18, vTier * 0.5) * (0.45 + 0.55 * smoothstep(0.0, 0.22, vU));
          alpha += vFresnel * 0.24 + edge * 0.18;
          alpha *= (0.94 + 0.06 * sin(uT * 1.1 + vU * 5.0));
          gl_FragColor = vec4(col * alpha, alpha);
        }`;

      const SVS = `
        precision mediump float;
        attribute vec3 aPos;
        attribute vec2 aS; // seed, isCore
        uniform mat4 uView, uProj;
        uniform float uT, uPx;
        varying float vA, vCore;
        void main() {
          vec3 p = aPos;
          float sd = aS.x, core = aS.y;
          if (core > 0.5) {
            float a = uT * (0.35 + sd * 0.4);
            p = vec3(p.x * cos(a) - p.z * sin(a), p.y + sin(uT * 1.2 + sd * 20.0) * 0.05, p.x * sin(a) + p.z * cos(a));
          } else {
            p.y += sin(uT * 0.12 + sd * 30.0) * 0.15;
          }
          vec4 vp = uView * vec4(p, 1.0);
          float d = max(1.0, -vp.z);
          gl_PointSize = clamp(uPx * (core > 0.5 ? 0.022 : 0.032) / d * (0.6 + sd * 0.8), 1.4, 24.0);
          vA = (0.35 + 0.65 * (0.5 + 0.5 * sin(uT * (1.2 + sd * 1.5) + sd * 40.0))) * (core > 0.5 ? 0.95 : 0.72);
          vCore = core;
          gl_Position = uProj * vp;
        }`;

      const SFS = `
        precision mediump float;
        varying float vA, vCore;
        void main() {
          vec2 d = gl_PointCoord * 2.0 - 1.0;
          float r2 = dot(d, d);
          if (r2 > 1.0) discard;
          float g = exp(-r2 * 3.2);
          vec3 c = vCore > 0.5 ? vec3(1.0, 0.88, 0.56) : mix(vec3(0.82, 0.84, 1.0), vec3(1.0, 0.86, 0.94), g);
          gl_FragColor = vec4(c * g * vA, g * vA);
        }`;

      const BVS = `precision mediump float; attribute vec2 aP; void main(){ gl_Position = vec4(aP, 0.0, 1.0); }`;
      const BFS = `
        precision mediump float;
        uniform vec2 uRes;
        void main() {
          vec2 uv = gl_FragCoord.xy / uRes;
          vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
          float r = length(p);
          vec3 c = mix(vec3(0.11, 0.06, 0.19), vec3(0.0, 0.0, 0.0), smoothstep(0.0, 0.88, r));
          gl_FragColor = vec4(c, 1.0);
        }`;

      prog = createProgram(gl, VS, FS);
      U = getUniforms(gl, prog, ['uView', 'uProj', 'uT', 'uOpen']);
      starProg = createProgram(gl, SVS, SFS);
      SU = getUniforms(gl, starProg, ['uView', 'uProj', 'uT', 'uPx']);
      bgProg = createProgram(gl, BVS, BFS);
      BU = getUniforms(gl, bgProg, ['uRes']);
    }

    function frame(now) {
      if (!running || !gl) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      T += dt;
      tilt.x = lerp(tilt.x, tilt.tx, 1 - Math.exp(-dt * 4));
      tilt.y = lerp(tilt.y, tilt.ty, 1 - Math.exp(-dt * 4));
      openCurrent = lerp(openCurrent, openTarget, 1 - Math.exp(-dt * 2.8));

      const yaw = T * 0.18 + tilt.x * 0.65;
      const pitch = 0.56 + tilt.y * 0.34;
      const fit = Math.max(1, 1.1 / asp);
      const dist = 4.25 * fit;
      const view = mmul(MT(0, -0.18, -dist), mmul(MRX(pitch), MRY(yaw)));
      const proj = persp(38 * Math.PI / 180, asp, 0.2, 45);
      const px = H / (2 * Math.tan(19 * Math.PI / 180));

      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Subtle indigo-black backdrop
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(bgProg);
      bindLayout(gl, bgProg, bgBuf, 8, [['aP', 2, 0]], 4);
      gl.uniform2f(BU.uRes, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Starfield & glowing golden core
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.useProgram(starProg);
      bindLayout(gl, starProg, starBuf, 20, [['aPos', 3, 0], ['aS', 2, 12]], 4);
      gl.uniformMatrix4fv(SU.uView, false, view);
      gl.uniformMatrix4fv(SU.uProj, false, proj);
      gl.uniform1f(SU.uT, T);
      gl.uniform1f(SU.uPx, px);
      gl.drawArrays(gl.POINTS, 0, starCount);

      // Translucent additive-silk lotus petals
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      bindLayout(gl, prog, lotusBuf, 56, [
        ['aLocal', 3, 0],
        ['aNrm', 3, 12],
        ['aMeta', 4, 24],
        ['aBloom', 4, 40]
      ], 4);
      gl.uniformMatrix4fv(U.uView, false, view);
      gl.uniformMatrix4fv(U.uProj, false, proj);
      gl.uniform1f(U.uT, T);
      gl.uniform1f(U.uOpen, openCurrent);
      gl.drawArrays(gl.TRIANGLES, 0, lotusCount);

      raf = requestAnimationFrame(frame);
    }

    function resize() {
      if (!gl) return;
      const dpr = getDpr();
      W = canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      H = canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
      asp = W / H;
    }

    function onMove(e) {
      tilt.tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      tilt.ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    }

    function onClick() {
      openTarget = openTarget > 0.55 ? 0.16 : 0.92;
      if (S.audio && S.audio.isEnabled()) {
        S.audio.playNote(openTarget > 0.55 ? 523.25 : 349.23, 2.8, 0.03);
      }
    }

    function onWheel(e) {
      openTarget = clamp(openTarget - e.deltaY * 0.0012, 0.08, 1.0);
    }

    return {
      start() {
        if (running) return;
        running = true;
        buildGeometry();
        resize();
        last = performance.now();
        window.addEventListener('pointermove', onMove, { passive: true });
        canvas.addEventListener('click', onClick);
        canvas.addEventListener('wheel', onWheel, { passive: true });
        raf = requestAnimationFrame(frame);
      },
      stop() {
        if (!running) return;
        running = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('click', onClick);
        canvas.removeEventListener('wheel', onWheel);
      },
      resize
    };
  };
})(window);
