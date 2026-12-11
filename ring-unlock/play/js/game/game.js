/* Game controller: taps, drags, combo chain, boosters, stars and stage flow. */
(function (global) {
  'use strict';

  const Game = (function () {
    const S = {
      level: null,
      state: [],
      moves: 0,
      extra: 0,
      undo: [],
      combo: 0,
      bestCombo: 0,
      fever: false,
      running: false,
      over: false,
      visual: [],
      target: [],
      trail: [],
      pulse: [],
      particles: [],
      hintRing: -1,
      hintUntil: 0,
      openedNow: 0,
      lastNow: 0,
      stageIndex: 0
    };

    let canvas = null;
    let raf = 0;

    function stepAngle() { return (Math.PI * 2) / S.level.notches; }

    function openFlags() { return Rules.openFlags(S.level, S.state); }

    function limit() { return (S.level ? S.level.limit : 0) + S.extra; }

    function movesLeft() { return limit() - S.moves; }

    function attach(node) {
      canvas = node;
      Renderer.attach(node);
    }

    function syncVisual(reset) {
      S.visual = S.state.map((v) => v * stepAngle());
      S.target = S.visual.slice();
      if (reset) {
        S.trail = S.level ? S.level.state && [] : [];
      }
    }

    function start(stage, opts) {
      const level = Rules.fromStage(stage);
      S.level = level;
      S.state = level.off.slice();
      S.moves = 0;
      S.extra = 0;
      S.undo = [];
      S.combo = 0;
      S.bestCombo = 0;
      S.fever = false;
      S.over = false;
      S.running = true;
      S.hintRing = -1;
      S.hintUntil = 0;
      S.particles = [];
      S.pulse = level.off.map(() => 0);
      S.trail = level.off.map(() => 0);
      S.visual = level.off.map((v) => v * stepAngle());
      S.target = S.visual.slice();
      S.lastNow = U.now();
      if (opts && opts.coins) S.coinEntry = true;
      Bridge.setBannerVisible(false);
      if (canvas) Renderer.resize();
      Renderer.draw(level, view());
      App.syncHud(hud());
      Sound.resume();
      Sound.click();
      if (!raf) loop();
    }

    function stop() {
      S.running = false;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      Bridge.setBannerVisible(true);
    }

    function view() {
      return {
        visual: S.visual,
        open: S.level ? openFlags() : [],
        pulse: S.pulse,
        trail: S.trail,
        particles: S.particles,
        hintRing: S.hintUntil > U.now() ? S.hintRing : -1,
        skin: Store.data.skin
      };
    }

    function hud() {
      return {
        level: S.level,
        moves: S.moves,
        limit: limit(),
        left: movesLeft(),
        par: S.level ? S.level.par : 0,
        combo: S.combo,
        bestCombo: S.bestCombo,
        fever: S.fever,
        open: S.level ? openFlags() : [],
        stars: previewStars()
      };
    }

    function previewStars() {
      if (!S.level) return 0;
      if (S.moves <= S.level.par) return 3;
      if (S.moves <= S.level.par + Math.ceil(S.level.par * 0.4)) return 2;
      return 1;
    }

    function burst(ring, strong) {
      const n = strong ? 16 : 9;
      const skin = META.SKINS[Store.data.skin] || META.SKINS.orbit;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.12 + Math.random() * (strong ? 0.5 : 0.3);
        S.particles.push({
          x: 0.5 + Math.cos(a) * 0.02,
          y: 0.5 + Math.sin(a) * 0.02,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: 0.006 + Math.random() * 0.01,
          life: 1,
          max: 1,
          color: i % 3 === 0 ? skin.star : skin.latch[ring % skin.latch.length]
        });
      }
    }

    function tap(ring, opts) {
      if (!S.running || S.over) return false;
      if (ring < 0 || ring >= S.level.rings) return false;
      if (Rules.isLocked(S.level, ring)) {
        Sound.error();
        Haptics.error();
        App.toast(t('toast.pinned'));
        S.pulse[ring] = 0.6;
        return false;
      }
      if (movesLeft() <= 0) {
        Sound.error();
        lose();
        return false;
      }
      S.undo.push({ state: S.state.slice(), visual: S.visual.slice() });
      if (S.undo.length > 60) S.undo.shift();

      const before = openFlags();
      S.state = Rules.apply(S.level, S.state, ring);
      S.moves += 1;
      S.target[ring] += S.level.dir[ring] * stepAngle();
      S.visual[ring] = S.target[ring]; // snap; the loop eases the previous angle
      S.trail[ring] = 1;
      S.pulse[ring] = Math.max(S.pulse[ring] || 0, 0.35);
      Store.bump('taps');

      const after = openFlags();
      let opened = 0;
      for (let i = 0; i < after.length; i++) if (after[i] && !before[i]) opened += 1;

      if (opened > 0) {
        S.combo += 1;
        S.bestCombo = Math.max(S.bestCombo, S.combo);
        Store.setMax('bestCombo', S.bestCombo);
        Store.setMax('todayCombo', S.combo);
        for (let i = 0; i < after.length; i++) {
          if (after[i] && !before[i]) {
            S.pulse[i] = 1;
            burst(i, S.combo >= 3);
          }
        }
        Sound.exit(S.combo + opened);
        Haptics.exit(S.combo);
        if (opened >= 2) App.flashCombo(t('combo.chain', { n: opened }));
        else if (S.combo >= 2) App.flashCombo(t('combo.n', { n: S.combo }));
        if (S.combo === 3 && !S.fever) {
          S.fever = true;
          Store.bump('fever');
          Sound.fever();
          App.flashCombo(t('combo.fever'));
        }
      } else {
        S.combo = 0;
        Sound.move();
        Haptics.tap();
      }

      App.syncHud(hud());

      if (Rules.solved(S.level, S.state)) {
        win();
      } else if (movesLeft() <= 0) {
        lose();
      }
      return true;
    }

    function win() {
      if (S.over) return;
      S.over = true;
      S.running = false;
      const stars = previewStars();
      const coins = 12 + stars * 6 + Math.min(20, S.bestCombo * 3) +
        (S.level.daily ? 40 : 0);
      Store.recordStage(S.level.id, stars, S.moves);
      Store.bump('levels');
      Store.bump('todayLevels');
      if (S.moves === S.level.par) { Store.bump('perfect'); Store.bump('todayPerfect'); }
      if (S.level.daily) {
        Store.markDaily();
        Store.addCoins(META.DAILY_REWARD, { noStat: true });
      }
      Store.addCoins(coins);
      const awards = Store.checkAwards();
      Store.save();
      Sound.levelUp();
      Haptics.win();
      if (canvas) {
        for (let i = 0; i < S.level.rings; i++) { S.pulse[i] = 1; burst(i, true); }
        Renderer.draw(S.level, view());
      }
      App.showWin({
        stage: S.level, stars: stars, moves: S.moves, par: S.level.par,
        coins: coins + (S.level.daily ? META.DAILY_REWARD : 0),
        bestCombo: S.bestCombo, awards: awards
      });
      if ((S.stageIndex + 1) % 3 === 0) Bridge.showInterstitial();
      Bridge.setBannerVisible(true);
    }

    function lose() {
      if (S.over) return;
      S.over = true;
      S.running = false;
      Sound.error();
      Haptics.error();
      App.showLose({ stage: S.level, moves: S.moves, left: movesLeft() });
    }

    function useHint() {
      if (!S.running) return false;
      if (!Store.takeBooster('hint')) { App.offerBooster('hint'); return false; }
      const r = Rules.hint(S.level, S.state);
      S.hintRing = r;
      S.hintUntil = U.now() + 2600;
      Sound.buy();
      App.syncHud(hud());
      return true;
    }

    function useRewind() {
      if (!S.running || !S.undo.length) return false;
      if (!Store.takeBooster('rewind')) { App.offerBooster('rewind'); return false; }
      const prev = S.undo.pop();
      S.state = prev.state;
      S.visual = prev.state.map((v) => v * stepAngle());
      S.target = S.visual.slice();
      S.moves = Math.max(0, S.moves - 1);
      S.combo = 0;
      Sound.move();
      App.syncHud(hud());
      return true;
    }

    function useExtra() {
      if (!S.running) return false;
      if (!Store.takeBooster('extra')) { App.offerBooster('extra'); return false; }
      S.extra += 3;
      Sound.buy();
      App.syncHud(hud());
      return true;
    }

    function restart() {
      if (!S.level) return;
      const stage = { id: S.level.id, world: S.level.world, rings: S.level.rings,
        notches: S.level.notches, off: S.level.off, dir: S.level.dir,
        links: S.level.links, locked: S.level.locked, latches: S.level.latches,
        par: S.level.par, limit: S.level.limit };
      start(stage);
    }

    /* One pointer gesture: a tap rotates one notch, a drag can spin several. */
    function bindInput() {
      let down = null;
      const el = canvas;
      el.addEventListener('pointerdown', (ev) => {
        if (!S.running) return;
        ev.preventDefault();
        const ring = Renderer.hitRing(S.level, ev.clientX, ev.clientY);
        if (ring < 0) return;
        down = { ring: ring, angle: Renderer.ringAngle(S.level, ev.clientX, ev.clientY),
          last: 0, moved: false, id: ev.pointerId };
        el.setPointerCapture(ev.pointerId);
      });
      el.addEventListener('pointermove', (ev) => {
        if (!S.running || !down || down.ring < 0) return;
        if (Rules.isLocked(S.level, down.ring)) return;
        const a = Renderer.ringAngle(S.level, ev.clientX, ev.clientY);
        let delta = a - down.angle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const step = stepAngle();
        const notches = Math.trunc(delta / step);
        if (notches !== down.last) {
          const dirSign = Math.sign(notches - down.last);
          down.last = notches;
          down.moved = true;
          if (dirSign === S.level.dir[down.ring] || down.ring < 0) {
            tap(down.ring, { fromDrag: true });
          } else {
            // dragging against the ring's one-way gearing: nudge, don't count
            S.pulse[down.ring] = 0.25;
            Sound.click();
          }
        }
      });
      const up = () => {
        if (!S.running) { down = null; return; }
        if (down && !down.moved && down.ring >= 0) tap(down.ring);
        down = null;
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', () => { down = null; });
      window.addEventListener('resize', () => {
        if (!S.running) return;
        Renderer.resize();
        Renderer.draw(S.level, view());
      });
    }

    function loop() {
      raf = requestAnimationFrame(loop);
      if (!S.level) return;
      const now = U.now();
      const dt = Math.min(0.05, (now - S.lastNow) / 1000);
      S.lastNow = now;
      const k = 1 - Math.pow(0.0018, dt);
      for (let r = 0; r < S.level.rings; r++) {
        S.target[r] = S.target[r];
        const gap = S.target[r] - S.visual[r];
        if (Math.abs(gap) > 0.0004) S.visual[r] += gap * k;
        else S.visual[r] = S.target[r];
        S.pulse[r] = Math.max(0, (S.pulse[r] || 0) - dt * 1.6);
        S.trail[r] = Math.max(0, (S.trail[r] || 0) - dt * 2.4);
      }
      S.particles = S.particles.filter((p) => {
        p.life -= dt * 1.5;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.35 * dt;
        return p.life > 0;
      });
      if (S.running || S.over) Renderer.draw(S.level, view());
    }

    return {
      attach, bindInput, start, stop, tap, restart,
      useHint, useRewind, useExtra,
      isActive() { return S.running; },
      level() { return S.level; },
      hud: hud,
      setStageIndex(n) { S.stageIndex = n; },
      debug: {
        state() { return S.state.slice(); },
        level() { return S.level; },
        remaining() { return S.level ? Rules.openCount(S.level, S.state) : 0; },
        solved() { return S.level ? Rules.solved(S.level, S.state) : true; },
        movesLeft: movesLeft,
        hint() { return S.level ? Rules.hint(S.level, S.state) : -1; },
        tap: (r) => tap(r)
      }
    };
  })();

  global.Game = Game;
})(window);
