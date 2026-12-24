/* Realm 7: Stargazer Lily Pond — Interactive Blush Water Lilies & Bioluminescent Ripples (#lily-pond) */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const { getDpr, makeRng } = S.utils;

  S.scenes.lilyPond = function createLilyPondScene(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let W = 1, H = 1, dpr = 1;
    let raf = 0, running = false, last = 0, T = 0;

    const rng = makeRng(0x9b54a2);
    const ripples = [];
    const sparks = [];

    // Reflected night sky stars in dark water
    const stars = [];
    for (let i = 0; i < 110; i++) {
      stars.push({
        x: rng(),
        y: rng(),
        r: 0.6 + rng() * 1.6,
        p: rng() * Math.PI * 2,
        warm: rng()
      });
    }

    // Floating lily pads & blush-pink water lilies
    const lilies = [
      { x: 0.50, y: 0.50, s: 1.18, hue: 334, rot: 0.4,  hasBloom: true,  padRot: 0.8 },
      { x: 0.30, y: 0.40, s: 0.90, hue: 342, rot: 1.2,  hasBloom: true,  padRot: 2.4 },
      { x: 0.72, y: 0.42, s: 0.96, hue: 326, rot: 2.1,  hasBloom: true,  padRot: 4.1 },
      { x: 0.24, y: 0.64, s: 0.82, hue: 338, rot: 0.7,  hasBloom: true,  padRot: 1.5 },
      { x: 0.76, y: 0.66, s: 0.88, hue: 346, rot: 1.9,  hasBloom: true,  padRot: 3.3 },
      { x: 0.42, y: 0.28, s: 0.72, hue: 330, rot: 2.7,  hasBloom: true,  padRot: 5.0 },
      { x: 0.60, y: 0.74, s: 0.76, hue: 340, rot: 0.2,  hasBloom: true,  padRot: 2.1 },
      { x: 0.16, y: 0.46, s: 0.64, hue: 335, rot: 0.0,  hasBloom: false, padRot: 0.3 },
      { x: 0.85, y: 0.52, s: 0.70, hue: 335, rot: 0.0,  hasBloom: false, padRot: 3.8 },
      { x: 0.58, y: 0.25, s: 0.62, hue: 335, rot: 0.0,  hasBloom: false, padRot: 1.9 },
      { x: 0.38, y: 0.78, s: 0.68, hue: 335, rot: 0.0,  hasBloom: false, padRot: 4.7 }
    ].map(l => ({ ...l, ph: rng() * Math.PI * 2, rockX: 0, rockY: 0, glow: 0 }));

    function spawnRipple(x, y) {
      ripples.push({ x, y, r: 6, maxR: Math.max(W, H) * 0.58, life: 1.0, phase: Math.random() * Math.PI * 2 });
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 26 + Math.random() * 68;
        sparks.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd * 0.72,
          r: 1.2 + Math.random() * 2.4,
          life: 0.8 + Math.random() * 1.1,
          maxLife: 1.9,
          hue: Math.random() < 0.6 ? 330 + Math.random() * 22 : 195 + Math.random() * 25
        });
      }
      if (S.audio && S.audio.isEnabled()) {
        S.audio.playNote(293.66 + Math.random() * 220, 3.0, 0.032);
      }
    }

    function drawLily(cx, cy, l) {
      const baseR = Math.min(W, H) * 0.068 * l.s;
      const swayX = Math.sin(T * 0.65 + l.ph) * 6 + l.rockX;
      const swayY = Math.cos(T * 0.52 + l.ph) * 4 + l.rockY;
      const x = cx + swayX;
      const y = cy + swayY;

      // Soft reflected glow on water beneath pad
      const waterGlow = ctx.createRadialGradient(x, y, baseR * 0.2, x, y, baseR * (1.85 + l.glow * 0.6));
      waterGlow.addColorStop(0, `hsla(${l.hue}, 80%, 72%, ${0.12 + l.glow * 0.24})`);
      waterGlow.addColorStop(0.55, `hsla(195, 65%, 45%, ${0.06 + l.glow * 0.1})`);
      waterGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = waterGlow;
      ctx.beginPath();
      ctx.arc(x, y, baseR * (1.85 + l.glow * 0.6), 0, Math.PI * 2);
      ctx.fill();

      // Dark emerald notched lily pad
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(l.padRot + Math.sin(T * 0.4 + l.ph) * 0.06 + l.rockX * 0.008);
      ctx.scale(1, 0.78);
      const padG = ctx.createRadialGradient(0, 0, baseR * 0.1, 0, 0, baseR * 1.15);
      padG.addColorStop(0, 'rgba(26, 62, 52, 0.92)');
      padG.addColorStop(0.7, 'rgba(12, 34, 30, 0.92)');
      padG.addColorStop(1, 'rgba(34, 78, 66, 0.78)');
      ctx.fillStyle = padG;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, baseR * 1.15, 0.24, Math.PI * 2 - 0.24);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = `rgba(116, 178, 152, ${0.16 + l.glow * 0.18})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Faint pad veins
      for (let k = 0; k < 8; k++) {
        const a = 0.55 + k * 0.66;
        ctx.strokeStyle = 'rgba(72, 128, 106, 0.14)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * baseR * 0.96, Math.sin(a) * baseR * 0.96);
        ctx.stroke();
      }
      ctx.restore();

      if (!l.hasBloom) return;

      // Multi-tiered blush-pink luminous water lily blossom
      ctx.save();
      ctx.translate(x, y - baseR * 0.08);
      ctx.rotate(l.rot + Math.sin(T * 0.3 + l.ph) * 0.08);
      ctx.scale(1, 0.84);
      const breathe = 1 + 0.04 * Math.sin(T * 1.0 + l.ph) + l.glow * 0.12;
      ctx.scale(breathe, breathe);

      ctx.globalCompositeOperation = 'lighter';
      const layers = [
        { n: 9,  len: baseR * 0.82, wid: baseR * 0.26, h: l.hue - 8, lit: 68, a: 0.44 + l.glow * 0.2 },
        { n: 8,  len: baseR * 0.64, wid: baseR * 0.22, h: l.hue,     lit: 78, a: 0.54 + l.glow * 0.22 },
        { n: 6,  len: baseR * 0.42, wid: baseR * 0.17, h: l.hue + 8, lit: 88, a: 0.66 + l.glow * 0.2 }
      ];
      layers.forEach((ly, li) => {
        for (let p = 0; p < ly.n; p++) {
          const ang = (p / ly.n) * Math.PI * 2 + li * 0.34;
          ctx.save();
          ctx.rotate(ang);
          const pg = ctx.createLinearGradient(0, 0, 0, -ly.len);
          pg.addColorStop(0, `hsla(${ly.h}, 88%, ${ly.lit}%, ${ly.a})`);
          pg.addColorStop(0.65, `hsla(${ly.h + 4}, 78%, ${ly.lit + 8}%, ${ly.a * 0.85})`);
          pg.addColorStop(1, `hsla(${ly.h + 10}, 90%, 96%, ${ly.a * 0.35})`);
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(ly.wid, -ly.len * 0.46, 0, -ly.len);
          ctx.quadraticCurveTo(-ly.wid, -ly.len * 0.46, 0, 0);
          ctx.fill();
          ctx.restore();
        }
      });

      // Warm golden-amber center glow
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, baseR * 0.26);
      core.addColorStop(0, 'rgba(255, 240, 186, 0.95)');
      core.addColorStop(0.45, 'rgba(255, 198, 96, 0.55)');
      core.addColorStop(1, 'rgba(255, 165, 65, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }

    function draw(dt) {
      T += dt;
      // Dark nocturnal water surface
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.48, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
      bg.addColorStop(0, '#07141d');
      bg.addColorStop(0.48, '#040a11');
      bg.addColorStop(1, '#000000');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Gently shimmering reflected starlight
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const rx = s.x * W + Math.sin(T * 1.1 + s.p + s.y * 8) * 3.5;
        const ry = s.y * H;
        const a = 0.16 + 0.42 * (0.5 + 0.5 * Math.sin(T * 1.6 + s.p));
        ctx.fillStyle = s.warm > 0.6
          ? `rgba(255, 232, 200, ${a})`
          : `rgba(206, 224, 255, ${a})`;
        ctx.beginPath();
        ctx.ellipse(rx, ry, s.r * 1.35, s.r * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update ripples & influence lilies
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += dt * 135;
        rp.life -= dt * 0.34;
        if (rp.life <= 0) ripples.splice(i, 1);
      }

      for (let i = 0; i < lilies.length; i++) {
        const l = lilies[i];
        const lx = l.x * W, ly = l.y * H;
        let rx = 0, ry = 0, g = 0;
        for (let r = 0; r < ripples.length; r++) {
          const rp = ripples[r];
          const dx = lx - rp.x, dy = ly - rp.y;
          const dist = Math.hypot(dx, dy) || 1;
          const wave = Math.exp(-Math.pow((dist - rp.r) / 42, 2)) * rp.life;
          rx += (dx / dist) * wave * 18;
          ry += (dy / dist) * wave * 12;
          g = Math.max(g, wave * 1.25);
        }
        l.rockX += (rx - l.rockX) * (1 - Math.exp(-dt * 8));
        l.rockY += (ry - l.rockY) * (1 - Math.exp(-dt * 8));
        l.glow += (g - l.glow) * (1 - Math.exp(-dt * 6));
      }

      // Draw concentric bioluminescent water ripples
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        for (let k = 0; k < 3; k++) {
          const rr = rp.r - k * 24;
          if (rr <= 2) continue;
          const a = rp.life * (0.34 - k * 0.09);
          if (a <= 0.01) continue;
          ctx.strokeStyle = k === 0
            ? `rgba(250, 210, 232, ${a})`
            : `rgba(154, 216, 240, ${a * 0.85})`;
          ctx.lineWidth = k === 0 ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rr, rr * 0.72, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Draw lily pads and floating blossoms
      for (let i = 0; i < lilies.length; i++) {
        drawLily(lilies[i].x * W, lilies[i].y * H, lilies[i]);
      }

      // Scattered bioluminescent water sparks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.pow(0.28, dt);
        sp.vy *= Math.pow(0.28, dt);
        sp.life -= dt;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        const a = Math.max(0, sp.life / sp.maxLife);
        const sg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.r * 3.8);
        sg.addColorStop(0, `hsla(${sp.hue}, 92%, 88%, ${a * 0.85})`);
        sg.addColorStop(1, `hsla(${sp.hue}, 85%, 60%, 0)`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * 3.8, 0, Math.PI * 2);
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

    function onDown(e) {
      const rect = canvas.getBoundingClientRect();
      spawnRipple(e.clientX - rect.left, e.clientY - rect.top);
    }

    return {
      start() {
        if (running) return;
        running = true;
        resize();
        last = performance.now();
        canvas.addEventListener('pointerdown', onDown);
        setTimeout(() => { if (running) spawnRipple(W * 0.5, H * 0.5); }, 400);
        raf = requestAnimationFrame(frame);
      },
      stop() {
        if (!running) return;
        running = false;
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
      },
      resize
    };
  };
})(window);
