/* Pulse Bridge — tiny WebAudio engine (no files, no network). */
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

    tap: function () {
      if (!this.enabled()) return;
      tone(430, 0.045, 'sine', 0.03);
    },
    bridge: function (count) {
      if (!this.enabled()) return;
      var base = count > 1 ? 560 : 470;
      tone(base, 0.08, 'triangle', 0.045);
      tone(base * 1.5, 0.06, 'sine', 0.022, 0.02);
    },
    remove: function () {
      if (!this.enabled()) return;
      tone(370, 0.07, 'sine', 0.03, 0, 250);
    },
    satisfied: function (hot) {
      if (!this.enabled()) return;
      var base = hot ? 880 : 700;
      tone(base, 0.11, 'sine', 0.05);
      tone(base * 1.26, 0.14, 'triangle', 0.035, 0.06);
    },
    anchor: function () {
      if (!this.enabled()) return;
      tone(300, 0.12, 'square', 0.028);
      tone(600, 0.1, 'triangle', 0.022, 0.05);
    },
    error: function () {
      if (!this.enabled()) return;
      tone(150, 0.11, 'sawtooth', 0.03, 0, 110);
    },
    hint: function () {
      if (!this.enabled()) return;
      tone(880, 0.09, 'sine', 0.04);
      tone(1175, 0.12, 'sine', 0.032, 0.07);
    },
    check: function () {
      if (!this.enabled()) return;
      tone(620, 0.07, 'sine', 0.03);
      tone(840, 0.09, 'sine', 0.026, 0.06);
    },
    win: function () {
      if (!this.enabled()) return;
      [523, 659, 784, 1046, 1318].forEach(function (f, i) {
        tone(f, 0.24, 'sine', 0.065, i * 0.085);
      });
    },
    coin: function () {
      if (!this.enabled()) return;
      tone(980, 0.06, 'square', 0.028);
      tone(1320, 0.08, 'square', 0.022, 0.05);
    },
    fever: function () {
      if (!this.enabled()) return;
      [660, 880, 1100, 1320].forEach(function (f, i) {
        tone(f, 0.14, 'triangle', 0.045, i * 0.055);
      });
    },

    startMusic: function () {
      if (musicTimer || Store.data.settings.music === false) return;
      var notes = [196, 247, 294, 247, 220, 294, 349, 294];
      var i = 0;
      musicTimer = setInterval(function () {
        if (Store.data.settings.music === false) { Sound.stopMusic(); return; }
        tone(notes[i % notes.length], 1.0, 'sine', 0.010);
        i++;
      }, 1250);
    },
    stopMusic: function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    },

    vibrate: function (ms) {
      if (Store.data.settings.vibe === false) return;
      if (global.navigator && navigator.vibrate) {
        try { navigator.vibrate(ms || 12); } catch (e) { /* ignore */ }
      }
      if (global.PulseBridgeAndroid && global.PulseBridgeAndroid.vibrate) {
        try { global.PulseBridgeAndroid.vibrate(ms || 12); } catch (e) { /* ignore */ }
      }
    }
  };

  global.Sound = Sound;
})(window);
