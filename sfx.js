// DSM Reset Arena — efek suara sintetis (WebAudio), tanpa berkas audio.
(function () {
  'use strict';
  let ctx = null, muted = false;
  try { muted = localStorage.getItem('dsmResetArenaMute') === '1'; } catch (e) { /* storage diblokir */ }

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state !== 'running') ctx.resume();
    return ctx;
  }
  function env(vol, dur, delay) {
    const g = ctx.createGain(), t = ctx.currentTime + (delay || 0);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(ctx.destination);
    return { g, t };
  }
  function tone(freq, dur, type, vol, slide, delay) {
    const { g, t } = env(vol, dur, delay), o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    o.connect(g);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, cutoff, delay) {
    const { g, t } = env(vol, dur, delay);
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    src.buffer = buf;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, cutoff * 0.2), t + dur);
    src.connect(f); f.connect(g);
    src.start(t);
  }
  const arp = (notes, step, dur, vol) => notes.forEach((f, i) => tone(f, dur, 'triangle', vol, 0, i * step));

  const SOUNDS = {
    click: () => tone(660, 0.05, 'triangle', 0.08),
    move: () => { tone(300, 0.07, 'triangle', 0.08, 140); tone(380, 0.07, 'triangle', 0.06, 140, 0.09); },
    drop: () => { noise(0.2, 0.4, 600, 0.3); tone(95, 0.22, 'sine', 0.35, -45, 0.3); },
    clash: () => { noise(0.35, 0.45, 2200, 0.45); tone(220, 0.3, 'sawtooth', 0.12, -160, 0.45); },
    shot: () => { noise(0.25, 0.5, 1100); tone(150, 0.22, 'square', 0.12, -100); },
    boom: () => { noise(0.7, 0.6, 500, 0.1); tone(62, 0.6, 'sine', 0.45, -30, 0.1); },
    combo: () => arp([523, 659, 784, 1047], 0.07, 0.16, 0.14),
    pick: () => arp([880, 1320], 0.07, 0.13, 0.12),
    grab: () => arp([784, 988, 1175, 1568], 0.06, 0.14, 0.13),
    ko: () => tone(320, 0.4, 'sawtooth', 0.12, -240),
    jurus: () => { arp([392, 587, 784, 1175], 0.05, 0.2, 0.15); noise(0.5, 0.25, 3000, 0.15); },
    final: () => { tone(110, 0.9, 'sawtooth', 0.14, 60); arp([440, 554, 659, 880], 0.13, 0.3, 0.14); },
    undo: () => tone(520, 0.09, 'triangle', 0.08, -200),
    turn: () => tone(520, 0.1, 'sine', 0.08, 220),
    win: () => arp([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 0.3, 0.16)
  };

  window.Sfx = {
    play(name) {
      if (muted || !SOUNDS[name]) return;
      try { if (ac()) SOUNDS[name](); } catch (e) { /* audio tidak tersedia */ }
    },
    toggle() {
      muted = !muted;
      try { localStorage.setItem('dsmResetArenaMute', muted ? '1' : '0'); } catch (e) { /* storage diblokir */ }
      return muted;
    },
    get muted() { return muted; }
  };
})();
