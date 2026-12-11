/* Halo Loop — WebAudio synth: every sound is generated, no audio files. */
(function (global) {
  'use strict';

  let ctx = null;
  let master = null;
  let musicGain = null;
  let musicNodes = [];
  let started = false;
  let unlocked = false;

  function ensure() {
    if (!unlocked) return null;
    if (ctx) return ctx;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.45;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.0;
    musicGain.connect(master);
    return ctx;
  }

  function env(node, t0, a, d, peak) {
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(peak, t0 + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  function tone(freq, t0, dur, type, peak, detune) {
    if (!ctx) return null;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (detune) o.detune.value = detune;
    env(g, t0, 0.008, dur, peak || 0.2);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
    return o;
  }

  function noise(t0, dur, peak, filterFreq) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq || 1800;
    const g = ctx.createGain();
    env(g, t0, 0.004, dur, peak || 0.15);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
  }

  const SOUNDS = {
    ui(t) { tone(620, t, 0.05, 'sine', 0.06); },
    deny(t) { tone(180, t, 0.10, 'square', 0.06); tone(140, t + 0.05, 0.1, 'square', 0.04); },
    mark(t) { tone(420, t, 0.04, 'sine', 0.05); noise(t, 0.05, 0.03, 2400); },
    link(t, level) {
      const base = 494 * Math.pow(1.075, Math.min(10, (level || 1) - 1));
      tone(base, t, 0.09, 'triangle', 0.12);
      tone(base * 1.5, t + 0.03, 0.11, 'sine', 0.07);
      noise(t, 0.05, 0.02, 3200);
    },
    off(t) { tone(300, t, 0.05, 'sine', 0.05); tone(220, t + 0.04, 0.06, 'sine', 0.04); },
    cross(t) { tone(700, t, 0.04, 'square', 0.04); tone(520, t + 0.04, 0.05, 'square', 0.035); },
    hint(t) { [880, 1108, 1320].forEach((f, i) => tone(f, t + i * 0.06, 0.16, 'sine', 0.07)); },
    check(t) { [660, 880].forEach((f, i) => tone(f, t + i * 0.07, 0.14, 'triangle', 0.07)); },
    undo(t) { tone(520, t, 0.06, 'sine', 0.05); tone(360, t + 0.05, 0.09, 'sine', 0.04); },
    wipe(t) { noise(t, 0.2, 0.07, 1300); tone(300, t, 0.14, 'sine', 0.05); tone(220, t + 0.08, 0.12, 'sine', 0.04); },
    coin(t) { tone(1180, t, 0.06, 'triangle', 0.10); tone(1560, t + 0.045, 0.09, 'triangle', 0.08); },
    star(t, i) { tone(880 * Math.pow(1.26, i || 0), t, 0.16, 'triangle', 0.10); },
    fever(t) { [392, 523.25, 659.25, 784, 1046.5].forEach((f, i) => tone(f, t + i * 0.06, 0.4, 'sawtooth', 0.05)); },
    win(t) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, t + i * 0.09, 0.5, 'triangle', 0.14);
        tone(f * 2, t + i * 0.09, 0.3, 'sine', 0.05);
      });
      noise(t, 0.5, 0.04, 4200);
      tone(1318.5, t + 0.42, 0.6, 'sine', 0.08);
    },
    lose(t) {
      [392, 349.23, 293.66].forEach((f, i) => tone(f, t + i * 0.12, 0.34, 'triangle', 0.09));
    }
  };

  const Sound = {
    enabled: true,

    unlock() {
      unlocked = true;
      const c = ensure();
      if (c && c.state === 'suspended') c.resume();
      return this;
    },

    play(name, arg) {
      if (!this.enabled) return;
      const c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume();
      const fn = SOUNDS[name];
      if (fn) fn(c.currentTime + 0.001, arg);
    },

    setEnabled(on) {
      this.enabled = !!on;
      if (master) master.gain.value = on ? 0.45 : 0.0;
    },

    startMusic(enabled) {
      if (!enabled) { this.stopMusic(); return; }
      const c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume();
      if (started) { musicGain.gain.setTargetAtTime(0.05, c.currentTime, 0.4); return; }
      started = true;
      const base = [110.0, 164.81, 220.0, 293.66];
      base.forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        o.type = i % 2 ? 'triangle' : 'sine';
        o.frequency.value = f;
        g.gain.value = 0.22 / (i + 1);
        lfo.frequency.value = 0.045 + i * 0.017;
        lfoGain.gain.value = 1.2;
        lfo.connect(lfoGain);
        lfoGain.connect(o.frequency);
        o.connect(g);
        g.connect(musicGain);
        o.start();
        lfo.start();
        musicNodes.push(o, lfo);
      });
      musicGain.gain.setTargetAtTime(0.05, c.currentTime, 1.4);
    },

    stopMusic() {
      if (!ctx || !musicGain) return;
      musicGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.25);
    },

    stopMusicNow() {
      musicNodes.forEach((n) => { try { n.stop(); } catch (e) { /* stopped */ } });
      musicNodes = [];
      started = false;
    }
  };

  global.Sound = Sound;
})(window);
