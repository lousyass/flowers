/* Realm 8: THE GUARDIAN OF RELEASE [CLIMAX SCENE]
 * Unifies the high-fidelity WebGL Lily point-cloud, delicate hair filaments,
 * energetic point-lines (conn), bokeh dust field, and sacred protective halos
 * derived from Lilium (Lily-Raw.html), Lily Point-Lines (index.html.html), and lily.html.
 * Supports live smooth morphing across 3 Guardian forms: Celestial Aura, Sovereign Crimson, Lunar Veil.
 */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const {
    TAU, clamp, lerp, sstep, vnoise, hash2, makeRng, isMobileLike, getDpr,
    add, sub, mulv, dot, cross, vlen, nrm, mix3, tint, bez, bezV,
    createProgram, getUniforms, bindLayout, mmul, MT, MRX, MRY, persp
  } = S.utils;

  const FORMS = {
    celestial: {
      quote: 'The Celestial Guardian—watching over the quiet of what is yet to come.',
      // Background
      bgCore: [0.06, 0.08, 0.24],
      bgEdge: [0.008, 0.008, 0.025],
      bgGlow: [0.16, 0.12, 0.34],
      // Color tinting parameters in shader (transforms canonical botanical palette smoothly)
      modeWeights: [1.0, 0.0, 0.0], // [celestial, crimson, lunar]
      dustA: [0.76, 0.80, 1.0],
      dustB: [1.0, 0.90, 0.72],
      lineCol: [0.70, 0.76, 1.0],
      haloCol: [0.68, 0.74, 1.0],
      breathSpeed: 0.72,
      pulseAmp: 0.20,
      flowAmp: 0.030,
      dustSpeed: 0.042,
      orbitUp: 1.0,
      lineAlpha: 0.14,
      hairAlpha: 0.48
    },
    crimson: {
      quote: 'The Sovereign Guardian—fierce warmth, standing tall through the night.',
      bgCore: [0.22, 0.045, 0.11],
      bgEdge: [0.015, 0.006, 0.02],
      bgGlow: [0.12, 0.04, 0.02],
      modeWeights: [0.0, 1.0, 0.0],
      dustA: [1.0, 0.62, 0.72],
      dustB: [1.0, 0.80, 0.34],
      lineCol: [1.0, 0.58, 0.62],
      haloCol: [1.0, 0.44, 0.50],
      breathSpeed: 1.35,
      pulseAmp: 0.38,
      flowAmp: 0.046,
      dustSpeed: 0.068,
      orbitUp: 0.35,
      lineAlpha: 0.18,
      hairAlpha: 0.56
    },
    lunar: {
      quote: 'The Lunar Guardian—gentle, unhurried, holding space for you.',
      bgCore: [0.08, 0.12, 0.13],
      bgEdge: [0.008, 0.012, 0.018],
      bgGlow: [0.10, 0.09, 0.16],
      modeWeights: [0.0, 0.0, 1.0],
      dustA: [0.90, 0.96, 0.92],
      dustB: [0.84, 0.80, 1.0],
      lineCol: [0.82, 0.92, 0.88],
      haloCol: [0.76, 0.92, 0.86],
      breathSpeed: 0.54,
      pulseAmp: 0.16,
      flowAmp: 0.056,
      dustSpeed: 0.028,
      orbitUp: 0.15,
      lineAlpha: 0.12,
      hairAlpha: 0.44
    }
  };

  function lerpVec3(out, target, k) {
    out[0] += (target[0] - out[0]) * k;
    out[1] += (target[1] - out[1]) * k;
    out[2] += (target[2] - out[2]) * k;
  }

  S.scenes.guardian = function createGuardianScene(canvas, opts) {
    const loaderEl = opts && opts.loaderEl ? opts.loaderEl : null;
    const onQuoteChange = opts && opts.onQuoteChange ? opts.onQuoteChange : function () {};

    let gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    } catch (_) {}

    let built = false, building = false, running = false, raf = 0, last = 0, T = 0;
    let W = 1, H = 1, asp = 1;
    let introStart = 0;
    let dragEnergy = 0;
    let activeForm = 'celestial';

    // Smoothly morphed visual state
    const cur = {
      bgCore: FORMS.celestial.bgCore.slice(),
      bgEdge: FORMS.celestial.bgEdge.slice(),
      bgGlow: FORMS.celestial.bgGlow.slice(),
      modeWeights: FORMS.celestial.modeWeights.slice(),
      dustA: FORMS.celestial.dustA.slice(),
      dustB: FORMS.celestial.dustB.slice(),
      lineCol: FORMS.celestial.lineCol.slice(),
      haloCol: FORMS.celestial.haloCol.slice(),
      breathSpeed: FORMS.celestial.breathSpeed,
      pulseAmp: FORMS.celestial.pulseAmp,
      flowAmp: FORMS.celestial.flowAmp,
      dustSpeed: FORMS.celestial.dustSpeed,
      orbitUp: FORMS.celestial.orbitUp,
      lineAlpha: FORMS.celestial.lineAlpha,
      hairAlpha: FORMS.celestial.hairAlpha
    };

    // WebGL handles
    let prog, lineProg, dustProg, haloProg, bgProg;
    let U, LU, DU, HU, BU;
    let mainBuf, mainCount = 0;
    let hairBuf, hairCount = 0;
    let connBuf, connCount = 0;
    let dustBuf, dustCount = 1600;
    let haloBuf, haloRings = [];
    let bgBuf;

    // Interactive orbit camera
    const HOME = { yaw: 0.08, pitch: 0.05 };
    const cam = { yaw: HOME.yaw, pitch: HOME.pitch, px: 0, py: 0, zoom: 1.0, idle: 0 };
    const pointers = new Map();

    function buildGeometry() {
      if (!gl || built || building) return;
      building = true;

      const params = new URLSearchParams(window.location.search);
      const qParam = parseFloat(params.get('q'));
      const Q = !isNaN(qParam)
        ? clamp(qParam, 0.25, 1.5)
        : (isMobileLike() ? 0.26 : 0.46);
      const DENSITY = 68000 * Q;
      const dens = area => Math.max(180, Math.round(area * DENSITY));

      const rng = makeRng(0x1f2e3d4c);
      const rr = (a, b) => a + (b - a) * rng();
      const gauss = () => Math.sqrt(-2 * Math.log(rng() + 1e-9)) * Math.cos(TAU * rng());

      // Main dense surface cloud (stride 16 floats = 64 bytes)
      // [px,py,pz, nx,ny,nz, cfr,cfg,cfb, cbr,cbg,cbb, seed, kind, flut, ao]
      // kind: 0=petal, 1=stem/leaf/bud, 2=stamen/anther, 3=sparkle/spot
      class Cloud {
        constructor() { this.a = new Float32Array(1 << 21); this.n = 0; }
        add(p, n, cf, cb, seed, kind, flut, ao) {
          if ((this.n + 1) * 16 > this.a.length) {
            const b = new Float32Array(this.a.length * 2);
            b.set(this.a);
            this.a = b;
          }
          const o = this.n++ * 16, a = this.a;
          a[o] = p[0]; a[o + 1] = p[1]; a[o + 2] = p[2];
          a[o + 3] = n[0]; a[o + 4] = n[1]; a[o + 5] = n[2];
          a[o + 6] = cf[0]; a[o + 7] = cf[1]; a[o + 8] = cf[2];
          a[o + 9] = cb[0]; a[o + 10] = cb[1]; a[o + 11] = cb[2];
          a[o + 12] = seed; a[o + 13] = kind; a[o + 14] = flut; a[o + 15] = ao;
        }
      }

      // Line arrays for hair filaments & energetic conn lines (stride 11 floats = 44 bytes)
      // [px,py,pz, cr,cg,cb, vx,vy,vz, seed, tip]
      const HAIR = [];
      const CONN = [];
      const surfSamples = [];
      function putLine(arr, p, c, v, seed, tip) {
        arr.push(p[0], p[1], p[2], c[0], c[1], c[2], v[0], v[1], v[2], seed, tip);
      }

      function makeFrame(o, axis, xHint) {
        const Z = nrm(axis);
        let X = xHint ? sub(xHint, mulv(Z, dot(xHint, Z))) : cross([0, 1, 0], Z);
        if (vlen(X) < 1e-3) X = cross([1, 0, 0], Z);
        X = nrm(X);
        const Y = cross(Z, X);
        return {
          pt: p => [o[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], o[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], o[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]],
          dir: p => [X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]]
        };
      }

      function makeSheet(o) {
        const N = 180, R = new Float32Array(N + 1), Zs = new Float32Array(N + 1), Th = new Float32Array(N + 1);
        let r = o.r0 || 0, z = 0;
        for (let i = 0; i <= N; i++) {
          const th = o.th(i / N);
          R[i] = r; Zs[i] = z; Th[i] = th;
          r += Math.sin(th) * o.L / N;
          z += Math.cos(th) * o.L / N;
        }
        let mx = 1e-6;
        for (let i = 0; i <= 180; i++) mx = Math.max(mx, o.shape(i / 180));
        const shape = u => clamp(o.shape(clamp(u)) / mx);
        const half = u => o.halfW * shape(u);
        const ca = Math.cos(o.az), sa = Math.sin(o.az);
        const n1 = o.n1 || 0, n2 = o.n2 || 0;
        function spine(u) {
          const f = clamp(u) * N, i = Math.min(N - 1, f | 0), t = f - i;
          return [lerp(R[i], R[i + 1], t), lerp(Zs[i], Zs[i + 1], t), lerp(Th[i], Th[i + 1], t)];
        }
        function pos(u, v) {
          const [r0, z0, th] = spine(u), w = half(u);
          const nr = -Math.cos(th), nz = Math.sin(th);
          let h = w * o.cup(u) * v * v - o.rib * w * Math.exp(-v * v / 0.012);
          if (o.ruf) {
            const e = sstep(0.25, 0.95, Math.abs(v)) * sstep(0.1, 0.5, u);
            h += o.ruf * o.L * e * ((vnoise(u * o.rf + n1, v * 1.7 + n2) * 2 - 1) + 0.45 * (vnoise(u * o.rf * 2.3 + n2, v * 3.1 + n1) * 2 - 1));
          }
          const s = v * w, tw = o.tw * u, ct = Math.cos(tw), st = Math.sin(tw);
          const s2 = s * ct - h * st + o.bend * u * u * o.L, h2 = s * st + h * ct;
          const rad = r0 + nr * h2;
          return [ca * rad - sa * s2, sa * rad + ca * s2, z0 + nz * h2];
        }
        const innerN = u => { const th = spine(u)[2], nr = -Math.cos(th); return [nr * ca, nr * sa, Math.sin(th)]; };
        return { pos, innerN, shape, half };
      }

      function normalAt(Sh, u, v) {
        const du = 0.004, dv = 0.01;
        const a = Sh.pos(Math.max(0, u - du), v), b = Sh.pos(Math.min(1, u + du), v);
        const c = Sh.pos(u, Math.max(-1, v - dv)), d = Sh.pos(u, Math.min(1, v + dv));
        let n = nrm(cross(sub(b, a), sub(d, c)));
        if (dot(n, Sh.innerN(u)) < 0) n = mulv(n, -1);
        return n;
      }

      function scatterSheet(cl, fr, Sh, o, count, shade, sampleEvery) {
        let made = 0, tries = 0;
        const max = count * 55;
        while (made < count && tries++ < max) {
          const u = rng(), v = rng() * 2 - 1;
          if (rng() > Sh.shape(u)) continue;
          const P = Sh.pos(u, v), n = normalAt(Sh, u, v);
          const s = shade(u, v, u * o.L, v * Sh.half(u));
          const wp = fr.pt(s.lift ? add(P, mulv(n, s.lift)) : P);
          cl.add(wp, fr.dir(n), s.cf, s.cb, rng(), s.kind, s.flut, s.ao);
          if (sampleEvery && (made % sampleEvery === 0)) surfSamples.push(wp);
          made++;
        }
      }

      function tubePts(cl, curve, rad, count, color, kind, flut, sampleEvery) {
        for (let i = 0; i < count; i++) {
          const t = rng(), p = curve(t);
          const Tt = nrm(sub(curve(Math.min(1, t + 0.01)), curve(Math.max(0, t - 0.01))));
          const tmp = Math.abs(Tt[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
          const B1 = nrm(cross(Tt, tmp)), B2 = cross(Tt, B1), th = rng() * TAU;
          const n = add(mulv(B1, Math.cos(th)), mulv(B2, Math.sin(th)));
          const c = color(t, th);
          const wp = add(p, mulv(n, rad(t)));
          cl.add(wp, n, c, c, rng(), kind, flut, 1);
          if (sampleEvery && (i % sampleEvery === 0)) surfSamples.push(wp);
        }
      }

      const curveLen = c => {
        let l = 0, p = c(0);
        for (let i = 1; i <= 24; i++) { const q = c(i / 24); l += vlen(sub(q, p)); p = q; }
        return l;
      };

      // Canonical Stargazer botanical palette (matches Lily-Image.jpg / Lilium directly for Sovereign Crimson,
      // and morphs smoothly in the vertex shader into Celestial Aura & Lunar Veil!)
      const MAG = [0.78, 0.03, 0.30], ROSE = [0.96, 0.36, 0.58], DEEPM = [0.52, 0.0, 0.2];
      const THROAT = [0.80, 0.82, 0.25], CREAM = [0.98, 0.92, 0.60], WHITE = [1.0, 0.93, 0.95];
      const FADEA = [0.90, 0.78, 0.50], FADEB = [0.78, 0.50, 0.46];
      const SPOT = [0.28, 0.0, 0.09], BPINK = [0.86, 0.52, 0.64], BGREEN = [0.66, 0.74, 0.38];

      function spotVal(x, y, cell, s) {
        const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
        let best = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const cx = gx + i, cy = gy + j;
          if (hash2(cx + s, cy - s) > 0.64) continue;
          const px = (cx + 0.2 + 0.6 * hash2(cx * 3 + s, cy + 11)) * cell;
          const py = (cy + 0.2 + 0.6 * hash2(cx + 17, cy * 5 + s)) * cell;
          const rad = cell * (0.2 + 0.26 * hash2(cx + s * 2, cy * 7 + 3));
          const dx = (x - px) / rad, dy = (y - py) / (rad * 1.35);
          best = Math.max(best, sstep(1.0, 0.35, dx * dx + dy * dy));
        }
        return best;
      }

      function addFuzzAndHair(cl, fr, Sh, o, fuzzCount, hairCount, fade) {
        for (let i = 0; i < fuzzCount; i++) {
          const u = 0.04 + rng() * 0.92, side = rng() < 0.5 ? -1 : 1, v = side * (0.96 + rng() * 0.05);
          if (Sh.shape(u) < 0.08) continue;
          const P = Sh.pos(u, v), n = normalAt(Sh, u, clamp(v, -1, 1));
          const out = nrm(sub(Sh.pos(u, side * 1.08), Sh.pos(u, side * 0.92)));
          const p = add(P, add(mulv(out, rng() * 0.010 * o.L * (rng() < 0.15 ? 2.2 : 1)), mulv(n, rr(-0.004, 0.004) * o.L)));
          let c = tint(mix3(WHITE, ROSE, 0.35 + rng() * 0.5), rr(0.75, 1.0));
          if (fade) c = mix3(c, FADEA, fade * 0.8);
          cl.add(fr.pt(p), fr.dir(n), c, c, rng(), 0, 0.7, 1);
        }
        // Delicate filament hair lines (from Lily Point-Lines)
        for (let i = 0; i < hairCount; i++) {
          const u = 0.08 + 0.90 * Math.pow(rng(), 0.82), v = rng() < 0.5 ? -1 : 1;
          if (Sh.shape(u) < 0.10) continue;
          const P = Sh.pos(u, v), Qp = Sh.pos(Math.min(1.0, u + 0.03 * rr(-1, 2)), v * 1.25);
          let d = nrm(sub(Qp, P));
          d = nrm([d[0] + rr(-0.45, 0.45), d[1] + rr(-0.45, 0.45), d[2] + rr(-0.45, 0.45)]);
          const len = o.L * rr(0.025, 0.072) * (rng() < 0.1 ? 2.0 : 1);
          const Wp = fr.pt(P), V = mulv(fr.dir(d), len);
          const base = fade ? [0.95, 0.88, 0.65] : [0.97, 0.82, 0.88];
          const tip = [1.0, 0.96, 0.98];
          const sd = rng();
          putLine(HAIR, Wp, base, V, sd, 0);
          putLine(HAIR, Wp, tip, V, sd, 1);
        }
      }

      function addStamens(cl, fr, L, open) {
        const base = rng() * TAU, sc = L * (0.7 + 0.3 * open), spr = 0.4 + 0.6 * open;
        for (let i = 0; i < 7; i++) {
          const pist = i === 6, a = pist ? rng() * TAU : base + i * TAU / 6 + rr(-0.2, 0.2);
          const ca = Math.cos(a), sa = Math.sin(a), len = sc * (pist ? 1 : rr(0.88, 1.06));
          const P = pist ? [[0, 0.03], [0, 0.4], [0.06, 0.72], [0.14, 0.92]] : [[0, 0.03], [0.035, 0.32], [0.14, 0.60], [0.32, 0.72]];
          const loc = t => [ca * bez(P[0][0], P[1][0], P[2][0], P[3][0], t) * len * spr, sa * bez(P[0][0], P[1][0], P[2][0], P[3][0], t) * len * spr, bez(P[0][1], P[1][1], P[2][1], P[3][1], t) * len];
          const c0 = pist ? [0.62, 0.74, 0.34] : [0.84, 0.90, 0.58], c1 = pist ? [0.55, 0.68, 0.28] : [0.92, 0.88, 0.45];
          tubePts(cl, t => fr.pt(loc(t)), t => 0.0065 * L * (pist ? 1.4 : 1) * (1 - 0.2 * t), Math.round(520 * Q),
            t => tint(mix3(c0, c1, t), rr(0.85, 1.1)), 1, 0.25);
          const tip = loc(1), tan = nrm(sub(tip, loc(0.96)));
          if (pist) {
            for (let k = 0; k < Math.round(420 * Q); k++) {
              const g = nrm([gauss(), gauss(), gauss()]), rad = 0.032 * L * (1 + 0.22 * Math.cos(3 * Math.atan2(g[1], g[0])));
              cl.add(fr.pt(add(tip, mulv(g, rad))), fr.dir(g), tint([0.64, 0.72, 0.30], rr(0.85, 1.1)), [0.5, 0.6, 0.25], rng(), 2, 0.25, 1);
            }
            continue;
          }
          const A = nrm(add([-sa, ca, 0], mulv(tan, 0.35))), B1 = nrm(cross(A, tan)), B2 = cross(A, B1);
          const la = 0.085 * L, lr = 0.026 * L;
          for (let k = 0; k < Math.round(1200 * Q); k++) {
            const g = nrm([gauss(), gauss(), gauss()]);
            const pl = add(tip, add(mulv(A, g[0] * la), add(mulv(B1, g[1] * lr), mulv(B2, g[2] * lr))));
            const nl = nrm(add(mulv(A, g[0] / la), add(mulv(B1, g[1] / lr), mulv(B2, g[2] / lr))));
            const col = rng() < 0.45 ? [0.96, 0.52, 0.10] : mix3([0.30, 0.06, 0.02], [0.55, 0.14, 0.03], rng());
            cl.add(fr.pt(pl), fr.dir(nl), col, col, rng(), 2, 0.25, 1);
          }
          for (let k = 0; k < Math.round(150 * Q); k++) {
            const g = [gauss(), gauss(), gauss()], pl = add(tip, mulv(g, 0.045 * L));
            const col = mix3([1.0, 0.82, 0.25], [0.95, 0.55, 0.12], rng());
            cl.add(fr.pt(pl), fr.dir(nrm(g)), col, col, rng(), rng() < 0.3 ? 3 : 2, 0.6, 1);
          }
        }
      }

      function addLily(cl, c, axis, L, open, fade = 0) {
        const fr = makeFrame(c, axis), base = rng() * TAU;
        const cupTip = lerp(0.65, -0.12, open), cupBase = lerp(0.9, 0.32, sstep(0, 0.5, open));
        for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 3; i++) {
          const inner = ring === 1;
          const th0 = lerp(0.30, 0.72, open) + (inner ? -0.08 : 0.05) + rr(-0.05, 0.05);
          const th1 = lerp(-0.62, 0.62, Math.pow(open, 0.8)) + rr(-0.05, 0.05);
          const th2 = lerp(0, 1.05, Math.pow(open, 1.5)) * rr(0.85, 1.15) + fade * 0.45;
          const o = {
            L: L * rr(0.94, 1.04),
            halfW: L * (inner ? rr(0.205, 0.23) : rr(0.15, 0.17)) * lerp(1.18, 1, sstep(0, 0.35, open)) * (1 - 0.12 * fade),
            az: base + i * TAU / 3 + (inner ? TAU / 6 : 0) + rr(-0.08, 0.08),
            r0: 0.02 * L,
            th: u => th0 + th1 * u + th2 * u * u * u,
            shape: u => Math.pow(u, 0.6) * (1 - u),
            cup: u => lerp(cupBase, cupTip, sstep(0.25, 1, u)),
            rib: 0.10, ruf: (inner ? 0.028 : 0.018) * (0.3 + 0.7 * open) * (1 + 1.6 * fade),
            rf: rr(9, 13) * (1 + fade), n1: rr(0, 100), n2: rr(0, 100),
            tw: rr(-0.6, 0.6) * (0.4 + 0.6 * open), bend: rr(-0.08, 0.08)
          };
          const Sh = makeSheet(o), sd = (rng() * 1000) | 0, cell = 0.03 * o.L;
          scatterSheet(cl, fr, Sh, o, dens(o.L * 2 * o.halfW * 0.6), (u, v, ml, mw) => {
            const av = Math.abs(v), nz = vnoise(u * 5 + o.n1, v * 2.5 + o.n2);
            let col = mix3(MAG, ROSE, sstep(0.35, 0.95, av));
            col = mix3(col, DEEPM, 0.4 * (1 - sstep(0, 0.35, av)) * sstep(0.12, 0.4, u) * (1 - sstep(0.55, 0.95, u)));
            col = mix3(col, THROAT, clamp((1 - sstep(0, 0.30, u)) * (1 - sstep(0.08, 0.5, av)) * 1.1));
            col = mix3(col, CREAM, 0.55 * Math.exp(-av * av / 0.02) * (1 - sstep(0.12, 0.6, u)) * sstep(0, 0.05, u));
            col = mix3(col, WHITE, sstep(0.80, 1.0, av) * 0.8);
            col = mix3(col, WHITE, sstep(0.88, 1.0, u) * 0.30);
            if (fade > 0) col = tint(mix3(col, mix3(FADEA, FADEB, sstep(0.3, 1, av)), fade * 0.88), 1 - 0.12 * fade);
            const mask = sstep(0.06, 0.2, u) * (1 - sstep(0.5, 0.85, u)) * (1 - sstep(0.6, 0.98, av));
            const sp = mask > 0.01 ? spotVal(ml, mw, cell, sd) * mask : 0;
            col = mix3(col, SPOT, clamp(sp) * 0.95);
            const vein = 0.5 + 0.5 * Math.cos(v * 13 + 1.6 * vnoise(u * 3 + o.n1, v * 2));
            col = tint(col, 1 - (0.07 + 0.05 * sstep(0.1, 0.5, u)) * (1 - vein) * (1 - sstep(0.85, 1, av)));
            const gr = vnoise(ml / (0.012 * o.L) + sd, mw / (0.012 * o.L));
            col = tint(col, (0.86 + 0.28 * nz) * (0.9 + 0.2 * gr));
            const closed = 1 - open;
            let cb = mix3(BPINK, BGREEN, clamp((1 - sstep(0, 0.45, av)) * (0.5 + 0.45 * closed) * (1 - sstep(0.2, 0.7 + 0.3 * closed, u))));
            cb = mix3(cb, [0.95, 0.45, 0.62], closed * sstep(0.55, 1, u) * 0.6);
            cb = tint(mix3(cb, WHITE, sstep(0.8, 1, av) * 0.6), 0.9 + 0.2 * nz);
            if (fade > 0) cb = tint(mix3(cb, mix3(FADEA, FADEB, 0.5), fade * 0.8), 0.9);
            return {
              cf: col, cb,
              kind: (sp > 0.6 && rng() < 0.55) ? 3 : 0,
              lift: sp > 0.25 ? 0.007 * o.L * sp : 0,
              flut: Math.pow(u, 1.5),
              ao: 0.45 + 0.55 * sstep(0, 0.45, u)
            };
          }, 26);
          addFuzzAndHair(cl, fr, Sh, o, Math.round(o.L * 380 * Q), Math.round(280 * Q), fade);
        }
        if (open > 0.35 && fade < 0.5) addStamens(cl, fr, L, open);
      }

      function addBud(cl, baseP, axis, L, bend) {
        const fr = makeFrame(baseP, axis), Rmax = 0.14 * L;
        const prof = s => Rmax * Math.pow(Math.sin(Math.PI * Math.pow(clamp(s), 0.7)), 0.7) + 0.2 * Rmax * (1 - s);
        const n = dens(TAU * Rmax * L * 0.65);
        for (let i = 0; i < n; i++) {
          const s = rng(), th = rng() * TAU, tw = th + s * 0.9;
          const seam = Math.pow(Math.abs(Math.cos(3 * tw)), 0.4), rad = prof(s) * (0.9 + 0.1 * seam);
          const dr = (prof(s + 0.01) - prof(s - 0.01)) / (0.02 * L);
          const p = [rad * Math.cos(th) + bend * s * s * L, rad * Math.sin(th), s * L];
          const nl = nrm([Math.cos(th), Math.sin(th), -dr]);
          let c = mix3([0.26, 0.48, 0.14], [0.55, 0.70, 0.28], sstep(0, 0.5, s));
          c = mix3(c, [0.86, 0.30, 0.50], sstep(0.45, 0.95, s) * 0.75);
          c = tint(mix3(c, [0.85, 0.9, 0.6], (1 - seam) * 0.5), rr(0.88, 1.1));
          const wp = fr.pt(p);
          cl.add(wp, fr.dir(nl), c, c, rng(), 1, 0.1 * s, 0.6 + 0.4 * s);
          if (i % 34 === 0) surfSamples.push(wp);
        }
      }

      function addLeaf(cl, P, out, L, halfW) {
        const axis = nrm(add(mulv(out, 0.55), [0, 1, 0])), fr = makeFrame(P, axis, out);
        const o = {
          L, halfW, az: 0, r0: 0, th: u => 0.25 + 0.5 * u + 1.0 * u * u,
          shape: u => Math.pow(u, 0.45) * Math.pow(1 - u, 0.95),
          cup: () => 0.45, rib: 0.2, ruf: 0.006, rf: 5, n1: rr(0, 100), n2: rr(0, 100), tw: rr(-0.3, 0.3), bend: rr(-0.1, 0.1)
        };
        const Sh = makeSheet(o);
        scatterSheet(cl, fr, Sh, o, dens(L * 2 * halfW * 0.55), (u, v) => {
          const av = Math.abs(v), nz = vnoise(u * 4 + o.n1, v * 2 + o.n2);
          const vein = 1 - sstep(0, 0.09, Math.abs(Math.sin(v * Math.PI * 6)));
          let c = mix3([0.07, 0.22, 0.06], [0.20, 0.45, 0.13], clamp(u * 0.6 + nz * 0.4));
          c = mix3(c, [0.35, 0.58, 0.22], clamp(vein * 0.4 + (1 - sstep(0, 0.06, av)) * 0.5));
          const cb = mix3([0.30, 0.46, 0.22], [0.42, 0.58, 0.32], nz);
          return { cf: tint(c, rr(0.9, 1.1)), cb, kind: 1, flut: u * 0.5, ao: 0.7 + 0.3 * u };
        }, 48);
      }

      function organic(P, wob) {
        const ph = [rr(0, TAU), rr(0, TAU), rr(0, TAU), rr(0, TAU)];
        return t => {
          const p = bezV(P, t), e = Math.sin(Math.PI * t) * wob;
          return [
            p[0] + e * (0.6 * Math.sin(t * 5.1 + ph[0]) + 0.25 * Math.sin(t * 9.3 + ph[1])),
            p[1] + e * 0.25 * Math.sin(t * 4.3 + ph[2]),
            p[2] + e * (0.6 * Math.sin(t * 4.7 + ph[3]) + 0.25 * Math.sin(t * 8.9 + ph[0]))
          ];
        };
      }

      function addTube(cl, curve, r0, r1) {
        const len = curveLen(curve), bump = rr(0, TAU);
        const rad = t => lerp(r0, r1, t) * (1 + 0.07 * Math.sin(t * len * 9 + bump));
        tubePts(cl, curve, rad, dens(TAU * (r0 + r1) / 2 * len * 0.8), (t, th) => {
          const bl = sstep(0.6, 0.78, vnoise(t * len * 2.2 + bump, th * 0.9 + 3));
          let c = mix3([0.15, 0.35, 0.10], [0.34, 0.52, 0.20], clamp(0.3 * t + 0.55 * vnoise(t * len * 4, th * 1.5)));
          c = mix3(c, [0.40, 0.16, 0.16], bl * 0.55);
          return tint(c, 0.82 + 0.28 * Math.cos(th - 0.8));
        }, 1, 0.12, 42);
      }

      function addBranch(cl, from, to, axis, r0, r1) {
        const a = nrm(axis), d = sub(to, from), rise = clamp(d[1] * 0.45, 0.3, 1.6);
        const P = [from, add(from, [d[0] * 0.08, rise, d[2] * 0.08]), sub(to, mulv(a, 0.55)), to];
        addTube(cl, organic(P, 0.05), r0, r1);
      }

      // Build the towering Guardian Lily entity (derived from Lilium + Lily Point-Lines)
      const cl = new Cloud();
      const ROOT = [0.08, -3.4, 0.0];
      const ms = organic([ROOT, [-0.4, -2.2, 0.2], [0.35, -0.8, -0.2], [0.30, 0.95, -0.20]], 0.10);
      addTube(cl, ms, 0.026, 0.016);
      const leaves = [
        [0.44, [-1.0, 0.0, 0.3], 1.9], [0.47, [1.0, 0.0, 0.2], 1.8],
        [0.52, [1.0, 0.0, 0.2], 1.45], [0.58, [-1.0, 0.0, -0.2], 1.35],
        [0.66, [0.6, 0.0, -0.8], 1.25], [0.74, [-0.6, 0.0, -0.8], 1.15],
        [0.82, [1.0, 0.0, -0.5], 0.95], [0.88, [-1.0, 0.0, -0.3], 0.85]
      ];
      for (const [t, out, L] of leaves) addLeaf(cl, ms(t), nrm(out), L, rr(0.058, 0.072));
      const flowers = [
        { c: [0.42, 0.00, 0.45], a: [0.35, 0.12, 0.93], L: 1.30, open: 0.95, tj: 0.16 },
        { c: [-0.55, 0.85, 0.20], a: [-0.55, 0.40, 0.73], L: 1.20, open: 0.90, tj: 0.26 },
        { c: [-0.60, -0.75, 0.35], a: [-0.30, -0.05, 0.95], L: 1.10, open: 0.44, tj: 0.10 },
        { c: [0.30, 1.00, -0.20], a: [0.20, 0.95, 0.20], L: 0.95, open: 0.04, own: true },
        { c: [0.80, -1.00, 0.65], a: [0.25, -0.90, 0.30], L: 0.95, open: 0.75, fade: 1, tj: 0.20 }
      ];
      for (const f of flowers) {
        if (!f.own) addBranch(cl, ms(f.tj), f.c, f.a, 0.016, 0.012);
        addLily(cl, f.c, f.a, f.L, f.open, f.fade || 0);
      }
      const buds = [
        { b: [-1.15, 0.15, -0.25], a: [-0.80, 0.60, 0.00], L: 0.62, tj: 0.30, bend: -0.10 },
        { b: [1.10, 0.75, -0.30], a: [0.80, 0.50, 0.00], L: 0.58, tj: 0.34, bend: 0.12 },
        { b: [1.00, 1.30, -0.30], a: [0.45, 0.85, 0.00], L: 0.72, tj: 0.38, bend: 0.10 }
      ];
      for (const b of buds) {
        addBranch(cl, ms(b.tj), b.b, b.a, 0.013, 0.010);
        addBud(cl, b.b, b.a, b.L, b.bend);
      }

      // Energetic point-line web behind the guardian (derived from Lily Point-Lines `conn`)
      const bins = new Map(), bh = 0.028;
      for (let i = 0; i < surfSamples.length; i++) {
        const p = surfSamples[i], k = Math.floor(p[1] / bh);
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(i);
      }
      let madeConn = 0, guard = 0;
      const targetConn = Math.round(isMobileLike() ? 1800 : 3800);
      while (madeConn < targetConn && guard++ < 140000 && surfSamples.length > 10) {
        const a = surfSamples[(rng() * surfSamples.length) | 0];
        const row = bins.get(Math.floor(a[1] / bh) + ((rng() * 3) | 0) - 1);
        if (!row) continue;
        const b = surfSamples[row[(rng() * row.length) | 0]];
        const dx = Math.abs(a[0] - b[0]);
        if (dx < 0.25 || dx > 1.35) continue;
        const z = Math.min(a[2], b[2]) - rr(0.22, 0.55);
        const g = rr(0.32, 0.92);
        const col = [g, g * 0.96, g];
        const sd = rng();
        putLine(CONN, [a[0], a[1], z], col, [0, 0, 0], sd, 0);
        putLine(CONN, [b[0], b[1], z], col, [0, 0, 0], sd, 0);
        madeConn++;
      }

      // Sacred protective halos (3 delicate concentric tilted rings around the Guardian)
      const haloVerts = [];
      haloRings = [];
      const rings = [
        { r: 2.05, tiltX: 0.18, tiltZ: 0.08, y: 0.18, z: -0.9, segs: 160, ringId: 0 },
        { r: 2.52, tiltX: -0.26, tiltZ: -0.14, y: 0.18, z: -1.1, segs: 180, ringId: 1 },
        { r: 1.56, tiltX: 0.42, tiltZ: -0.24, y: 0.25, z: -0.6, segs: 128, ringId: 2 }
      ];
      rings.forEach(rg => {
        const offset = haloVerts.length / 5;
        for (let i = 0; i <= rg.segs; i++) {
          const ang = (i / rg.segs) * TAU;
          let x = Math.cos(ang) * rg.r;
          let y = Math.sin(ang) * rg.r;
          let z = 0;
          const y1 = y * Math.cos(rg.tiltX) - z * Math.sin(rg.tiltX);
          const z1 = y * Math.sin(rg.tiltX) + z * Math.cos(rg.tiltX);
          const x2 = x * Math.cos(rg.tiltZ) - y1 * Math.sin(rg.tiltZ);
          const y2 = x * Math.sin(rg.tiltZ) + y1 * Math.cos(rg.tiltZ);
          haloVerts.push(x2, y2 + rg.y, z1 + rg.z, ang / TAU, rg.ringId);
        }
        haloRings.push({ offset, count: rg.segs + 1 });
      });

      // Upload GPU buffers
      mainCount = cl.n;
      mainBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, mainBuf);
      gl.bufferData(gl.ARRAY_BUFFER, cl.a.subarray(0, cl.n * 16), gl.STATIC_DRAW);

      hairCount = HAIR.length / 11;
      hairBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, hairBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(HAIR), gl.STATIC_DRAW);

      connCount = CONN.length / 11;
      connBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, connBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(CONN), gl.STATIC_DRAW);

      dustCount = isMobileLike() ? 950 : 1700;
      const dd = new Float32Array(dustCount * 5);
      for (let i = 0; i < dustCount; i++) dd.set([rr(-3.4, 3.4), rr(-2.9, 2.9), rr(-2.7, 2.7), rng(), rng()], i * 5);
      dustBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dd, gl.STATIC_DRAW);

      haloBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, haloBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(haloVerts), gl.STATIC_DRAW);

      bgBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      // Shaders — canonical Lilium lighting + live 3-Form palette morphing + organic flow()
      const VS = `
        attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aCf; attribute vec3 aCb; attribute vec4 aM;
        uniform mat4 uView, uProj;
        uniform vec3 uCam, uFormW;
        uniform float uT, uPx, uIntro, uFlowAmp, uPulseAmp, uBreathSpd, uDragE;
        varying vec3 vCol;
        float h11(float n){ return fract(sin(n*127.1+3.7)*43758.5453); }
        vec3 flow(vec3 p, float t){
          return vec3(
            sin(p.y*1.9 + t*0.55) + 0.6*sin(p.z*3.1 + p.x*1.3 + t*0.37),
            sin(p.x*2.2 + t*0.47 + 1.7) + 0.6*sin(p.z*2.7 - t*0.41 + p.y*0.9),
            sin(p.x*2.9 + p.y*1.1 + t*0.43) + 0.6*sin(p.y*2.5 - t*0.52));
        }
        vec3 remapPalette(vec3 c, float kind) {
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          // Form 1: Celestial Aura — deep cosmic indigo, starlight lavender, luminous pearl-white, golden filaments
          vec3 cel = c;
          if (kind < 0.5) {
            cel = mix(vec3(0.16, 0.22, 0.66), vec3(0.84, 0.80, 1.0), smoothstep(0.12, 0.72, lum));
            cel = mix(cel, vec3(0.98, 0.96, 1.0), smoothstep(0.68, 0.98, lum) * 0.82);
          } else if (kind < 1.5) {
            cel = mix(vec3(0.08, 0.14, 0.26), vec3(0.32, 0.44, 0.72), lum);
          } else {
            cel = mix(vec3(0.98, 0.78, 0.34), vec3(1.0, 0.94, 0.76), smoothstep(0.2, 0.85, lum));
          }

          // Form 2: Sovereign Crimson — rich ruby, deep wine, coral pink & blazing amber embers
          vec3 crim = c * (1.0 + uDragE * 0.26 * (kind > 1.5 ? 1.4 : 0.45));

          // Form 3: Lunar Veil — moonlit alabaster, ethereal jade stems, ghostly violet-cream highlights
          vec3 lun = c;
          if (kind < 0.5) {
            lun = mix(vec3(0.56, 0.54, 0.66), vec3(0.96, 0.95, 0.92), smoothstep(0.10, 0.70, lum));
            lun += vec3(0.08, 0.10, 0.16) * (1.0 - lum) * 0.55;
          } else if (kind < 1.5) {
            lun = mix(vec3(0.12, 0.28, 0.22), vec3(0.46, 0.68, 0.56), lum);
          } else {
            lun = mix(vec3(0.76, 0.84, 0.70), vec3(1.0, 0.98, 0.90), smoothstep(0.2, 0.9, lum));
          }
          return cel * uFormW.x + crim * uFormW.y + lun * uFormW.z;
        }
        void main(){
          float seed=aM.x, kind=aM.y, flut=aM.z, ao=aM.w;
          vec3 n=normalize(aNrm+vec3(0.0,0.0,1e-4));
          vec3 p=aPos;
          float hgt=clamp((aPos.y+3.2)/5.2,0.0,1.0), sw=hgt*hgt;
          float bt = uT * uBreathSpd;
          p.x+=sw*(0.060*sin(bt*0.72+aPos.y*0.9)+0.020*sin(bt*1.8+aPos.x*2.0+aPos.z));
          p.z+=sw*0.045*sin(bt*0.58+aPos.y*0.7+1.3);
          p+=uFlowAmp * 0.42 * flow(p, bt);
          float fl=sin(bt*1.15+aPos.x*2.3+aPos.y*1.7+aPos.z*1.1)+0.6*sin(bt*2.1-aPos.x*3.1+aPos.y*2.7);
          p+=n*flut*0.028*fl;
          p+=0.0018*vec3(sin(uT*2.3+seed*90.0),cos(uT*2.9+seed*70.0),sin(uT*1.7+seed*50.0));

          // Rebirth bloom emergence (unfurls from the roots upward & gathers from luminous scatter)
          float k=clamp(uIntro*2.05-seed*0.62-hgt*0.42,0.0,1.0);
          float e=1.0-pow(1.0-k,3.0);
          vec3 sc=vec3(h11(seed*13.1),h11(seed*7.7),h11(seed*3.3))-0.5;
          vec3 rootOrigin = vec3(0.08, -3.3, 0.0) + sc * 5.2;
          p=mix(mix(p+sc*6.8, rootOrigin, uFormW.z * 0.55), p, e);

          vec3 V=normalize(uCam-p);
          float fc=dot(n,V);
          vec3 baseRaw=fc>=0.0?aCf:aCb;
          vec3 base=remapPalette(baseRaw, kind);
          vec3 N=fc>=0.0?n:-n;
          vec3 L1=normalize(vec3(-0.45,0.65,0.62));
          vec3 L2=normalize(vec3(0.70,0.15,-0.55));
          float d1=dot(N,L1);
          float wrap=clamp((d1+0.35)/1.35,0.0,1.0);
          float heartbeat = 1.0 + uPulseAmp * (0.5 + 0.5 * sin(bt * 2.2) * (0.7 + 0.3 * sin(bt * 4.4)));
          vec3 rimTint = vec3(0.76,0.80,1.0)*uFormW.x + vec3(1.0,0.52,0.62)*uFormW.y + vec3(0.84,0.96,0.90)*uFormW.z;
          vec3 sssTint = vec3(0.60,0.62,1.0)*uFormW.x + vec3(1.0,0.45,0.50)*uFormW.y + vec3(0.76,0.90,0.88)*uFormW.z;

          vec3 col=base*(vec3(0.20,0.16,0.24)*(0.55+0.45*N.y)*ao + vec3(1.0,0.94,0.90)*wrap*mix(1.0,ao,0.7));
          col+=base*sssTint*max(0.0,-d1)*0.45*(kind<0.5?1.0:0.25);
          col+=base*vec3(0.55,0.36,0.64)*max(dot(N,L2),0.0)*0.34;
          col+=rimTint*pow(1.0-abs(fc),2.8)*0.28*(kind<1.5?1.0:0.45)*heartbeat;

          vec3 H=normalize(L1+V);
          float spec=pow(max(dot(N,H),0.0),kind>1.5?34.0:86.0);
          float amt=kind<0.5?0.08:kind<1.5?0.30:kind<2.5?0.85:1.15*(0.5+0.5*sin(uT*3.0+seed*50.0));
          col+=vec3(1.0,0.96,0.92)*spec*amt;
          col=col/(1.0+0.18*col);
          col=pow(col,vec3(0.9));
          col*=mix(1.08,0.68,smoothstep(5.4,8.6,length(uCam-p)));
          vCol=col;
          vec4 vp=uView*vec4(p,1.0);
          float sz=(kind>2.5?0.78:kind>1.5?0.95:1.0)*(0.85+0.3*h11(seed*5.5))*(0.35+0.65*e);
          gl_PointSize=max(1.7,uPx*sz*0.0112/max(0.5,-vp.z));
          gl_Position=uProj*vp;
        }`;
      const FS = `
        precision mediump float; varying vec3 vCol;
        void main(){
          vec2 d=gl_PointCoord*2.0-1.0;
          float r2=dot(d,d);
          if(r2>1.0) discard;
          gl_FragColor=vec4(vCol*(1.0-0.22*r2),1.0);
        }`;

      // Shared vertex shader for hair filaments & energetic conn point-lines
      const LVS = `
        attribute vec3 aPos, aCol, aVec; attribute vec2 aSF;
        uniform mat4 uView, uProj;
        uniform float uT, uHair, uAlpha, uIntro, uFlowAmp, uBreathSpd;
        uniform vec3 uLineCol;
        varying vec4 vC;
        vec3 flow(vec3 p, float t){
          return vec3(
            sin(p.y*1.9 + t*0.55) + 0.6*sin(p.z*3.1 + p.x*1.3 + t*0.37),
            sin(p.x*2.2 + t*0.47 + 1.7) + 0.6*sin(p.z*2.7 - t*0.41 + p.y*0.9),
            sin(p.x*2.9 + p.y*1.1 + t*0.43) + 0.6*sin(p.y*2.5 - t*0.52));
        }
        void main(){
          float s=aSF.x, tip=aSF.y;
          float bt=uT*uBreathSpd;
          vec3 p=aPos;
          float hgt=clamp((aPos.y+3.2)/5.2,0.0,1.0), sw=hgt*hgt;
          p.x+=sw*0.060*sin(bt*0.72+aPos.y*0.9);
          p.z+=sw*0.045*sin(bt*0.58+aPos.y*0.7+1.3);
          p+=uFlowAmp*0.65*flow(p,bt);
          vec3 hv=aVec*uHair*(0.7+0.5*sin(bt*1.4+s*40.0));
          hv+=length(aVec)*0.4*vec3(sin(uT*2.1+s*61.0),cos(uT*1.7+s*47.0),sin(uT*1.3+s*29.0));
          p+=tip*hv;
          float e=smoothstep(0.35, 1.0, uIntro - s*0.25);
          vec3 col=mix(aCol, uLineCol, 0.72);
          vC=vec4(col, uAlpha*e*(1.0-0.45*tip));
          gl_Position=uProj*(uView*vec4(p,1.0));
        }`;
      const LFS = `precision mediump float; varying vec4 vC; void main(){ gl_FragColor=vC; }`;

      // Protective glowing halo rings
      const HVS = `
        attribute vec3 aPos; attribute vec2 aMeta; // u, ringId
        uniform mat4 uView, uProj;
        uniform float uT, uPulse, uIntro;
        uniform vec3 uHaloCol;
        varying vec4 vC;
        void main(){
          float u=aMeta.x, rid=aMeta.y;
          float spd=rid<0.5?0.12:rid<1.5?-0.08:0.18;
          float a=uT*spd;
          float ca=cos(a), sa=sin(a);
          vec3 p=aPos;
          p.xz = vec2(p.x*ca - p.z*sa, p.x*sa + p.z*ca);
          float pulse = 0.55 + 0.45*sin(u*6.28318*3.0 - uT*1.1 + rid*2.0);
          float alpha = (0.09 + 0.14*pulse)*uPulse*smoothstep(0.15,0.95,uIntro);
          vC = vec4(uHaloCol*(0.85+0.35*pulse), alpha);
          gl_Position = uProj*(uView*vec4(p,1.0));
        }`;
      const HFS = `precision mediump float; varying vec4 vC; void main(){ gl_FragColor=vC; }`;

      // Bokeh dust motes / ascending embers / celestial starfield
      const DVS = `
        attribute vec3 aPos; attribute vec2 aS;
        uniform mat4 uView, uProj;
        uniform float uT, uPx, uFocus, uDustSpd, uOrbitUp, uDragE;
        uniform vec3 uDustA, uDustB;
        varying float vA; varying vec3 vC;
        void main(){
          vec3 p=aPos; float sd=aS.x;
          p.y=mod(p.y+2.9+uT*(uDustSpd*(0.65+0.8*sd)),5.8)-2.9;
          float orb=uT*0.16*uOrbitUp*(0.4+sd);
          float co=cos(orb), so=sin(orb);
          p.xz=vec2(p.x*co - p.z*so, p.x*so + p.z*co);
          p.x+=0.14*sin(uT*0.32+sd*40.0+p.y);
          p.z+=0.14*cos(uT*0.28+sd*31.0+p.y*1.3);
          vec4 vp=uView*vec4(p,1.0);
          float depth=max(0.5,-vp.z), coc=abs(depth-uFocus);
          float size=0.0065+0.012*aS.y+coc*0.011;
          gl_PointSize=clamp(uPx*size/depth,1.5,64.0);
          vA=(0.24+0.50*aS.y+uDragE*0.22)/(1.0+coc*coc*0.8)*(0.6+0.4*sin(uT*1.3+sd*50.0));
          vC=mix(uDustA, uDustB, sd);
          gl_Position=uProj*vp;
        }`;
      const DFS = `
        precision mediump float; varying float vA; varying vec3 vC;
        void main(){
          float r=length(gl_PointCoord*2.0-1.0);
          float a=smoothstep(1.0,0.32,r)*vA;
          gl_FragColor=vec4(vC,a);
        }`;

      // Smooth nocturnal atmospheric backdrop
      const BVS = `attribute vec2 aP; void main(){ gl_Position=vec4(aP,0.0,1.0); }`;
      const BFS = `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif
        uniform vec2 uRes; uniform float uYaw;
        uniform vec3 uBgCore, uBgEdge, uBgGlow;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          vec2 uv=gl_FragCoord.xy/uRes;
          vec2 p=(uv-0.5)*vec2(uRes.x/uRes.y,1.0);
          p.x+=uYaw*0.12;
          float r=length(p-vec2(0.0,0.06));
          vec3 c=mix(uBgCore, uBgEdge, smoothstep(0.0,0.88,r));
          c+=uBgGlow*smoothstep(0.75,0.0,length(p-vec2(0.32,-0.42)));
          c*=1.0-0.38*smoothstep(0.5,1.25,length(uv-0.5)*1.4);
          c+=(h(gl_FragCoord.xy)-0.5)/180.0;
          gl_FragColor=vec4(c,1.0);
        }`;

      prog = createProgram(gl, VS, FS);
      U = getUniforms(gl, prog, ['uView', 'uProj', 'uCam', 'uT', 'uPx', 'uIntro', 'uFormW', 'uFlowAmp', 'uPulseAmp', 'uBreathSpd', 'uDragE']);
      lineProg = createProgram(gl, LVS, LFS);
      LU = getUniforms(gl, lineProg, ['uView', 'uProj', 'uT', 'uHair', 'uAlpha', 'uIntro', 'uFlowAmp', 'uBreathSpd', 'uLineCol']);
      haloProg = createProgram(gl, HVS, HFS);
      HU = getUniforms(gl, haloProg, ['uView', 'uProj', 'uT', 'uPulse', 'uIntro', 'uHaloCol']);
      dustProg = createProgram(gl, DVS, DFS);
      DU = getUniforms(gl, dustProg, ['uView', 'uProj', 'uT', 'uPx', 'uFocus', 'uDustSpd', 'uOrbitUp', 'uDragE', 'uDustA', 'uDustB']);
      bgProg = createProgram(gl, BVS, BFS);
      BU = getUniforms(gl, bgProg, ['uRes', 'uYaw', 'uBgCore', 'uBgEdge', 'uBgGlow']);

      built = true;
      building = false;
      introStart = performance.now();
      if (loaderEl) loaderEl.classList.add('is-hidden');
    }

    function setForm(name) {
      if (!FORMS[name]) return;
      activeForm = name;
      onQuoteChange(FORMS[name].quote, name);
      if (S.audio) S.audio.setMode(name);
    }

    function replayBloom() {
      introStart = performance.now();
      if (S.audio && S.audio.isEnabled()) {
        S.audio.triggerBloomChime();
      }
    }

    function frame(now) {
      if (!running || !gl || !built) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now; T += dt; cam.idle += dt;

      // Smoothly morph all form parameters
      const tgt = FORMS[activeForm];
      const mk = 1 - Math.exp(-dt * 2.8);
      lerpVec3(cur.bgCore, tgt.bgCore, mk);
      lerpVec3(cur.bgEdge, tgt.bgEdge, mk);
      lerpVec3(cur.bgGlow, tgt.bgGlow, mk);
      lerpVec3(cur.modeWeights, tgt.modeWeights, mk);
      lerpVec3(cur.dustA, tgt.dustA, mk);
      lerpVec3(cur.dustB, tgt.dustB, mk);
      lerpVec3(cur.lineCol, tgt.lineCol, mk);
      lerpVec3(cur.haloCol, tgt.haloCol, mk);
      cur.breathSpeed = lerp(cur.breathSpeed, tgt.breathSpeed, mk);
      cur.pulseAmp = lerp(cur.pulseAmp, tgt.pulseAmp, mk);
      cur.flowAmp = lerp(cur.flowAmp, tgt.flowAmp, mk);
      cur.dustSpeed = lerp(cur.dustSpeed, tgt.dustSpeed, mk);
      cur.orbitUp = lerp(cur.orbitUp, tgt.orbitUp, mk);
      cur.lineAlpha = lerp(cur.lineAlpha, tgt.lineAlpha, mk);
      cur.hairAlpha = lerp(cur.hairAlpha, tgt.hairAlpha, mk);

      dragEnergy *= Math.exp(-dt * 1.6);

      if (!pointers.size && cam.idle > 2.0) {
        const r = Math.exp(-dt * 0.35);
        cam.px *= r;
        cam.py *= r;
      }
      const ease = 1 - Math.exp(-dt * 3.8);
      cam.yaw += ((HOME.yaw + 0.65 * Math.tanh(cam.px)) - cam.yaw) * ease;
      cam.pitch += ((HOME.pitch + 0.24 * Math.tanh(cam.py)) - cam.pitch) * ease;
      const auto = sstep(2.4, 5.5, cam.idle);
      const yaw = cam.yaw + auto * 0.08 * Math.sin(T * 0.14);
      const pitch = cam.pitch + auto * 0.02 * Math.sin(T * 0.10);

      const TARGET = [0, -0.05, 0.05];
      const fit = Math.max(1, 1.05 / asp);
      const dist = 9.6 * fit * cam.zoom;
      const view = mmul(MT(0, 0, -dist), mmul(MRX(pitch), mmul(MRY(yaw), MT(-TARGET[0], -TARGET[1], -TARGET[2]))));
      const proj = persp(34 * Math.PI / 180, asp, 0.4, 42);
      const camPos = [
        TARGET[0] - dist * Math.sin(yaw) * Math.cos(pitch),
        TARGET[1] + dist * Math.sin(pitch),
        TARGET[2] + dist * Math.cos(yaw) * Math.cos(pitch)
      ];
      const px = H / (2 * Math.tan(17 * Math.PI / 180));
      const intro = clamp((now - introStart) / 3400);

      gl.viewport(0, 0, W, H);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 1) Atmospheric backdrop
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
      gl.useProgram(bgProg);
      bindLayout(gl, bgProg, bgBuf, 8, [['aP', 2, 0]], 6);
      gl.uniform2f(BU.uRes, W, H);
      gl.uniform1f(BU.uYaw, yaw);
      gl.uniform3fv(BU.uBgCore, cur.bgCore);
      gl.uniform3fv(BU.uBgEdge, cur.bgEdge);
      gl.uniform3fv(BU.uBgGlow, cur.bgGlow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 2) Protective sacred halo rings (additive behind the bouquet)
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
      gl.useProgram(haloProg);
      bindLayout(gl, haloProg, haloBuf, 20, [['aPos', 3, 0], ['aMeta', 2, 12]], 6);
      gl.uniformMatrix4fv(HU.uView, false, view);
      gl.uniformMatrix4fv(HU.uProj, false, proj);
      gl.uniform1f(HU.uT, T);
      gl.uniform1f(HU.uPulse, 0.8 + cur.pulseAmp * 0.9);
      gl.uniform1f(HU.uIntro, intro);
      gl.uniform3fv(HU.uHaloCol, cur.haloCol);
      for (let i = 0; i < haloRings.length; i++) {
        gl.drawArrays(gl.LINE_STRIP, haloRings[i].offset, haloRings[i].count);
      }

      // 3) Dense point-cloud Guardian Lily entity
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
      gl.useProgram(prog);
      bindLayout(gl, prog, mainBuf, 64, [['aPos', 3, 0], ['aNrm', 3, 12], ['aCf', 3, 24], ['aCb', 3, 36], ['aM', 4, 48]], 6);
      gl.uniformMatrix4fv(U.uView, false, view);
      gl.uniformMatrix4fv(U.uProj, false, proj);
      gl.uniform3fv(U.uCam, camPos);
      gl.uniform3fv(U.uFormW, cur.modeWeights);
      gl.uniform1f(U.uT, T);
      gl.uniform1f(U.uPx, px);
      gl.uniform1f(U.uIntro, intro);
      gl.uniform1f(U.uFlowAmp, cur.flowAmp);
      gl.uniform1f(U.uPulseAmp, cur.pulseAmp);
      gl.uniform1f(U.uBreathSpd, cur.breathSpeed);
      gl.uniform1f(U.uDragE, dragEnergy);
      gl.drawArrays(gl.POINTS, 0, mainCount);

      // 4) Energetic point-lines (conn) & delicate petal hair filaments
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.useProgram(lineProg);
      gl.uniformMatrix4fv(LU.uView, false, view);
      gl.uniformMatrix4fv(LU.uProj, false, proj);
      gl.uniform1f(LU.uT, T);
      gl.uniform1f(LU.uIntro, intro);
      gl.uniform1f(LU.uFlowAmp, cur.flowAmp);
      gl.uniform1f(LU.uBreathSpd, cur.breathSpeed);
      gl.uniform3fv(LU.uLineCol, cur.lineCol);

      gl.uniform1f(LU.uHair, 0.0);
      gl.uniform1f(LU.uAlpha, cur.lineAlpha);
      bindLayout(gl, lineProg, connBuf, 44, [['aPos', 3, 0], ['aCol', 3, 12], ['aVec', 3, 24], ['aSF', 2, 36]], 6);
      gl.drawArrays(gl.LINES, 0, connCount);

      gl.uniform1f(LU.uHair, 1.0 + 0.45 * Math.sin(T * 0.55));
      gl.uniform1f(LU.uAlpha, cur.hairAlpha);
      bindLayout(gl, lineProg, hairBuf, 44, [['aPos', 3, 0], ['aCol', 3, 12], ['aVec', 3, 24], ['aSF', 2, 36]], 6);
      gl.drawArrays(gl.LINES, 0, hairCount);

      // 5) Bokeh dust motes / ascending embers / celestial starfield
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE); gl.depthMask(false);
      gl.useProgram(dustProg);
      bindLayout(gl, dustProg, dustBuf, 20, [['aPos', 3, 0], ['aS', 2, 12]], 6);
      gl.uniformMatrix4fv(DU.uView, false, view);
      gl.uniformMatrix4fv(DU.uProj, false, proj);
      gl.uniform1f(DU.uT, T);
      gl.uniform1f(DU.uPx, px);
      gl.uniform1f(DU.uFocus, dist);
      gl.uniform1f(DU.uDustSpd, cur.dustSpeed);
      gl.uniform1f(DU.uOrbitUp, cur.orbitUp);
      gl.uniform1f(DU.uDragE, dragEnergy);
      gl.uniform3fv(DU.uDustA, cur.dustA);
      gl.uniform3fv(DU.uDustB, cur.dustB);
      gl.drawArrays(gl.POINTS, 0, dustCount);

      raf = requestAnimationFrame(frame);
    }

    function resize() {
      if (!gl) return;
      const dpr = getDpr();
      W = canvas.width = Math.max(1, Math.round(window.innerWidth * dpr));
      H = canvas.height = Math.max(1, Math.round(window.innerHeight * dpr));
      asp = W / H;
    }

    function onDown(e) {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      cam.idle = 0;
    }
    function onUp(e) { pointers.delete(e.pointerId); }
    function onMove(e) {
      const p = pointers.get(e.pointerId);
      if (!p || pointers.size !== 1) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      p[0] = e.clientX; p[1] = e.clientY;
      cam.idle = 0;
      cam.px = clamp(cam.px + dx * 0.0028, -2.0, 2.0);
      cam.py = clamp(cam.py + dy * 0.0020, -1.3, 1.3);
      dragEnergy = clamp(dragEnergy + Math.hypot(dx, dy) * 0.012, 0, 1.0);
    }
    function onWheel(e) {
      cam.zoom = clamp(cam.zoom + e.deltaY * 0.0005, 0.72, 1.38);
      cam.idle = 0;
    }
    function onDblClick() { replayBloom(); }

    return {
      start() {
        if (running) return;
        running = true;
        resize();
        if (!built && !building) {
          if (loaderEl) loaderEl.classList.remove('is-hidden');
          // Defer heavy procedural cloud synthesis by 1 frame so fade-in renders smoothly
          setTimeout(() => {
            if (!built) buildGeometry();
            if (running) {
              last = performance.now();
              raf = requestAnimationFrame(frame);
            }
          }, 40);
        } else {
          if (loaderEl) loaderEl.classList.add('is-hidden');
          last = performance.now();
          raf = requestAnimationFrame(frame);
        }
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onUp);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('wheel', onWheel, { passive: true });
        canvas.addEventListener('dblclick', onDblClick);
      },
      stop() {
        if (!running) return;
        running = false;
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('dblclick', onDblClick);
      },
      resize,
      setForm,
      replayBloom,
      prebuild() {
        if (!built && !building && gl) buildGeometry();
      },
      getForm() { return activeForm; }
    };
  };
})(window);
