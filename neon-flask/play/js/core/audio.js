/* WebAudio sound engine: every sound is synthesised, so no audio assets ship. */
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

    // A minor pentatonic, two octaves, looping.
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
        sfxGain.gain.value = 0.5;
        sfxGain.connect(master);
        musicGain = ctx.createGain();
        musicGain.gain.value = 0;
        musicGain.connect(master);
      } catch (e) { ctx = null; }
      return ctx;
    }

    function resume() {
      init();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    }

    function tone(freq, dur, type, vol, slideTo, delay) {
      if (!sfxOn || !init()) return;
      const t0 = ctx.currentTime + (delay || 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }

    function noise(dur, vol, freq, delay) {
      if (!sfxOn || !init()) return;
      const t0 = ctx.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(freq || 900, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(180, (freq || 900) * 0.32), t0 + dur);
      filt.Q.value = 0.9;
      const g = ctx.createGain();
      g.gain.value = vol || 0.12;
      src.connect(filt);
      filt.connect(g);
      g.connect(sfxGain);
      src.start(t0);
    }

    const api = {
      resume,
      setSfx(on) {
        sfxOn = !!on;
        if (!on) api.stopMusic();
        else if (musicOn) api.startMusic();
      },
      setMusic(on) {
        musicOn = !!on;
        if (musicOn) api.startMusic();
        else api.stopMusic();
      },
      tap() { tone(560, 0.06, 'sine', 0.1, 420); },
      click() { tone(700, 0.05, 'triangle', 0.07, 640); },
      pick() { tone(340, 0.1, 'triangle', 0.12, 460); },
      pour() { noise(0.24, 0.09, 1500); tone(260, 0.2, 'sine', 0.08, 190); },
      block() { tone(150, 0.12, 'square', 0.06, 110); },
      crack() { noise(0.2, 0.14, 3200); tone(900, 0.1, 'square', 0.05, 500); },
      complete(combo) {
        const n = Math.min(10, Math.max(1, combo || 1));
        const f = 523.25 * Math.pow(2, (n - 1) / 12);
        tone(f, 0.2, 'triangle', 0.18, f * 1.5);
        tone(f * 1.5, 0.14, 'sine', 0.08, f * 2, 0.03);
        noise(0.12, 0.05, 2600);
      },
      fever() {
        tone(220, 0.5, 'sawtooth', 0.09, 880);
        tone(330, 0.5, 'triangle', 0.1, 1320, 0.04);
        noise(0.45, 0.07, 3000);
      },
      star(i) {
        const base = [659, 880, 1174][i] || 659;
        tone(base, 0.22, 'sine', 0.15, base * 1.02);
        tone(base * 2, 0.16, 'sine', 0.06, base * 2.1, 0.02);
      },
      coin() { tone(1180, 0.08, 'triangle', 0.11, 1620); },
      buy() { tone(720, 0.1, 'triangle', 0.13, 900); tone(900, 0.12, 'sine', 0.09, 1200, 0.08); },
      unlock() {
        tone(392, 0.18, 'triangle', 0.12, 523);
        tone(523, 0.24, 'sine', 0.1, 784, 0.1);
        noise(0.2, 0.06, 2200, 0.05);
      },
      startMusic() {
        if (!musicOn || !init()) return;
        resume();
        if (musicTimer) return;
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.setTargetAtTime(0.14, ctx.currentTime, 0.6);
        let next = ctx.currentTime + 0.1;
        musicTimer = setInterval(() => {
          if (!ctx || !musicOn) return;
          while (next < ctx.currentTime + 0.4) {
            const note = SCALE[step % SCALE.length];
            const freq = 196 * Math.pow(2, note / 12);
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            const filt = ctx.createBiquadFilter();
            filt.type = 'lowpass';
            filt.frequency.value = 1600;
            osc.type = step % 4 === 0 ? 'triangle' : 'sine';
            osc.frequency.value = freq;
            g.gain.setValueAtTime(0.0001, next);
            g.gain.exponentialRampToValueAtTime(step % 4 === 0 ? 0.14 : 0.08, next + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, next + 0.44);
            osc.connect(filt);
            filt.connect(g);
            g.connect(musicGain);
            osc.start(next);
            osc.stop(next + 0.48);
            if (step % 8 === 0) {
              const bass = ctx.createOscillator();
              const bg = ctx.createGain();
              bass.type = 'sine';
              bass.frequency.value = freq / 2;
              bg.gain.setValueAtTime(0.0001, next);
              bg.gain.exponentialRampToValueAtTime(0.11, next + 0.05);
              bg.gain.exponentialRampToValueAtTime(0.0001, next + 0.95);
              bass.connect(bg);
              bg.connect(musicGain);
              bass.start(next);
              bass.stop(next + 1);
            }
            next += 0.3;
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
