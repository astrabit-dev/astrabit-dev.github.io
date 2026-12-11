/* Mine Grid — tiny WebAudio engine (no files, no network). */
(function (global) {
  'use strict';

  var ctx = null;
  var musicTimer = null;

  function ac() {
    if (ctx) return ctx;
    try {
      var C = global.AudioContext || global.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, gain, when, glide) {
    var c = ac();
    if (!c) return;
    if (!isFinite(freq) || !isFinite(dur) || freq <= 0) return;
    var t0 = c.currentTime + (when || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.08, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  var Sound = {
    unlock: function () {
      var c = ac();
      if (c && c.state === 'suspended') c.resume();
    },
    enabled: function () { return Store.data.settings.sound !== false; },

    open: function (n) {
      if (!this.enabled()) return;
      var base = 500 + Math.min(10, n) * 18;
      tone(base, 0.06, 'sine', 0.045);
    },
    chain: function (n) {
      if (!this.enabled()) return;
      for (var i = 0; i < Math.min(6, n); i++) tone(520 + i * 90, 0.07, 'triangle', 0.03, i * 0.035);
    },
    flag: function (n) {
      if (!this.enabled()) return;
      tone(n ? 760 : 420, 0.05, 'square', 0.03, 0, n ? 900 : 300);
    },
    scan: function () {
      if (!this.enabled()) return;
      tone(280, 0.18, 'sine', 0.045, 0, 980);
      tone(1320, 0.1, 'triangle', 0.02, 0.08);
    },
    hint: function () {
      if (!this.enabled()) return;
      tone(880, 0.09, 'sine', 0.04);
      tone(1175, 0.12, 'sine', 0.032, 0.07);
    },
    back: function () {
      if (!this.enabled()) return;
      tone(320, 0.07, 'sine', 0.032, 0, 210);
    },
    boom: function () {
      if (!this.enabled()) return;
      tone(160, 0.34, 'sawtooth', 0.05, 0, 60);
      tone(90, 0.42, 'square', 0.035, 0.02);
    },
    win: function () {
      if (!this.enabled()) return;
      [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.24, 'sine', 0.065, i * 0.085); });
    },
    coin: function () {
      if (!this.enabled()) return;
      tone(980, 0.06, 'square', 0.028);
      tone(1320, 0.08, 'square', 0.022, 0.05);
    },
    fever: function () {
      if (!this.enabled()) return;
      [660, 880, 1100, 1320].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.045, i * 0.055); });
    },
    tap: function () {
      if (!this.enabled()) return;
      tone(440, 0.045, 'sine', 0.03);
    },

    startMusic: function () {
      if (musicTimer || Store.data.settings.music === false) return;
      var notes = [174, 220, 262, 220, 196, 262, 311, 262];
      var i = 0;
      musicTimer = setInterval(function () {
        if (Store.data.settings.music === false) { Sound.stopMusic(); return; }
        tone(notes[i % notes.length], 1.4, 'sine', 0.009);
        i++;
      }, 1400);
    },
    stopMusic: function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },

    vibrate: function (ms) {
      if (Store.data.settings.vibe === false) return;
      if (global.navigator && navigator.vibrate) {
        try { navigator.vibrate(ms || 12); } catch (e) { /* ignore */ }
      }
      if (global.MineGridAndroid && global.MineGridAndroid.vibrate) {
        try { global.MineGridAndroid.vibrate(ms || 12); } catch (e) { /* ignore */ }
      }
    }
  };

  global.Sound = Sound;
})(window);
