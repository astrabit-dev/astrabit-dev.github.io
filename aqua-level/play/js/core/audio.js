/* Aqua Level — tiny WebAudio engine: water drops, level rises (no files, no network). */
(function (global) {
  'use strict';

  var ctx = null, musicTimer = null, musicStep = 0;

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
    g.gain.exponentialRampToValueAtTime(gain || 0.07, t0 + 0.012);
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
    vibrate: function (ms) {
      if (Store.data.settings.vibe === false) return;
      try { if (global.LaserPathAndroid && LaserPathAndroid.vibrate) LaserPathAndroid.vibrate(ms || 10); } catch (e) { /* ignore */ }
    },

    drop: function (phase) {
      if (!this.enabled()) return;
      var f = 300 + (phase % 5) * 26;
      tone(f * 2.2, 0.09, 'sine', 0.035, 0, f * 3.4);
      tone(f, 0.16, 'sine', 0.02, 0.02, f * 0.6);
    },
    mark: function () {
      if (!this.enabled()) return;
      tone(520, 0.05, 'square', 0.018, 0, 400);
    },
    erase: function () {
      if (!this.enabled()) return;
      tone(260, 0.09, 'triangle', 0.03, 0, 170);
    },
    conflict: function () {
      if (!this.enabled()) return;
      tone(190, 0.16, 'square', 0.05, 0, 120);
      tone(150, 0.18, 'sawtooth', 0.03, 0.05);
    },
    clue: function () {
      if (!this.enabled()) return;
      tone(880, 0.07, 'sine', 0.035);
      tone(1320, 0.08, 'triangle', 0.025, 0.05);
    },
    hint: function () {
      if (!this.enabled()) return;
      tone(420, 0.2, 'sine', 0.045, 0, 1260);
      tone(1680, 0.1, 'triangle', 0.02, 0.1);
    },
    scan: function () {
      if (!this.enabled()) return;
      tone(300, 0.22, 'sine', 0.04, 0, 900);
      tone(1500, 0.12, 'triangle', 0.02, 0.16);
    },
    coin: function () {
      if (!this.enabled()) return;
      tone(1240, 0.06, 'sine', 0.03);
      tone(1660, 0.07, 'sine', 0.025, 0.05);
    },
    win: function () {
      if (!this.enabled()) return;
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.22, 'triangle', 0.05, i * 0.09); });
    },
    back: function () {
      if (!this.enabled()) return;
      tone(440, 0.06, 'sine', 0.035, 0, 330);
    },
    fever: function () {
      if (!this.enabled()) return;
      [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.12, 'triangle', 0.04, i * 0.07); });
    },

    startMusic: function () {
      if (!ac() || musicTimer) return;
      var notes = [174, 220, 262, 220, 196, 233, 294, 233];
      musicTimer = setInterval(function () {
        if (Store.data.settings.music === false) return;
        if (global.document && document.hidden) return;
        var n = notes[musicStep % notes.length];
        musicStep++;
        tone(n / 2, 1.1, 'sine', 0.012);
        if (musicStep % 4 === 0) tone(n, 0.7, 'triangle', 0.008);
      }, 1000);
    },
    stopMusic: function () {
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    }
  };

  global.Sound = Sound;
})(window);
