/* Stage 2: The Canopy Hub — Real Fernhollow WebGL Valley & Falling Petals (#canopy)
 * Loads cleaned ./scenes/fernhollow.html once, keeps it cached in memory so returning to
 * #canopy is instant (0ms), and pauses its petal loop & audio whenever leaving #canopy.
 */
(function (root) {
  'use strict';
  const S = root.Sanctuary;

  S.scenes.canopy = function createCanopyScene(iframeEl, opts) {
    const loaderEl = opts && opts.loaderEl ? opts.loaderEl : null;
    const src = (iframeEl && iframeEl.getAttribute('data-src')) || './scenes/fernhollow.html?v=3';
    let running = false;
    let isLoaded = false;
    let isReady = false;

    function post(msg) {
      if (!iframeEl || !iframeEl.contentWindow) return;
      try { iframeEl.contentWindow.postMessage(msg, '*'); } catch (_) {}
    }

    function syncSound() {
      if (!S.audio) return;
      post({ type: 'sanctuary-sound', on: running && S.audio.isEnabled() });
    }

    function hideLoader() {
      isReady = true;
      if (loaderEl) loaderEl.classList.add('is-hidden');
    }

    function ensureLoaded() {
      if (!iframeEl || isLoaded) return;
      isLoaded = true;
      iframeEl.src = src;
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'fernhollow-ready') {
        hideLoader();
        post({ type: 'sanctuary-pause', paused: !running });
        syncSound();
      } else if (ev.data.type === 'fernhollow-mounted') {
        post({ type: 'sanctuary-pause', paused: !running });
        syncSound();
      }
    });

    if (iframeEl) {
      iframeEl.addEventListener('load', () => {
        setTimeout(() => {
          hideLoader();
          post({ type: 'sanctuary-pause', paused: !running });
          syncSound();
        }, 450);
      });
    }

    return {
      start() {
        if (running) return;
        running = true;
        if (!isLoaded) {
          if (loaderEl) loaderEl.classList.remove('is-hidden');
          ensureLoaded();
        } else if (isReady) {
          hideLoader();
        }
        post({ type: 'sanctuary-pause', paused: false });
        syncSound();
      },
      stop() {
        if (!running) return;
        running = false;
        // Reset hover state and pause Fernhollow's loop/sound instead of destroying the 3D scene
        post({ type: 'sanctuary-hover', active: false });
        post({ type: 'sanctuary-pause', paused: true });
        post({ type: 'sanctuary-sound', on: false });
      },
      setHover(active) {
        if (!running) return;
        post({ type: 'sanctuary-hover', active: !!active });
      },
      prewarm() {
        ensureLoaded();
      },
      syncSound,
      resize() {}
    };
  };
})(window);
