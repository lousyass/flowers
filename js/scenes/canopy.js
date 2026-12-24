/* Stage 2: The Canopy Hub — Real Fernhollow WebGL Valley & Falling Petals (#canopy)
 * Loads the cleaned local ./scenes/fernhollow.html inside a full-bleed iframe ONLY when
 * #canopy is active, and unloads cleanly when leaving so zero offscreen WebGL/rAF lag occurs.
 */
(function (root) {
  'use strict';
  const S = root.Sanctuary;

  S.scenes.canopy = function createCanopyScene(iframeEl, opts) {
    const loaderEl = opts && opts.loaderEl ? opts.loaderEl : null;
    const src = (iframeEl && iframeEl.getAttribute('data-src')) || './scenes/fernhollow.html';
    let running = false;
    let isLoaded = false;

    function syncSound() {
      if (!iframeEl || !iframeEl.contentWindow || !S.audio) return;
      try {
        iframeEl.contentWindow.postMessage({
          type: 'sanctuary-sound',
          on: S.audio.isEnabled()
        }, '*');
      } catch (_) {}
    }

    function hideLoader() {
      if (loaderEl) loaderEl.classList.add('is-hidden');
    }

    window.addEventListener('message', (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'fernhollow-ready') {
        hideLoader();
        syncSound();
      } else if (ev.data.type === 'fernhollow-mounted') {
        syncSound();
      }
    });

    if (iframeEl) {
      iframeEl.addEventListener('load', () => {
        if (!running) return;
        // Fallback hide loader in case postMessage fires before listener
        setTimeout(() => {
          hideLoader();
          syncSound();
        }, 650);
      });
    }

    return {
      start() {
        if (running) return;
        running = true;
        if (iframeEl && !isLoaded) {
          if (loaderEl) loaderEl.classList.remove('is-hidden');
          iframeEl.src = src;
          isLoaded = true;
        } else {
          hideLoader();
          syncSound();
        }
      },
      stop() {
        if (!running) return;
        running = false;
        // Unload iframe when leaving canopy so Fernhollow's WebGL context & rAF halt completely
        if (iframeEl && isLoaded) {
          try {
            iframeEl.contentWindow && iframeEl.contentWindow.postMessage({
              type: 'sanctuary-sound',
              on: false
            }, '*');
          } catch (_) {}
          iframeEl.src = 'about:blank';
          isLoaded = false;
        }
      },
      syncSound,
      resize() {}
    };
  };
})(window);
