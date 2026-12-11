/* Glow Flow — tiny WebAudio sound engine (no files, no network). */
(function (global) {
  'use strict';

  let ctx = null;
  let musicTimer = null;

  function ac() {
    if (ctx) return ctx;
    try {
      const C = global.AudioContext || global.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, gain, when) {
    const c = ac();
    if (!c) return;
    const t0 = c.currentTime + (when || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const Sound = {
    unlock: function () {
      const c = ac();
      if (c && c.state === 'suspended') c.resume();
    },
    enabled: function () { return Store.data.settings.sound !== false; },

    connect: function (n) {
      if (!this.enabled()) return;
      const base = 520 + Math.min(8, n || 0) * 46;
      tone(base, 0.10, 'sine', 0.06);
      tone(base * 1.5, 0.07, 'triangle', 0.03, 0.02);
    },
    dot: function () {
      if (!this.enabled()) return;
      tone(360, 0.07, 'sine', 0.05);
    },
    bridge: function () {
      if (!this.enabled()) return;
      tone(700, 0.09, 'square', 0.03);
    },
    portal: function () {
      if (!this.enabled()) return;
      tone(420, 0.12, 'sine', 0.05);
      tone(840, 0.14, 'sine', 0.03, 0.05);
    },
    error: function () {
      if (!this.enabled()) return;
      tone(170, 0.12, 'sawtooth', 0.035);
    },
    win: function () {
      if (!this.enabled()) return;
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'sine', 0.07, i * 0.09); });
    },
    coin: function () {
      if (!this.enabled()) return;
      tone(980, 0.06, 'square', 0.03);
      tone(1320, 0.08, 'square', 0.025, 0.05);
    },
    fever: function () {
      if (!this.enabled()) return;
      [660, 880, 1100].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.05, i * 0.06); });
    },
    tap: function () {
      if (!this.enabled()) return;
      tone(440, 0.05, 'sine', 0.04);
    },

    startMusic: function () {
      if (musicTimer || Store.data.settings.music === false) return;
      const notes = [220, 277, 330, 277, 247, 330, 392, 330];
      let i = 0;
      musicTimer = setInterval(function () {
        if (Store.data.settings.music === false) { Sound.stopMusic(); return; }
        tone(notes[i % notes.length], 0.9, 'sine', 0.012);
        i++;
      }, 1200);
    },
    stopMusic: function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },

    vibrate: function (ms) {
      if (Store.data.settings.vibe === false) return;
      if (navigator.vibrate) { try { navigator.vibrate(ms || 12); } catch (e) { /* ignore */ } }
      if (global.GlowFlowAndroid && global.GlowFlowAndroid.vibrate) {
        try { global.GlowFlowAndroid.vibrate(ms || 12); } catch (e) { /* ignore */ }
      }
    }
  };

  global.Sound = Sound;
})(window);
