/* Realms 1–3: Full-bleed MP4 video realms with strict offscreen pause & luminous canvas fallback */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const { getDpr, makeRng } = S.utils;

  function createFallbackPainter(canvas, kind) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const rng = makeRng(
      kind === 'jellyfish' ? 101
      : kind === 'butterflies' ? 202
      : kind === 'ember' ? 303
      : kind === 'golden-bloom' ? 404
      : 505
    );
    let W = 1, H = 1;

    const items = [];
    const count = (kind === 'ember' || kind === 'golden-bloom') ? 75 : kind === 'butterflies' ? 28 : 18;
    for (let i = 0; i < count; i++) {
      items.push({
        x: rng(),
        y: rng(),
        vx: (rng() - 0.5) * (kind === 'butterflies' ? 0.06 : 0.015),
        vy: (kind === 'ember' || kind === 'golden-bloom') ? -0.018 - rng() * 0.042 : -0.008 - rng() * 0.02,
        s: 0.4 + rng() * 1.1,
        p: rng() * Math.PI * 2,
        h: kind === 'jellyfish' ? 195 + rng() * 55
          : kind === 'butterflies' ? 210 + rng() * 105
          : kind === 'golden-bloom' ? 34 + rng() * 20
          : kind === 'currents' ? 185 + rng() * 55
          : 12 + rng() * 34
      });
    }

    function resize() {
      const dpr = getDpr();
      W = Math.max(1, window.innerWidth);
      H = Math.max(1, window.innerHeight);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw(T, dt) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (kind === 'jellyfish') {
        const bg = ctx.createRadialGradient(W * 0.5, H * 0.48, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
        bg.addColorStop(0, 'rgba(32, 92, 168, 0.24)');
        bg.addColorStop(0.55, 'rgba(18, 26, 64, 0.14)');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        items.forEach(j => {
          j.y += j.vy * dt;
          if (j.y < -0.18) { j.y = 1.18; j.x = 0.08 + rng() * 0.84; }
          const px = j.x * W + Math.sin(T * 0.55 + j.p) * 28;
          const py = j.y * H;
          const pulse = 1 + 0.14 * Math.sin(T * 1.9 + j.p);
          const r = 26 * j.s * pulse;

          const g = ctx.createRadialGradient(px, py, 0, px, py, r * 2.2);
          g.addColorStop(0, `hsla(${j.h}, 95%, 86%, 0.34)`);
          g.addColorStop(0.45, `hsla(${j.h}, 85%, 62%, 0.14)`);
          g.addColorStop(1, `hsla(${j.h}, 80%, 40%, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r * 2.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `hsla(${j.h + 15}, 90%, 82%, 0.22)`;
          ctx.lineWidth = 1.1;
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(px + k * r * 0.26, py + r * 0.15);
            ctx.bezierCurveTo(
              px + k * r * 0.35 + Math.sin(T * 2.2 + j.p + k) * 14, py + r * 1.1,
              px + k * r * 0.2 - Math.sin(T * 2.2 + j.p + k) * 16, py + r * 2.1,
              px + k * r * 0.3 + Math.sin(T * 1.6 + j.p + k) * 10, py + r * 3.0
            );
            ctx.stroke();
          }
        });
      } else if (kind === 'butterflies') {
        const bg = ctx.createRadialGradient(W * 0.5, H * 0.72, 10, W * 0.5, H * 0.55, Math.max(W, H) * 0.75);
        bg.addColorStop(0, 'rgba(138, 108, 224, 0.22)');
        bg.addColorStop(0.5, 'rgba(58, 72, 152, 0.12)');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        items.forEach(b => {
          b.x += b.vx * dt;
          b.y += (b.vy + Math.sin(T * 1.4 + b.p) * 0.015) * dt;
          if (b.x < -0.05) b.x = 1.05;
          if (b.x > 1.05) b.x = -0.05;
          if (b.y < -0.08) { b.y = 1.06; b.x = rng(); }
          const px = b.x * W;
          const py = b.y * H;
          const flap = 0.22 + 0.78 * Math.abs(Math.sin(T * 5.2 + b.p));
          const sz = 11 * b.s;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.sin(T + b.p) * 0.25);
          ctx.fillStyle = `hsla(${b.h}, 88%, 82%, 0.42)`;
          ctx.beginPath();
          ctx.ellipse(-sz * 0.55 * flap, -sz * 0.1, sz * 0.7 * flap, sz * 0.45, -0.4, 0, Math.PI * 2);
          ctx.ellipse(sz * 0.55 * flap, -sz * 0.1, sz * 0.7 * flap, sz * 0.45, 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      } else {
        const bg = ctx.createRadialGradient(W * 0.52, H * 0.52, 12, W * 0.52, H * 0.52, Math.max(W, H) * 0.72);
        bg.addColorStop(0, 'rgba(235, 146, 62, 0.28)');
        bg.addColorStop(0.32, 'rgba(182, 54, 24, 0.20)');
        bg.addColorStop(0.7, 'rgba(54, 12, 8, 0.12)');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        items.forEach(e => {
          e.y += e.vy * dt;
          e.x += Math.sin(T * 0.7 + e.p) * 0.012 * dt;
          if (e.y < -0.08) { e.y = 1.08; e.x = rng(); }
          const px = e.x * W;
          const py = e.y * H;
          const r = 4 + e.s * 16;
          const g = ctx.createRadialGradient(px, py, 0, px, py, r);
          g.addColorStop(0, `hsla(${e.h}, 95%, 78%, 0.48)`);
          g.addColorStop(0.45, `hsla(${e.h}, 90%, 52%, 0.16)`);
          g.addColorStop(1, `hsla(${e.h}, 85%, 30%, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.restore();
    }

    return { resize, draw };
  }

  function createVideoRealm(videoEl, fallbackCanvas, kind) {
    const painter = createFallbackPainter(fallbackCanvas, kind);
    let raf = 0, running = false, last = 0, T = 0;
    let videoReady = false;
    let videoLoaded = false;

    function attachSourceIfNeeded() {
      if (videoLoaded) return;
      const src = videoEl.getAttribute('data-src');
      if (!src) return;
      videoLoaded = true;
      videoEl.src = src;
      videoEl.load();
    }

    function stopLoop() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    function startLoop() {
      if (!running || raf || videoReady) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    videoEl.addEventListener('canplay', () => {
      videoReady = true;
      videoEl.classList.add('is-ready');
      if (running) videoEl.play().catch(() => {});
    });

    videoEl.addEventListener('playing', () => {
      videoReady = true;
      videoEl.classList.add('is-ready');
      stopLoop();
    });

    videoEl.addEventListener('error', () => {
      videoReady = false;
      videoEl.classList.remove('is-ready');
      startLoop();
    });

    function frame(now) {
      if (!running || (videoReady && !videoEl.paused)) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      T += dt;
      painter.draw(T, dt);
      raf = requestAnimationFrame(frame);
    }

    return {
      start() {
        if (running) return;
        running = true;
        painter.resize();
        attachSourceIfNeeded();
        videoEl.play().catch(() => {});
        if (!videoReady) startLoop();
      },
      stop() {
        if (!running) return;
        running = false;
        stopLoop();
        try {
          videoEl.pause();
        } catch (_) {}
      },
      preloadMetadata() {
        if (!videoLoaded) {
          videoEl.preload = 'metadata';
          attachSourceIfNeeded();
        }
      },
      resize() {
        painter.resize();
      }
    };
  }

  S.scenes.createVideoRealm = createVideoRealm;
})(window);
