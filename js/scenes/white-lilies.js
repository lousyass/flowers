/* Realm 6: Moonlit White Lilies — WebGL Point-Cloud Oriental White Lilies (#white-lilies) */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const {
    TAU, clamp, lerp, sstep, vnoise, hash2, makeRng, isMobileLike, getDpr,
    add, sub, mulv, dot, cross, vlen, nrm, mix3, tint, bez, bezV,
    createProgram, getUniforms, bindLayout, mmul, MT, MRX, MRY, persp
  } = S.utils;

  S.scenes.whiteLilies = function createWhiteLiliesScene(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    } catch (_) {}

    let built = false, running = false, raf = 0, last = 0, T = 0;
    let W = 1, H = 1, asp = 1;
    let prog, dprog, bprog, U, DU, BU;
    let mainBuf, dustBuf, bgBuf, mainCount = 0, dustCount = 900;

    const cam = { yaw: -0.06, pitch: 0.08, px: 0, py: 0, idle: 0 };
    const pointers = new Map();

    function buildScene() {
      if (!gl || built) return;
      built = true;

      const rng = makeRng(0x3a6f1d);
      const rr = (a, b) => a + (b - a) * rng();
      const gauss = () => Math.sqrt(-2 * Math.log(rng() + 1e-9)) * Math.cos(TAU * rng());
      const Q = isMobileLike() ? 0.30 : 0.48;
      const DENSITY = 68000 * Q;
      const dens = area => Math.max(180, Math.round(area * DENSITY));

      class Cloud {
        constructor() { this.a = new Float32Array(1 << 20); this.n = 0; }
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
        const N = 160, R = new Float32Array(N + 1), Zs = new Float32Array(N + 1), Th = new Float32Array(N + 1);
        let r = o.r0 || 0, z = 0;
        for (let i = 0; i <= N; i++) {
          const th = o.th(i / N);
          R[i] = r; Zs[i] = z; Th[i] = th;
          r += Math.sin(th) * o.L / N; z += Math.cos(th) * o.L / N;
        }
        let mx = 1e-6;
        for (let i = 0; i <= 160; i++) mx = Math.max(mx, o.shape(i / 160));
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
          let h = w * o.cup(u) * v * v - o.rib * w * Math.exp(-v * v / 0.014);
          if (o.ruf) {
            const e = sstep(0.25, 0.95, Math.abs(v)) * sstep(0.1, 0.5, u);
            h += o.ruf * o.L * e * (vnoise(u * o.rf + n1, v * 1.7 + n2) * 2 - 1);
          }
          const s = v * w, tw = o.tw * u, ct = Math.cos(tw), st = Math.sin(tw);
          const s2 = s * ct - h * st + o.bend * u * u * o.L, h2 = s * st + h * ct;
          const rad = r0 + nr * h2;
          return [ca * rad - sa * s2, sa * rad + ca * s2, z0 + nz * h2];
        }
        const innerN = u => { const th = spine(u)[2], nr = -Math.cos(th); return [nr * ca, nr * sa, Math.sin(th)]; };
        return { pos, innerN, shape, half };
      }

      function normalAt(S, u, v) {
        const du = 0.005, dv = 0.012;
        const a = S.pos(Math.max(0, u - du), v), b = S.pos(Math.min(1, u + du), v);
        const c = S.pos(u, Math.max(-1, v - dv)), d = S.pos(u, Math.min(1, v + dv));
        let n = nrm(cross(sub(b, a), sub(d, c)));
        if (dot(n, S.innerN(u)) < 0) n = mulv(n, -1);
        return n;
      }

      function scatterSheet(cl, fr, S, o, count, shade) {
        let made = 0, tries = 0;
        const max = count * 50;
        while (made < count && tries++ < max) {
          const u = rng(), v = rng() * 2 - 1;
          if (rng() > S.shape(u)) continue;
          const P = S.pos(u, v), n = normalAt(S, u, v);
          const s = shade(u, v);
          cl.add(fr.pt(P), fr.dir(n), s.cf, s.cb, rng(), s.kind, s.flut, s.ao);
          made++;
        }
      }

      function tubePts(cl, curve, rad, count, color, kind, flut) {
        for (let i = 0; i < count; i++) {
          const t = rng(), p = curve(t);
          const T = nrm(sub(curve(Math.min(1, t + 0.01)), curve(Math.max(0, t - 0.01))));
          const tmp = Math.abs(T[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
          const B1 = nrm(cross(T, tmp)), B2 = cross(T, B1), th = rng() * TAU;
          const n = add(mulv(B1, Math.cos(th)), mulv(B2, Math.sin(th)));
          const c = color(t, th);
          cl.add(add(p, mulv(n, rad(t))), n, c, c, rng(), kind, flut, 1);
        }
      }

      const PEARL = [0.96, 0.97, 0.99], SILVER = [0.80, 0.85, 0.94], IVORY = [0.98, 0.96, 0.90];
      const THROAT = [0.74, 0.84, 0.56], BBACK = [0.74, 0.80, 0.72];

      function addWhiteLily(cl, c, axis, L, open) {
        const fr = makeFrame(c, axis), base = rng() * TAU;
        const cupTip = lerp(0.6, -0.14, open), cupBase = lerp(0.88, 0.36, sstep(0, 0.5, open));
        for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 3; i++) {
          const inner = ring === 1;
          const o = {
            L: L * rr(0.95, 1.04),
            halfW: L * (inner ? rr(0.19, 0.22) : rr(0.15, 0.175)),
            az: base + i * TAU / 3 + (inner ? TAU / 6 : 0) + rr(-0.08, 0.08),
            r0: 0.02 * L,
            th: u => lerp(0.26, 0.62, open) + lerp(-0.4, 0.68, open) * u + lerp(0, 1.15, open) * u * u * u,
            shape: u => Math.pow(u, 0.58) * (1 - u),
            cup: u => lerp(cupBase, cupTip, sstep(0.25, 1, u)),
            rib: 0.10, ruf: inner ? 0.02 : 0.014, rf: rr(8, 12), n1: rr(0, 100), n2: rr(0, 100),
            tw: rr(-0.4, 0.4), bend: rr(-0.06, 0.06)
          };
          const Sh = makeSheet(o);
          scatterSheet(cl, fr, Sh, o, dens(o.L * 2 * o.halfW * 0.55), (u, v) => {
            const av = Math.abs(v), nz = vnoise(u * 5 + o.n1, v * 2.5 + o.n2);
            let col = mix3(SILVER, PEARL, sstep(0.12, 0.85, u) * 0.75 + 0.25 * sstep(0.4, 1.0, av));
            col = mix3(col, THROAT, clamp((1 - sstep(0, 0.34, u)) * (1 - sstep(0.08, 0.6, av)) * 0.92));
            col = mix3(col, IVORY, 0.35 * Math.exp(-av * av / 0.04) * (1 - sstep(0.1, 0.55, u)));
            col = tint(col, 0.88 + 0.20 * nz);
            let cb = mix3(BBACK, SILVER, sstep(0.18, 0.9, u));
            cb = tint(cb, 0.82 + 0.22 * nz);
            return { cf: col, cb, kind: (rng() < 0.04 ? 3 : 0), flut: Math.pow(u, 1.5), ao: 0.52 + 0.48 * sstep(0, 0.42, u) };
          });
        }
        // Golden-amber stamens glowing in the moonlight
        if (open > 0.3) {
          const sb = rng() * TAU, sc = L * 0.85, spr = 0.42 + 0.55 * open;
          for (let i = 0; i < 7; i++) {
            const pist = i === 6, a = pist ? rng() * TAU : sb + i * TAU / 6 + rr(-0.18, 0.18);
            const ca = Math.cos(a), sa = Math.sin(a), len = sc * (pist ? 1 : rr(0.88, 1.04));
            const P = pist ? [[0, 0.03], [0, 0.4], [0.05, 0.72], [0.12, 0.92]] : [[0, 0.03], [0.04, 0.32], [0.15, 0.6], [0.34, 0.72]];
            const loc = t => [ca * bez(P[0][0], P[1][0], P[2][0], P[3][0], t) * len * spr, sa * bez(P[0][0], P[1][0], P[2][0], P[3][0], t) * len * spr, bez(P[0][1], P[1][1], P[2][1], P[3][1], t) * len];
            tubePts(cl, t => fr.pt(loc(t)), t => 0.0065 * L * (pist ? 1.4 : 1), Math.round(360 * Q),
              t => tint(mix3([0.78, 0.88, 0.64], [0.98, 0.92, 0.66], t), rr(0.88, 1.08)), 1, 0.25);
            const tip = loc(1);
            if (!pist) {
              for (let k = 0; k < Math.round(700 * Q); k++) {
                const g = [gauss(), gauss(), gauss()];
                const pl = add(tip, [g[0] * 0.06 * L, g[1] * 0.025 * L, g[2] * 0.025 * L]);
                const col = rng() < 0.5 ? [1.0, 0.78, 0.28] : [0.85, 0.48, 0.12];
                cl.add(fr.pt(pl), fr.dir(nrm(g)), col, col, rng(), 2, 0.4, 1);
              }
            }
          }
        }
      }

      function addLeaf(cl, P, out, L, halfW) {
        const axis = nrm(add(mulv(out, 0.5), [0, 1, 0])), fr = makeFrame(P, axis, out);
        const o = { L, halfW, az: 0, r0: 0, th: u => 0.3 + 0.5 * u + 0.95 * u * u, shape: u => Math.pow(u, 0.45) * Math.pow(1 - u, 0.95), cup: () => 0.42, rib: 0.2, ruf: 0.005, rf: 4, n1: rr(0, 99), n2: rr(0, 99), tw: rr(-0.25, 0.25), bend: rr(-0.08, 0.08) };
        const Sh = makeSheet(o);
        scatterSheet(cl, fr, Sh, o, dens(L * 2 * halfW * 0.5), (u, v) => {
          const nz = vnoise(u * 4 + o.n1, v * 2 + o.n2);
          const c = mix3([0.09, 0.21, 0.18], [0.24, 0.44, 0.34], clamp(u * 0.6 + nz * 0.4));
          return { cf: c, cb: mix3(c, [0.42, 0.56, 0.48], 0.4), kind: 1, flut: u * 0.5, ao: 0.7 + 0.3 * u };
        });
      }

      function addBranch(cl, from, to, axis, r0, r1) {
        const a = nrm(axis), d = sub(to, from), rise = clamp(d[1] * 0.45, 0.3, 1.5);
        const P = [from, add(from, [d[0] * 0.1, rise, d[2] * 0.1]), sub(to, mulv(a, 0.5)), to];
        const curve = t => bezV(P, t);
        tubePts(cl, curve, t => lerp(r0, r1, t), Math.round(1600 * Q),
          (t, th) => tint(mix3([0.14, 0.28, 0.22], [0.34, 0.48, 0.38], t), 0.8 + 0.25 * Math.cos(th)), 1, 0.1);
        return curve;
      }

      const cl = new Cloud();
      const root = [0.0, -3.2, 0.0];
      const stems = [
        { c: [0.05, 0.48, 0.35], a: [0.12, 0.26, 0.96], L: 1.32, open: 0.94 },
        { c: [-0.88, -0.10, 0.12], a: [-0.52, 0.22, 0.82], L: 1.18, open: 0.86 },
        { c: [0.92, -0.25, -0.05], a: [0.58, 0.16, 0.79], L: 1.14, open: 0.72 },
        { c: [-0.42, 1.05, -0.35], a: [-0.24, 0.65, 0.72], L: 0.98, open: 0.35 }
      ];
      stems.forEach((f, idx) => {
        const curve = addBranch(cl, root, f.c, f.a, 0.024, 0.014);
        addWhiteLily(cl, f.c, f.a, f.L, f.open);
        if (idx < 3) {
          addLeaf(cl, curve(0.45), nrm([idx % 2 ? 1 : -1, 0.1, 0.3]), 1.35, 0.062);
          addLeaf(cl, curve(0.62), nrm([idx % 2 ? -1 : 1, 0.05, -0.3]), 1.15, 0.056);
        }
      });

      mainCount = cl.n;
      mainBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, mainBuf);
      gl.bufferData(gl.ARRAY_BUFFER, cl.a.subarray(0, cl.n * 16), gl.STATIC_DRAW);

      const dd = new Float32Array(dustCount * 5);
      for (let i = 0; i < dustCount; i++) dd.set([rr(-3.4, 3.4), rr(-2.8, 2.8), rr(-2.6, 2.6), rng(), rng()], i * 5);
      dustBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dd, gl.STATIC_DRAW);

      bgBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      const VS = `
        attribute vec3 aPos, aNrm, aCf, aCb; attribute vec4 aM;
        uniform mat4 uView, uProj; uniform vec3 uCam; uniform float uT, uPx;
        varying vec3 vCol;
        void main() {
          float seed=aM.x, kind=aM.y, flut=aM.z, ao=aM.w;
          vec3 n=normalize(aNrm+vec3(0.0,0.0,1e-4));
          vec3 p=aPos;
          float hgt=clamp((aPos.y+2.6)/4.8,0.0,1.0), sw=hgt*hgt;
          p.x+=sw*(0.065*sin(uT*0.58+aPos.y*0.8));
          p.z+=sw*0.045*sin(uT*0.46+aPos.y*0.65+1.1);
          p+=n*flut*0.025*sin(uT*1.05+aPos.x*2.2+aPos.y*1.6);
          vec3 V=normalize(uCam-p);
          float fc=dot(n,V);
          vec3 base=fc>=0.0?aCf:aCb;
          vec3 N=fc>=0.0?n:-n;
          vec3 L=normalize(vec3(-0.35,0.78,0.52));
          float d=dot(N,L);
          float wrap=clamp((d+0.42)/1.42,0.0,1.0);
          vec3 col=base*(vec3(0.14,0.18,0.28)*(0.55+0.45*N.y)*ao + vec3(0.92,0.96,1.0)*wrap*mix(1.0,ao,0.6));
          col+=vec3(0.76,0.88,1.0)*pow(1.0-abs(fc),2.6)*0.34;
          if(kind>1.5 && kind<2.5) col*=1.25;
          if(kind>2.5) col+=vec3(1.0,0.98,0.92)*(0.5+0.5*sin(uT*3.0+seed*50.0))*0.65;
          vCol=col/(1.0+0.16*col);
          vec4 vp=uView*vec4(p,1.0);
          gl_PointSize=max(1.6,uPx*0.0108/(-vp.z));
          gl_Position=uProj*vp;
        }`;
      const FS = `precision mediump float; varying vec3 vCol; void main(){ vec2 d=gl_PointCoord*2.0-1.0; float r2=dot(d,d); if(r2>1.0) discard; gl_FragColor=vec4(vCol*(1.0-0.2*r2),1.0); }`;
      const DVS = `attribute vec3 aPos; attribute vec2 aS; uniform mat4 uView, uProj; uniform float uT, uPx, uFocus; varying float vA; void main(){ vec3 p=aPos; float sd=aS.x; p.y=mod(p.y+2.8+uT*(0.025+0.04*sd),5.6)-2.8; p.x+=0.12*sin(uT*0.28+sd*35.0+p.y); vec4 vp=uView*vec4(p,1.0); float depth=max(0.5,-vp.z), coc=abs(depth-uFocus); gl_PointSize=clamp(uPx*(0.006+0.011*aS.y+coc*0.011)/depth,1.4,48.0); vA=(0.2+0.48*aS.y)/(1.0+coc*coc*0.75)*(0.6+0.4*sin(uT*1.1+sd*40.0)); gl_Position=uProj*vp; }`;
      const DFS = `precision mediump float; varying float vA; void main(){ float r=length(gl_PointCoord*2.0-1.0); gl_FragColor=vec4(vec3(0.84,0.92,1.0),smoothstep(1.0,0.3,r)*vA); }`;
      const BVS = `attribute vec2 aP; void main(){ gl_Position=vec4(aP,0.0,1.0); }`;
      const BFS = `precision mediump float; uniform vec2 uRes; void main(){ vec2 uv=gl_FragCoord.xy/uRes; vec2 p=(uv-0.5)*vec2(uRes.x/uRes.y,1.0); float r=length(p-vec2(-0.1,0.18)); vec3 c=mix(vec3(0.06,0.10,0.16),vec3(0.0,0.0,0.0),smoothstep(0.0,0.9,r)); gl_FragColor=vec4(c,1.0); }`;

      prog = createProgram(gl, VS, FS);
      U = getUniforms(gl, prog, ['uView', 'uProj', 'uCam', 'uT', 'uPx']);
      dprog = createProgram(gl, DVS, DFS);
      DU = getUniforms(gl, dprog, ['uView', 'uProj', 'uT', 'uPx', 'uFocus']);
      bprog = createProgram(gl, BVS, BFS);
      BU = getUniforms(gl, bprog, ['uRes']);
    }

    function frame(now) {
      if (!running || !gl) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now; T += dt; cam.idle += dt;
      if (!pointers.size && cam.idle > 1.5) {
        const r = Math.exp(-dt * 0.45); cam.px *= r; cam.py *= r;
      }
      const ease = 1 - Math.exp(-dt * 3.5);
      cam.yaw += ((-0.06 + 0.42 * Math.tanh(cam.px)) - cam.yaw) * ease;
      cam.pitch += ((0.08 + 0.16 * Math.tanh(cam.py)) - cam.pitch) * ease;
      const yaw = cam.yaw + 0.08 * Math.sin(T * 0.16);
      const pitch = cam.pitch + 0.02 * Math.sin(T * 0.11);
      const fit = Math.max(1, 1.05 / asp), dist = 7.2 * fit;
      const TARGET = [0, -0.22, 0];
      const view = mmul(MT(0, 0, -dist), mmul(MRX(pitch), mmul(MRY(yaw), MT(-TARGET[0], -TARGET[1], -TARGET[2]))));
      const proj = persp(35 * Math.PI / 180, asp, 0.4, 40);
      const camPos = [TARGET[0] - dist * Math.sin(yaw) * Math.cos(pitch), TARGET[1] + dist * Math.sin(pitch), TARGET[2] + dist * Math.cos(yaw) * Math.cos(pitch)];
      const px = H / (2 * Math.tan(17.5 * Math.PI / 180));

      gl.viewport(0, 0, W, H);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false);
      gl.useProgram(bprog);
      bindLayout(gl, bprog, bgBuf, 8, [['aP', 2, 0]], 6);
      gl.uniform2f(BU.uRes, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
      gl.useProgram(prog);
      bindLayout(gl, prog, mainBuf, 64, [['aPos', 3, 0], ['aNrm', 3, 12], ['aCf', 3, 24], ['aCb', 3, 36], ['aM', 4, 48]], 6);
      gl.uniformMatrix4fv(U.uView, false, view); gl.uniformMatrix4fv(U.uProj, false, proj);
      gl.uniform3fv(U.uCam, camPos); gl.uniform1f(U.uT, T); gl.uniform1f(U.uPx, px);
      gl.drawArrays(gl.POINTS, 0, mainCount);

      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE); gl.depthMask(false);
      gl.useProgram(dprog);
      bindLayout(gl, dprog, dustBuf, 20, [['aPos', 3, 0], ['aS', 2, 12]], 6);
      gl.uniformMatrix4fv(DU.uView, false, view); gl.uniformMatrix4fv(DU.uProj, false, proj);
      gl.uniform1f(DU.uT, T); gl.uniform1f(DU.uPx, px); gl.uniform1f(DU.uFocus, dist);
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

    function onDown(e) { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); cam.idle = 0; }
    function onUp(e) { pointers.delete(e.pointerId); }
    function onMove(e) {
      const p = pointers.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      p[0] = e.clientX; p[1] = e.clientY; cam.idle = 0;
      cam.px = clamp(cam.px + dx * 0.0028, -1.4, 1.4);
      cam.py = clamp(cam.py + dy * 0.002, -1.2, 1.2);
    }

    return {
      start() {
        if (running) return;
        running = true;
        buildScene();
        resize();
        last = performance.now();
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onUp);
        canvas.addEventListener('pointermove', onMove);
        raf = requestAnimationFrame(frame);
      },
      stop() {
        if (!running) return;
        running = false;
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('pointermove', onMove);
      },
      resize
    };
  };
})(window);
