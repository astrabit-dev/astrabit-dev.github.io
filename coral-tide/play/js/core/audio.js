/* Coral Tide — tiny WebAudio voice. No files, no network. */
(function (global) {
  'use strict';

  var ctx = null, last = 0;

  function ensure() {
    if (!ctx) {
      var AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { ctx = null; }
    }
    return ctx;
  }

  function tone(freq, dur, type, gain) {
    var c = ensure();
    if (!c || !(global.Store ? Store.data.sound : true)) return;
    if (c.state === 'suspended') c.resume();
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    g.gain.value = 0;
    var t0 = c.currentTime;
    g.gain.linearRampToValueAtTime(gain || 0.08, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function chord(freqs, dur) {
    freqs.forEach(function (f, i) { setTimeout(function () { tone(f, dur, 'triangle', 0.06); }, i * 55); });
  }

  global.Sound = {
    unlock: function () { var c = ensure(); if (c && c.state === 'suspended') c.resume(); },
    tap: function () { var n = Date.now(); if (n - last < 28) return; last = n; tone(520, 0.07, 'sine', 0.05); },
    water: function () { tone(300, 0.10, 'sine', 0.05); },
    coral: function () { tone(660, 0.09, 'triangle', 0.06); },
    seal: function () { chord([660, 880], 0.16); },
    wrong: function () { tone(180, 0.16, 'sawtooth', 0.05); },
    win: function () { chord([523, 659, 784, 1047], 0.3); },
    coin: function () { tone(940, 0.08, 'square', 0.03); },
    stopMusic: function () {}
  };
})(this);
