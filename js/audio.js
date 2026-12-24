/* Local generative Web Audio API soundscape (muted by default, zero external assets) */
(function (root) {
  'use strict';
  const S = root.Sanctuary = root.Sanctuary || {};

  let ctx = null;
  let master = null;
  let enabled = false;
  let chimeTimer = null;
  let padOscs = [];
  let windGain = null;
  let currentMode = 'entry';

  // Soft pentatonic frequencies per mood
  const SCALES = {
    entry:       [220.00, 261.63, 329.63, 392.00, 493.88, 523.25],
    canopy:      [246.94, 293.66, 369.99, 440.00, 554.37, 587.33],
    jellyfish:   [196.00, 246.94, 293.66, 392.00, 440.00, 587.33],
    butterflies: [261.63, 293.66, 392.00, 440.00, 523.25, 659.25],
    ember:       [220.00, 246.94, 329.63, 392.00, 440.00, 523.25],
    'golden-bloom': [261.63, 329.63, 392.00, 440.00, 523.25, 659.25],
    currents:    [196.00, 220.00, 293.66, 329.63, 440.00, 493.88],
    meadow:      [261.63, 329.63, 392.00, 493.88, 587.33, 659.25],
    starlight:   [293.66, 349.23, 440.00, 523.25, 659.25, 698.46],
    'white-lilies': [246.94, 329.63, 369.99, 493.88, 554.37, 739.99],
    'lily-pond': [220.00, 293.66, 329.63, 440.00, 493.88, 659.25],
    guardian:    [174.61, 220.00, 261.63, 329.63, 392.00, 523.25],
    celestial:   [196.00, 246.94, 293.66, 369.99, 493.88, 587.33],
    crimson:     [174.61, 220.00, 261.63, 349.23, 440.00, 523.25],
    lunar:       [220.00, 261.63, 329.63, 392.00, 493.88, 659.25]
  };

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    // Warm low-pass filtered pad drone
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    padFilter.Q.value = 0.8;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.11;
    padFilter.connect(padGain);
    padGain.connect(master);

    const baseFreqs = [110, 164.81, 220.2];
    baseFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (idx - 1) * 5.5;
      const og = ctx.createGain();
      og.gain.value = idx === 0 ? 0.5 : 0.22;
      osc.connect(og);
      og.connect(padFilter);
      osc.start();
      padOscs.push({ osc, base: f });
    });

    // Subtle breathy night air noise
    const bufSize = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 340;
    nf.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.032;
    noise.connect(nf);
    nf.connect(windGain);
    windGain.connect(master);
    noise.start();

    return ctx;
  }

  function playChime(freq, dur = 3.2, amp = 0.045) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g = ctx.createGain();
    const filt = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(Math.min(2600, freq * 3.8), now);
    filt.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.1), now + dur);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(amp, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const g2 = ctx.createGain();
    g2.gain.value = 0.16;

    osc.connect(filt);
    osc2.connect(g2);
    g2.connect(filt);
    filt.connect(g);
    g.connect(master);

    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.1);
    osc2.stop(now + dur + 0.1);
  }

  function scheduleChimes() {
    clearTimeout(chimeTimer);
    if (!enabled) return;
    const delay = 1900 + Math.random() * 2600;
    chimeTimer = setTimeout(() => {
      const sc = SCALES[currentMode] || SCALES.canopy;
      const f = sc[Math.floor(Math.random() * sc.length)];
      playChime(f * (Math.random() < 0.25 ? 2 : 1), 3.4 + Math.random() * 2.2, 0.032 + Math.random() * 0.02);
      scheduleChimes();
    }, delay);
  }

  function setMode(mode) {
    currentMode = mode;
    if (!ctx || !padOscs.length) return;
    const sc = SCALES[mode] || SCALES.canopy;
    const now = ctx.currentTime;
    const root = sc[0] * 0.5;
    padOscs[0].osc.frequency.exponentialRampToValueAtTime(Math.max(60, root), now + 1.8);
    padOscs[1].osc.frequency.exponentialRampToValueAtTime(Math.max(80, root * 1.5), now + 1.8);
    padOscs[2].osc.frequency.exponentialRampToValueAtTime(Math.max(100, root * 2.0), now + 1.8);
    if (enabled) {
      playChime(sc[2], 2.8, 0.038);
    }
  }

  function triggerBloomChime() {
    if (!enabled || !ctx) return;
    const sc = SCALES[currentMode] || SCALES.canopy;
    sc.slice(0, 4).forEach((f, i) => {
      setTimeout(() => playChime(f * (i === 3 ? 2 : 1), 3.8, 0.035), i * 160);
    });
  }

  function toggle() {
    const c = ensureContext();
    if (!c) return false;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    enabled = !enabled;
    const now = c.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
    master.gain.linearRampToValueAtTime(enabled ? 0.85 : 0.0, now + 0.9);
    if (enabled) {
      scheduleChimes();
      triggerBloomChime();
    } else {
      clearTimeout(chimeTimer);
    }
    return enabled;
  }

  S.audio = {
    toggle,
    setMode,
    triggerBloomChime,
    playNote(freq, dur, amp) { playChime(freq, dur, amp); },
    isEnabled() { return enabled; }
  };
})(window);
