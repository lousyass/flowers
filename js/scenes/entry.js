/* Stage 1: The Entry — Pure full-bleed Aurevon video with quiet warm poetic copy (#entry) */
(function (root) {
  'use strict';
  const S = root.Sanctuary;
  const { getDpr, makeRng } = S.utils;

  S.scenes.entry = function createEntryScene(videoEl, opts) {
    const onEnter = opts && opts.onEnter ? opts.onEnter : function () {};
    const fallbackCanvas = opts && opts.fallbackCanvas ? opts.fallbackCanvas : null;
    const ctx = fallbackCanvas ? fallbackCanvas.getContext('2d', { alpha: false }) : null;

    let W = 1, H = 1, dpr = 1;
    let raf = 0, running = false, last = 0, T = 0;
    let videoReady = false, videoLoaded = false;
    let opening = false;

    const rng = makeRng(0x52a19c);
    const motes = [];
    for (let i = 0; i < 65; i++) {
      motes.push({
        x: rng(),
        y: rng(),
        r: 0.9 + rng() * 2.4,
        vy: -0.008 - rng() * 0.018,
        p: rng() * Math.PI * 2,
        warm: rng()
      });
    }

    function attachSource() {
      if (!videoEl || videoLoaded) return;
      if (videoEl.getAttribute('src')) {
        videoLoaded = true;
        return;
      }
      const src = videoEl.getAttribute('data-src');
      if (!src) return;
      videoLoaded = true;
      videoEl.src = src;
      videoEl.load();
    }

    function stopFallbackLoop() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    }

    function startFallbackLoop() {
      if (!running || raf || videoReady) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    if (videoEl) {
      if (videoEl.readyState >= 2) {
        videoReady = true;
        videoEl.classList.add('is-ready');
      }
      videoEl.addEventListener('canplay', () => {
        videoReady = true;
        videoEl.classList.add('is-ready');
        if (running) videoEl.play().catch(() => {});
      });
      videoEl.addEventListener('playing', () => {
        videoReady = true;
        videoEl.classList.add('is-ready');
        stopFallbackLoop();
      });
      videoEl.addEventListener('waiting', () => {
        if (!videoReady) startFallbackLoop();
      });
      videoEl.addEventListener('error', () => {
        videoReady = false;
        videoEl.classList.remove('is-ready');
        startFallbackLoop();
      });
    }

    function drawFallback(dt) {
      if (!ctx) return;
      T += dt;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.52, 16, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      bg.addColorStop(0, 'rgba(92, 54, 108, 0.28)');
      bg.addColorStop(0.5, 'rgba(28, 16, 40, 0.16)');
      bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.y += m.vy * dt;
        if (m.y < -0.04) { m.y = 1.04; m.x = rng(); }
        const px = m.x * W + Math.sin(T * 0.45 + m.p) * 18;
        const py = m.y * H;
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(T * 1.4 + m.p));
        const col = m.warm > 0.5 ? '255, 224, 186' : '232, 198, 250';
        const g = ctx.createRadialGradient(px, py, 0, px, py, m.r * 4);
        g.addColorStop(0, `rgba(${col}, ${0.42 * tw})`);
        g.addColorStop(1, `rgba(${col}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, m.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function frame(now) {
      if (!running || (videoReady && videoEl && !videoEl.paused)) {
        raf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      drawFallback(dt);
      raf = requestAnimationFrame(frame);
    }

    function resize() {
      if (!fallbackCanvas || !ctx) return;
      dpr = getDpr();
      W = Math.max(1, window.innerWidth);
      H = Math.max(1, window.innerHeight);
      fallbackCanvas.width = Math.round(W * dpr);
      fallbackCanvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function triggerOpen() {
      if (opening) return;
      opening = true;
      onEnter();
    }

    function resetDoor() {
      opening = false;
    }

    return {
      start() {
        if (running) return;
        running = true;
        opening = false;
        resize();
        attachSource();
        if (videoEl) videoEl.play().catch(() => {});
        if (!videoReady) startFallbackLoop();
      },
      stop() {
        if (!running) return;
        running = false;
        stopFallbackLoop();
        if (videoEl) {
          try { videoEl.pause(); } catch (_) {}
        }
      },
      resize,
      triggerOpen,
      resetDoor
    };
  };
})(window);
