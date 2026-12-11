/* Bolt Pop — WebAudio synth: every sound is generated, no audio files. */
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
    master.gain.value = 0.5;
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
    pick(t) { tone(880, t, 0.08, 'triangle', 0.12); },
    swap(t) { tone(520, t, 0.1, 'sine', 0.16); tone(780, t + 0.03, 0.1, 'triangle', 0.1); },
    deny(t) { tone(180, t, 0.12, 'square', 0.08); },
    locked(t) { tone(140, t, 0.16, 'sawtooth', 0.09); tone(110, t + 0.05, 0.12, 'square', 0.06); },
    tangle(t) { noise(t, 0.1, 0.08, 900); },
    undo(t) { tone(600, t, 0.09, 'sine', 0.12); tone(420, t + 0.06, 0.1, 'sine', 0.1); },
    coin(t) { tone(1180, t, 0.07, 'triangle', 0.12); tone(1560, t + 0.05, 0.09, 'triangle', 0.1); },
    ui(t) { tone(660, t, 0.05, 'sine', 0.08); },
    win(t) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(f, t + i * 0.085, 0.5, 'triangle', 0.16);
        tone(f * 2, t + i * 0.085, 0.32, 'sine', 0.06);
      });
      noise(t, 0.5, 0.07, 4200);
    },
    combo(t, level) {
      const base = 660 * Math.pow(1.1225, Math.min(7, level || 1));
      tone(base, t, 0.12, 'triangle', 0.14);
      tone(base * 1.5, t + 0.04, 0.12, 'sine', 0.08);
    },
    place(t) { tone(520, t, 0.06, 'triangle', 0.1); tone(700, t + 0.03, 0.07, 'sine', 0.07); },
    hold(t) { tone(300, t, 0.08, 'sine', 0.09); },
    crack(t) { noise(t, 0.12, 0.1, 3200); tone(1400, t, 0.06, 'square', 0.05); },
    boxclear(t, level) {
      const base = 523.25 * Math.pow(1.1225, Math.min(6, level || 1));
      tone(base, t, 0.16, 'triangle', 0.13);
      tone(base * 1.26, t + 0.07, 0.18, 'sine', 0.1);
      noise(t, 0.22, 0.05, 5200);
    },
    fall(t) { noise(t, 0.3, 0.09, 420); tone(120, t, 0.24, 'sine', 0.1); },
    fail(t) { tone(220, t, 0.3, 'sawtooth', 0.08); tone(160, t + 0.14, 0.36, 'sine', 0.08); },
    fever(t) {
      [392, 523.25, 659.25, 784, 1046.5].forEach((f, i) => tone(f, t + i * 0.06, 0.4, 'sawtooth', 0.07));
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
      if (master) master.gain.value = on ? 0.5 : 0.0;
    },

    startMusic(enabled) {
      if (!enabled) { this.stopMusic(); return; }
      const c = ensure();
      if (!c) return;
      if (c.state === 'suspended') c.resume();
      if (started) { musicGain.gain.setTargetAtTime(0.05, c.currentTime, 0.4); return; }
      started = true;
      const base = [110, 164.81, 220, 277.18];
      base.forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        o.type = i % 2 ? 'triangle' : 'sine';
        o.frequency.value = f;
        g.gain.value = 0.25 / (i + 1);
        lfo.frequency.value = 0.05 + i * 0.017;
        lfoGain.gain.value = 1.6;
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
