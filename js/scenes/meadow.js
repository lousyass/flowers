/* Realm 4: Luminous Meadow — Interactive Glowing Nocturnal Flower Field (#meadow) */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const { getDpr, clamp, makeRng, isMobileLike } = S.utils;

  S.scenes.meadow = function createMeadowScene(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let W = 1, H = 1, dpr = 1;
    let raf = 0, running = false, last = 0, T = 0;

    const rng = makeRng(0x41a7e9);
    const mobile = isMobileLike();
    const pointer = { x: -9999, y: -9999, active: false };

    // Rich depth-sorted field of nocturnal luminous blossoms
    const flowers = [];
    const COUNT = mobile ? 75 : 118;
    const HUES = [285, 312, 336, 352, 245, 38]; // violet, orchid, rose, blush, periwinkle, warm gold
    for (let i = 0; i < COUNT; i++) {
      const z = Math.pow(rng(), 0.72); // 0 = distant horizon, 1 = foreground
      const hueBase = HUES[Math.floor(rng() * HUES.length)];
      flowers.push({
        x: rng(),
        z,
        yBase: 0.44 + z * 0.56,
        stemH: (0.08 + z * 0.25) * (0.72 + rng() * 0.56),
        petalCount: 5 + Math.floor(rng() * 3),
        headR: (6 + z * 18) * (0.7 + rng() * 0.55),
        hue: hueBase + (rng() - 0.5) * 18,
        phase: rng() * Math.PI * 2,
        speed: 0.65 + rng() * 0.65,
        lean: (rng() - 0.5) * 0.35,
        glow: 0,
        lastSpark: 0
      });
    }
    flowers.sort((a, b) => a.z - b.z);

    // Tall delicate nocturnal grass blades
    const grasses = [];
    const G_COUNT = mobile ? 110 : 190;
    for (let i = 0; i < G_COUNT; i++) {
      const z = Math.pow(rng(), 0.8);
      grasses.push({
        x: rng(),
        z,
        y: 0.46 + z * 0.56,
        h: (0.05 + z * 0.16) * (0.6 + rng() * 0.8),
        lean: (rng() - 0.5) * 0.25,
        phase: rng() * Math.PI * 2
      });
    }

    // Background stars above the horizon
    const stars = [];
    for (let i = 0; i < 85; i++) {
      stars.push({
        x: rng(),
        y: rng() * 0.52,
        r: 0.6 + rng() * 1.4,
        p: rng() * Math.PI * 2
      });
    }

    const ripples = [];
    const sparks = [];

    function spawnRipple(x, y, strength) {
      ripples.push({ x, y, r: 8, maxR: 220 + strength * 120, life: 1 });
      const sparkN = Math.round(10 + strength * 14);
      for (let i = 0; i < sparkN; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 24 + Math.random() * 78;
        sparks.push({
          x,
          y,
          vx: Math.cos(ang) * spd * 0.55,
          vy: -28 - Math.random() * 68 + Math.sin(ang) * spd * 0.25,
          r: 1.2 + Math.random() * 2.6,
          hue: HUES[Math.floor(Math.random() * HUES.length)],
          life: 0.8 + Math.random() * 1.1,
          maxLife: 1.6
        });
      }
    }

    function draw(dt) {
      T += dt;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);

      // Subtle indigo-plum night horizon glow
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#020106');
      sky.addColorStop(0.46, '#0d0719');
      sky.addColorStop(0.62, '#13081c');
      sky.addColorStop(1, '#020104');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Faint stars
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        const a = 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(T * 1.2 + st.p));
        ctx.fillStyle = `rgba(240, 232, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft horizon mist band
      const mist = ctx.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.52, W * 0.65);
      mist.addColorStop(0, 'rgba(130, 72, 162, 0.14)');
      mist.addColorStop(0.55, 'rgba(65, 34, 98, 0.08)');
      mist.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, W, H * 0.72);

      // Update ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += dt * 210;
        rp.life -= dt * 0.62;
        if (rp.life <= 0) ripples.splice(i, 1);
      }

      // Subtle grass silhouettes in the dark
      ctx.lineCap = 'round';
      for (let i = 0; i < grasses.length; i++) {
        const g = grasses[i];
        const gx = g.x * W;
        const gy = g.y * H;
        const gh = g.h * H;
        const sway = Math.sin(T * 0.9 + g.phase + g.x * 5.2) * (10 + g.z * 16);
        ctx.strokeStyle = `rgba(54, 78, 62, ${0.18 + g.z * 0.24})`;
        ctx.lineWidth = 0.8 + g.z * 1.4;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + sway * 0.4, gy - gh * 0.5, gx + sway + g.lean * 26, gy - gh);
        ctx.stroke();
      }

      // Draw blossoms
      ctx.save();
      for (let i = 0; i < flowers.length; i++) {
        const f = flowers[i];
        const baseX = f.x * W;
        const baseY = f.yBase * H;
        const stemPx = f.stemH * H;
        const wind = Math.sin(T * f.speed + f.phase + f.x * 6.5) * (10 + f.z * 18);
        const hx = baseX + wind + f.lean * stemPx * 0.4;
        const hy = baseY - stemPx;

        // Interactive proximity glow from pointer and expanding ripples
        let targetGlow = 0;
        if (pointer.active) {
          const d = Math.hypot(hx - pointer.x, hy - pointer.y);
          targetGlow = Math.max(targetGlow, clamp(1 - d / 195));
        }
        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const d = Math.hypot(hx - rp.x, hy - rp.y);
          const band = Math.exp(-Math.pow((d - rp.r) / 48, 2));
          targetGlow = Math.max(targetGlow, band * rp.life * 1.25);
        }
        f.glow += (targetGlow - f.glow) * (1 - Math.exp(-dt * (targetGlow > f.glow ? 10 : 2.2)));

        // Release pollen spark when suddenly illuminated
        if (f.glow > 0.55 && T - f.lastSpark > 0.45 && sparks.length < 180) {
          f.lastSpark = T;
          sparks.push({
            x: hx,
            y: hy,
            vx: (Math.random() - 0.5) * 28,
            vy: -22 - Math.random() * 44,
            r: 1.0 + Math.random() * 2.2,
            hue: f.hue,
            life: 0.9 + Math.random() * 0.8,
            maxLife: 1.6
          });
        }

        // Stem
        const stemLit = f.glow * 0.35;
        ctx.strokeStyle = `rgba(${Math.round(52 + stemLit * 110)}, ${Math.round(86 + stemLit * 95)}, ${Math.round(68 + stemLit * 70)}, ${0.22 + f.z * 0.30 + f.glow * 0.28})`;
        ctx.lineWidth = 0.8 + f.z * 1.5;
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.quadraticCurveTo(baseX + wind * 0.35, baseY - stemPx * 0.55, hx, hy);
        ctx.stroke();

        // Blossom aura (balanced so dense clusters stay luminous without clipping white)
        const scale = 1 + f.glow * 0.28;
        const rad = f.headR * scale;
        const lum = 0.18 + f.z * 0.20 + f.glow * 0.44;
        ctx.globalCompositeOperation = 'lighter';
        const aura = ctx.createRadialGradient(hx, hy, 0, hx, hy, rad * (2.0 + f.glow * 0.9));
        aura.addColorStop(0, `hsla(${f.hue}, 86%, 76%, ${clamp(lum * 0.36, 0, 0.55)})`);
        aura.addColorStop(0.45, `hsla(${f.hue}, 78%, 54%, ${clamp(lum * 0.13, 0, 0.28)})`);
        aura.addColorStop(1, `hsla(${f.hue}, 70%, 38%, 0)`);
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(hx, hy, rad * (2.0 + f.glow * 0.9), 0, Math.PI * 2);
        ctx.fill();

        // Translucent layered petals
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(wind * 0.015 + Math.sin(T * 0.7 + f.phase) * 0.12);
        const pAlpha = clamp(0.11 + f.z * 0.16 + f.glow * 0.30, 0, 0.62);
        ctx.fillStyle = `hsla(${f.hue}, 84%, ${68 + f.glow * 18}%, ${pAlpha})`;
        for (let p = 0; p < f.petalCount; p++) {
          const ang = (p / f.petalCount) * Math.PI * 2;
          ctx.save();
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.ellipse(0, -rad * 0.56, rad * 0.34, rad * 0.64, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        // Luminous core heart
        ctx.fillStyle = `hsla(${42 + f.glow * 12}, 98%, 90%, ${clamp(0.45 + f.glow * 0.55, 0, 1)})`;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1.4, rad * 0.22), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
      }

      // Draw expanding light ripples
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        ctx.strokeStyle = `rgba(248, 212, 238, ${rp.life * 0.24})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Floating glowing pollen sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 12 * dt; // gentle float deceleration
        s.vx *= Math.pow(0.55, dt);
        s.life -= dt;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        const a = clamp(s.life / s.maxLife);
        const sg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3.4);
        sg.addColorStop(0, `hsla(${s.hue}, 95%, 90%, ${a * 0.9})`);
        sg.addColorStop(1, `hsla(${s.hue}, 90%, 60%, 0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      draw(dt);
      raf = requestAnimationFrame(frame);
    }

    function resize() {
      dpr = getDpr();
      W = Math.max(1, window.innerWidth);
      H = Math.max(1, window.innerHeight);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function onMove(e) {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    }

    function onDown(e) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      spawnRipple(x, y, 1.0);
      if (S.audio && S.audio.isEnabled()) {
        S.audio.playNote(392 + Math.random() * 260, 2.2, 0.025);
      }
    }

    function onLeave() {
      pointer.active = false;
    }

    return {
      start() {
        if (running) return;
        running = true;
        resize();
        last = performance.now();
        canvas.addEventListener('pointermove', onMove, { passive: true });
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointerleave', onLeave);
        // Gentle opening pulse across the meadow
        setTimeout(() => { if (running) spawnRipple(W * 0.5, H * 0.65, 0.8); }, 350);
        raf = requestAnimationFrame(frame);
      },
      stop() {
        if (!running) return;
        running = false;
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointerleave', onLeave);
      },
      resize
    };
  };
})(window);
