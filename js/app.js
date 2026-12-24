/* Nocturnal Garden — Single-Page Application Router & Single-Active-Loop Lifecycle Manager */
(function (root) {
  'use strict';
  const S = root.Sanctuary;

  const REALMS = [
    { id: 'jellyfish',    label: 'I / X' },
    { id: 'butterflies',  label: 'II / X' },
    { id: 'ember',        label: 'III / X' },
    { id: 'golden-bloom', label: 'IV / X' },
    { id: 'currents',     label: 'V / X' },
    { id: 'meadow',       label: 'VI / X' },
    { id: 'starlight',    label: 'VII / X' },
    { id: 'white-lilies', label: 'VIII / X' },
    { id: 'lily-pond',    label: 'IX / X' },
    { id: 'guardian',     label: 'X / X' }
  ];
  const REALM_IDS = REALMS.map(r => r.id);
  const ALL_SCENES = ['entry', 'canopy'].concat(REALM_IDS);

  const appEl = document.getElementById('app');
  const bloomFlash = document.getElementById('bloom-flash');
  const realmIndicator = document.getElementById('realm-indicator');
  const homeChip = document.getElementById('home-chip');
  const soundToggle = document.getElementById('sound-toggle');
  const navPrev = document.getElementById('nav-prev');
  const navCanopy = document.getElementById('nav-canopy');
  const navNext = document.getElementById('nav-next');
  const openDoorBtn = document.getElementById('open-door-btn');
  const canopyExploreBtn = document.getElementById('canopy-explore-btn');
  const guardianQuote = document.getElementById('guardian-quote');
  const guardianReplay = document.getElementById('guardian-replay');
  const guardianPills = Array.from(document.querySelectorAll('.guardian-pill'));
  const cursorGlow = document.getElementById('cursor-glow');

  // Instantiate scene controllers (none start until navigated to!)
  const controllers = {
    entry: S.scenes.entry(document.getElementById('video-entry'), {
      fallbackCanvas: document.getElementById('fallback-entry'),
      onEnter: openDoorTransition
    }),
    canopy: S.scenes.canopy(document.getElementById('iframe-canopy'), {
      loaderEl: document.getElementById('canopy-loader')
    }),
    jellyfish: S.scenes.createVideoRealm(
      document.getElementById('video-jellyfish'),
      document.getElementById('fallback-jellyfish'),
      'jellyfish'
    ),
    butterflies: S.scenes.createVideoRealm(
      document.getElementById('video-butterflies'),
      document.getElementById('fallback-butterflies'),
      'butterflies'
    ),
    ember: S.scenes.createVideoRealm(
      document.getElementById('video-ember'),
      document.getElementById('fallback-ember'),
      'ember'
    ),
    'golden-bloom': S.scenes.createVideoRealm(
      document.getElementById('video-golden-bloom'),
      document.getElementById('fallback-golden-bloom'),
      'golden-bloom'
    ),
    currents: S.scenes.createVideoRealm(
      document.getElementById('video-currents'),
      document.getElementById('fallback-currents'),
      'currents'
    ),
    meadow: S.scenes.meadow(document.getElementById('canvas-meadow')),
    starlight: S.scenes.starlight(document.getElementById('canvas-starlight')),
    'white-lilies': S.scenes.whiteLilies(document.getElementById('canvas-white-lilies')),
    'lily-pond': S.scenes.lilyPond(document.getElementById('canvas-lily-pond')),
    guardian: S.scenes.guardian(document.getElementById('canvas-guardian'), {
      loaderEl: document.getElementById('guardian-loader'),
      onQuoteChange(text, form) {
        if (!guardianQuote) return;
        guardianQuote.classList.add('is-fading');
        setTimeout(() => {
          guardianQuote.textContent = text;
          guardianQuote.classList.remove('is-fading');
        }, 220);
        guardianPills.forEach(btn => {
          const match = btn.getAttribute('data-form') === form;
          btn.classList.toggle('is-selected', match);
          btn.setAttribute('aria-pressed', match ? 'true' : 'false');
        });
      }
    })
  };

  let currentScene = null;
  let doorAnimating = false;

  function parseHash() {
    const raw = (window.location.hash || '').replace(/^#\/?/, '').trim().toLowerCase();
    return ALL_SCENES.indexOf(raw) >= 0 ? raw : 'entry';
  }

  function updateHud(id) {
    const realmIdx = REALM_IDS.indexOf(id);
    const inRealm = realmIdx >= 0;
    appEl.setAttribute('data-stage', id);
    appEl.classList.toggle('is-in-realm', inRealm);
    if (inRealm) {
      realmIndicator.textContent = REALMS[realmIdx].label;
      if (S.audio) {
        S.audio.setMode(id === 'guardian' ? controllers.guardian.getForm() : id);
      }
    } else {
      realmIndicator.textContent = '';
      if (S.audio) S.audio.setMode(id);
    }
  }

  function activateScene(id, updateHash) {
    if (!ALL_SCENES.includes(id)) id = 'entry';
    if (currentScene === id) return;

    // Strictly stop outgoing scene's rAF loop / video / iframe before starting next!
    if (currentScene && controllers[currentScene]) {
      controllers[currentScene].stop();
      const prevEl = document.getElementById('scene-' + currentScene);
      if (prevEl) prevEl.classList.remove('is-active');
    }

    currentScene = id;
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    const nextEl = document.getElementById('scene-' + id);
    if (nextEl) nextEl.classList.add('is-active');

    updateHud(id);
    if (controllers[id]) {
      controllers[id].start();
    }

    if (updateHash !== false) {
      const targetHash = '#' + id;
      if (window.location.hash !== targetHash) {
        try {
          history.replaceState(null, '', targetHash);
        } catch (_) {
          window.location.hash = targetHash;
        }
      }
    }
  }

  function openDoorTransition() {
    if (doorAnimating || currentScene !== 'entry') return;
    doorAnimating = true;
    appEl.classList.add('is-opening-door');
    bloomFlash.classList.remove('is-blooming');
    void bloomFlash.offsetWidth;
    bloomFlash.classList.add('is-blooming');

    if (S.audio && S.audio.isEnabled()) {
      S.audio.triggerBloomChime();
    }

    setTimeout(() => {
      activateScene('canopy', true);
    }, 520);

    setTimeout(() => {
      appEl.classList.remove('is-opening-door');
      bloomFlash.classList.remove('is-blooming');
      controllers.entry.resetDoor();
      doorAnimating = false;
    }, 1360);
  }

  function stepRealm(delta) {
    const idx = REALM_IDS.indexOf(currentScene);
    if (idx < 0) return;
    const nextIdx = (idx + delta + REALM_IDS.length) % REALM_IDS.length;
    activateScene(REALM_IDS[nextIdx], true);
  }

  if (openDoorBtn) {
    openDoorBtn.addEventListener('click', () => {
      controllers.entry.triggerOpen();
    });
  }

  const canopyDock = document.querySelector('.canopy-dock');
  let lastRandomRealm = null;

  function exploreRandomRealm() {
    const pool = REALM_IDS.length > 1
      ? REALM_IDS.filter(id => id !== lastRandomRealm)
      : REALM_IDS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    lastRandomRealm = pick;
    if (controllers.canopy.setHover) controllers.canopy.setHover(false);
    activateScene(pick, true);
  }

  if (canopyExploreBtn) {
    canopyExploreBtn.addEventListener('pointerenter', () => {
      if (currentScene === 'canopy' && controllers.canopy.setHover) {
        controllers.canopy.setHover(true);
      }
    }, { passive: true });
    canopyExploreBtn.addEventListener('pointerleave', () => {
      if (controllers.canopy.setHover) {
        controllers.canopy.setHover(false);
      }
    }, { passive: true });
    canopyExploreBtn.addEventListener('click', exploreRandomRealm);
  }

  if (canopyDock) {
    canopyDock.addEventListener('pointerenter', () => {
      if (currentScene === 'canopy' && controllers.canopy.setHover) {
        controllers.canopy.setHover(true);
      }
    }, { passive: true });
    canopyDock.addEventListener('pointerleave', () => {
      if (controllers.canopy.setHover) {
        controllers.canopy.setHover(false);
      }
    }, { passive: true });
  }

  document.querySelectorAll('[data-go]').forEach(btn => {
    const target = btn.getAttribute('data-go');
    btn.addEventListener('pointerenter', () => {
      if (currentScene === 'canopy' && controllers.canopy.setHover) {
        controllers.canopy.setHover(true);
      }
      if (target && controllers[target] && controllers[target].preloadMetadata) {
        controllers[target].preloadMetadata();
      }
      if (target === 'guardian' && controllers.guardian.prebuild) {
        controllers.guardian.prebuild();
      }
    }, { passive: true });
    btn.addEventListener('click', () => {
      if (controllers.canopy.setHover) controllers.canopy.setHover(false);
      if (target) activateScene(target, true);
    });
  });

  if (homeChip) homeChip.addEventListener('click', () => activateScene('canopy', true));
  if (navCanopy) navCanopy.addEventListener('click', () => activateScene('canopy', true));
  if (navPrev) navPrev.addEventListener('click', () => stepRealm(-1));
  if (navNext) navNext.addEventListener('click', () => stepRealm(1));

  if (soundToggle) {
    soundToggle.addEventListener('click', () => {
      const on = S.audio.toggle();
      soundToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (currentScene === 'canopy' && controllers.canopy.syncSound) {
        controllers.canopy.syncSound();
      }
    });
  }

  guardianPills.forEach(btn => {
    btn.addEventListener('click', () => {
      const form = btn.getAttribute('data-form');
      if (form) controllers.guardian.setForm(form);
    });
  });

  if (guardianReplay) {
    guardianReplay.addEventListener('click', () => {
      controllers.guardian.replayBloom();
    });
  }

  window.addEventListener('pointermove', e => {
    if (!cursorGlow) return;
    cursorGlow.classList.add('is-visible');
    cursorGlow.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  }, { passive: true });

  window.addEventListener('pointerleave', () => {
    if (cursorGlow) cursorGlow.classList.remove('is-visible');
  });

  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' && REALM_IDS.includes(currentScene)) {
      stepRealm(1);
    } else if (e.key === 'ArrowLeft' && REALM_IDS.includes(currentScene)) {
      stepRealm(-1);
    } else if (e.key === 'Escape' && REALM_IDS.includes(currentScene)) {
      activateScene('canopy', true);
    } else if (e.key === 'Enter' && currentScene === 'entry') {
      controllers.entry.triggerOpen();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!currentScene || !controllers[currentScene]) return;
    if (document.hidden) {
      controllers[currentScene].stop();
    } else {
      controllers[currentScene].start();
    }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (currentScene && controllers[currentScene] && controllers[currentScene].resize) {
        controllers[currentScene].resize();
      }
    }, 60);
  });

  window.addEventListener('hashchange', () => {
    const target = parseHash();
    if (target !== currentScene) activateScene(target, false);
  });

  const initial = parseHash();
  if (initial !== 'entry') {
    const entryEl = document.getElementById('scene-entry');
    if (entryEl) entryEl.classList.remove('is-active');
  }
  activateScene(initial, false);

  // Smart idle prewarming so transitions feel instant without blocking initial load
  const idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 600); };
  setTimeout(() => {
    idle(() => {
      if (currentScene === 'entry' && controllers.canopy && controllers.canopy.prewarm) {
        controllers.canopy.prewarm();
      }
    });
  }, 1400);
  setTimeout(() => {
    idle(() => {
      if (controllers.jellyfish && controllers.jellyfish.preloadMetadata) controllers.jellyfish.preloadMetadata();
      if (controllers.butterflies && controllers.butterflies.preloadMetadata) controllers.butterflies.preloadMetadata();
    });
  }, 3500);
})(window);
