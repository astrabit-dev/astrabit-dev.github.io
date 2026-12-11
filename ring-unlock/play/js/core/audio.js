/* WebAudio sound engine — every sound is synthesised, so the build stays asset-free and offline. */
(function (global) {
  'use strict';

  const Sound = (function () {
    let ctx = null;
    let master = null;
    let sfxGain = null;
    let musicGain = null;
    let sfxOn = true;
    let musicOn = true;
    let musicTimer = null;
    let step = 0;

    const SCALE = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3];

    function init() {
      if (ctx) return ctx;
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
        sfxGain = ctx.createGain();
        sfxGain.gain.value = 0.55;
        sfxGain.connect(master);
        musicGain = ctx.createGain();
        musicGain.gain.value = 0;
        musicGain.connect(master);
      } catch (e) {
        ctx = null;
      }
      return ctx;
    }

    function resume() {
      init();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    }

    function tone(freq, dur, type, vol, slideTo, delay) {
      if (!sfxOn) return;
      if (!init()) return;
      const t0 = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.18, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }

    function noise(dur, vol, freq, delay) {
      if (!sfxOn) return;
      if (!init()) return;
      const t0 = ctx.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(freq || 1200, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(200, (freq || 1200) * 0.35), t0 + dur);
      filt.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.value = vol || 0.14;
      src.connect(filt);
      filt.connect(g);
      g.connect(sfxGain);
      src.start(t0);
    }

    const api = {
      resume,
      setSfx(on) { sfxOn = !!on; if (!on) api.stopMusic(); else if (musicOn) api.startMusic(); },
      setMusic(on) {
        musicOn = !!on;
        if (musicOn) api.startMusic(); else api.stopMusic();
      },
      tap() { tone(520, 0.07, 'sine', 0.12, 380); },
      click() { tone(680, 0.05, 'triangle', 0.08, 620); },
      swipe() { noise(0.16, 0.1, 1400); },
      move() { tone(300, 0.12, 'triangle', 0.1, 220); },
      exit(combo) {
        const n = Math.min(12, Math.max(1, combo || 1));
        const f = 440 * Math.pow(2, (n - 1) / 12);
        tone(f, 0.16, 'triangle', 0.2, f * 1.5);
        tone(f * 2, 0.1, 'sine', 0.08, f * 2.4, 0.02);
        noise(0.1, 0.06, 2600);
      },
      frozen() { tone(160, 0.12, 'square', 0.06, 120); },
      error() { tone(120, 0.14, 'square', 0.08, 90); },
      star(i) {
        const base = [660, 880, 1180][i] || 660;
        tone(base, 0.22, 'sine', 0.16, base * 1.02);
        tone(base * 2, 0.16, 'sine', 0.07, base * 2.1, 0.02);
      },
      coin() { tone(1180, 0.08, 'triangle', 0.12, 1600); },
      buy() { tone(720, 0.1, 'triangle', 0.14, 900); tone(900, 0.12, 'sine', 0.1, 1200, 0.08); },
      fever() {
        tone(220, 0.5, 'sawtooth', 0.1, 880);
        tone(330, 0.5, 'triangle', 0.12, 1320, 0.04);
        noise(0.5, 0.08, 3000);
      },
      levelUp() {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, f, i * 0.09));
      },
      startMusic() {
        if (!musicOn) return;
        if (!init()) return;
        resume();
        if (musicTimer) return;
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.setTargetAtTime(0.16, ctx.currentTime, 0.6);
        let next = ctx.currentTime + 0.1;
        musicTimer = setInterval(() => {
          if (!ctx || !musicOn) return;
          while (next < ctx.currentTime + 0.4) {
            const note = SCALE[step % SCALE.length];
            const freq = 220 * Math.pow(2, note / 12);
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            const filt = ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.value = 1800;
            osc.type = step % 4 === 0 ? 'triangle' : 'sine';
            osc.frequency.value = freq;
            g.gain.setValueAtTime(0.0001, next);
            g.gain.exponentialRampToValueAtTime(step % 4 === 0 ? 0.16 : 0.09, next + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, next + 0.42);
            osc.connect(filt); filt.connect(g); g.connect(musicGain);
            osc.start(next);
            osc.stop(next + 0.45);
            if (step % 8 === 0) {
              const bass = ctx.createOscillator();
              const bg = ctx.createGain();
              bass.type = 'sine';
              bass.frequency.value = freq / 2;
              bg.gain.setValueAtTime(0.0001, next);
              bg.gain.exponentialRampToValueAtTime(0.13, next + 0.05);
              bg.gain.exponentialRampToValueAtTime(0.0001, next + 0.9);
              bass.connect(bg); bg.connect(musicGain);
              bass.start(next); bass.stop(next + 0.95);
            }
            next += 0.28;
            step++;
          }
        }, 120);
      },
      stopMusic() {
        if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
        if (ctx && musicGain) {
          musicGain.gain.cancelScheduledValues(ctx.currentTime);
          musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
        }
      }
    };

    return api;
  })();

  global.Sound = Sound;
})(window);
