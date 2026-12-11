/* Game controller: input, animation, combo/fever, boosters, level flow. */
(function (global) {
  'use strict';

  const Game = (function () {
    const COMBO_WINDOW = 2200;
    const FEVER_MS = 8000;
    const FEVER_AT = 5;

    let canvas = null;
    let view = null;
    let level = null;
    let st = null;
    let visuals = {};
    let history = [];
    let moves = 0;
    let combo = 0;
    let comboTimer = 0;
    let feverUntil = 0;
    let feverCounted = false;
    let boosterMode = null;
    let selected = -1;
    let active = false;
    let paused = false;
    let mode = 'level';
    let stageData = null;
    let pendingWin = false;
    let winShown = false;
    let lastMoveAt = 0;
    let hintTimer = 0;
    let hint = [];
    let drag = null;
    let rafId = 0;
    let callbacks = {};
    let reducedMotion = false;

    function now() { return U.now(); }

    function init(canvasEl, cb) {
      canvas = canvasEl;
      callbacks = cb || {};
      view = new Renderer(canvas);
      view.setTheme(Store.data.theme);
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerCancel);
      global.addEventListener('resize', () => { if (view) view.resize(); });
      if (global.ResizeObserver) {
        const ro = new ResizeObserver(() => { if (view && level) view.resize(); });
        ro.observe(canvas.parentElement || canvas);
      }
      try {
        reducedMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch (e) { reducedMotion = false; }
    }

    function start(data, opts) {
      opts = opts || {};
      stageData = data;
      level = Rules.parse(data);
      st = Rules.initialState(level);
      visuals = {};
      history = [];
      moves = 0;
      combo = 0;
      comboTimer = 0;
      feverUntil = 0;
      feverCounted = false;
      boosterMode = null;
      selected = -1;
      paused = false;
      active = true;
      winShown = false;
      pendingWin = false;
      mode = opts.mode || 'level';
      callbacks = Object.assign(callbacks, opts);
      view.setTheme(Store.data.theme);
      view.setLevel(level);
      view.resize();
      lastMoveAt = now();
      hint = [];
      updateHud();
      loop();
      U.emit('game-started', { id: data.id, mode });
    }

    function stop() {
      active = false;
      if (rafId) global.cancelAnimationFrame(rafId);
      rafId = 0;
    }

    function loop() {
      if (!active) return;
      rafId = global.requestAnimationFrame(() => {
        if (!active) return;
        step();
        loop();
      });
    }

    function step() {
      const t = now();
      const dt = 16;
      let animating = false;
      Object.keys(visuals).forEach((key) => {
        const v = visuals[key];
        if (!v || v.done) return;
        v.t = Math.min(1, v.t + dt / v.dur);
        const e = U.easeOut(v.t);
        if (v.exiting) {
          v.ox = v.dx * v.cell * B(v.t) * v.k;
          v.oy = v.dy * v.cell * B(v.t) * v.k;
          v.alpha = v.t > 0.7 ? 1 - (v.t - 0.7) / 0.3 : 1;
          if (v.t >= 1) { v.done = true; v.exiting = false; v.alpha = 0; }
        } else {
          v.r = U.lerp(v.fr, v.tr, e);
          v.c = U.lerp(v.fc, v.tc, e);
          v.scale = 1 + 0.06 * Math.sin(Math.PI * v.t);
          if (v.t >= 1) { v.done = true; v.r = v.tr; v.c = v.tc; v.scale = 1; }
        }
        if (!v.done) animating = true;
      });

      if (combo > 0 && t > comboTimer) {
        combo = 0;
        U.emit('combo', 0);
      }
      if (feverUntil && t > feverUntil) {
        feverUntil = 0;
        U.emit('fever', false);
      }
      if (pendingWin && !animating && t - lastMoveAt > 380) {
        pendingWin = false;
        finishLevel();
      }
      if (!animating && t - lastMoveAt > 6500 && hint.length === 0) {
        hint = Rules.clearable(level, st).slice(0, 3);
      }

      view.draw(st, visuals, {
        fever: feverUntil > t,
        selected: selected,
        hint: hint,
        clearableColors: clearableColorMap()
      });

      if (animating) view.resizeIfNeeded && view.resizeIfNeeded();
    }

    function B(t) { return U.easeOutBack(t); }

    function clearableColorMap() {
      const out = {};
      const ids = Rules.clearable(level, st);
      ids.forEach((i) => { out[level.blocks[i].color] = true; });
      return out;
    }

    function updateHud() {
      U.emit('hud', {
        moves,
        remaining: Rules.remaining(st),
        combo,
        fever: feverUntil > now(),
        booster: boosterMode,
        selected
      });
    }

    function feedback(kind, msg) {
      if (kind === 'error') {
        Sound.error();
        Haptics.error();
        view.shake(4, 160);
      }
      if (msg) U.emit('toast', msg);
    }

    /* ------------------------------- input ------------------------------- */

    function localPoint(ev) {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }

    function onPointerDown(ev) {
      if (!active || paused) return;
      Sound.resume();
      const p = localPoint(ev);
      const cell = view.pointToCell(p.x, p.y);
      const bi = Rules.blockAt(level, st, cell.r, cell.c);
      selected = -1;
      if (bi < 0) { drag = null; return; }
      canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId);
      drag = { bi, x0: p.x, y0: p.y, x: p.x, y: p.y, moved: false, dir: null, maxK: 0, t0: now() };
      view.ripple(p.x, p.y, level.blocks[bi].color);
      Sound.tap();
      Haptics.tap();
      // multi direction block: choose with the picker, single direction: drag/tap
      if (level.blocks[bi].dirs.length > 1) selected = bi;
      updateHud();
    }

    function onPointerMove(ev) {
      if (!drag || !active || paused) return;
      const p = localPoint(ev);
      drag.x = p.x; drag.y = p.y;
      const dx = p.x - drag.x0, dy = p.y - drag.y0;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) drag.moved = true;
      const horizontal = Math.abs(dx) > Math.abs(dy);
      const dir = horizontal ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U');
      const b = level.blocks[drag.bi];
      if (b.dirs.indexOf(dir) >= 0) {
        const res = Rules.slide(level, st, drag.bi, dir);
        const maxK = res.kind === 'none' ? 0 : res.k;
        const along = horizontal ? Math.abs(dx) : Math.abs(dy);
        const clamped = Math.min(along, maxK * view.cell);
        const sign = 1;
        visuals[drag.bi] = Object.assign(visuals[drag.bi] || {}, {
          r: st.pos[drag.bi].r, c: st.pos[drag.bi].c, fr: st.pos[drag.bi].r, fc: st.pos[drag.bi].c,
          tr: st.pos[drag.bi].r, tc: st.pos[drag.bi].c, t: 1, dur: 1, done: true, alpha: 1, scale: 1,
          ox: dir === 'L' ? -clamped : dir === 'R' ? clamped : 0,
          oy: dir === 'U' ? -clamped : dir === 'D' ? clamped : 0,
          dragDir: dir, dragK: maxK, dragAlong: clamped * sign
        });
        drag.dir = dir;
        drag.maxK = maxK;
      } else {
        if (visuals[drag.bi]) { visuals[drag.bi].ox = 0; visuals[drag.bi].oy = 0; }
        drag.dir = null;
      }
    }

    function onPointerUp(ev) {
      if (!drag || !active || paused) { drag = null; return; }
      const d = drag;
      drag = null;
      const b = level.blocks[d.bi];
      const v = visuals[d.bi];
      if (v) { v.ox = 0; v.oy = 0; }

      // tap on a multi-direction block: open the picker, wait for an arrow tap
      if (!d.moved) {
        if (b.dirs.length === 1) {
          tryMove(d.bi, b.dirs[0]);
        } else {
          selected = selected === d.bi ? -1 : d.bi;
          updateHud();
        }
        return;
      }
      if (!d.dir) {
        feedback('error');
        selected = -1;
        updateHud();
        return;
      }
      const along = d.dir === 'L' || d.dir === 'R' ? Math.abs(d.x - d.x0) : Math.abs(d.y - d.y0);
      if (along > view.cell * 0.3) {
        tryMove(d.bi, d.dir);
      } else if (b.dirs.length === 1) {
        // short flick still counts as intent
        tryMove(d.bi, d.dir);
      }
    }

    function onPointerCancel() { drag = null; }

    /* ------------------------------- moves ------------------------------- */

    function snapshot() {
      history.push({ st: Rules.cloneState(st), moves, combo, comboTimer });
      if (history.length > 40) history.shift();
    }

    function tryMove(bi, dir) {
      if (!active || paused) return false;
      if (boosterMode) { applyBooster(bi); return true; }
      if (selected >= 0 && selected !== bi) { selected = -1; }
      const before = st.pos[bi];
      const res = Rules.apply(level, st, bi, dir);
      if (res.result.kind === 'none') {
        const reason = res.result.reason;
        if (reason === 'ice') feedback('error', t('game.frozen'));
        else if (reason === 'link') feedback('error', t('game.linked'));
        else feedback('error');
        selected = -1;
        updateHud();
        return false;
      }
      snapshot();
      st = res.state;
      moves += 1;
      lastMoveAt = now();
      hint = [];
      selected = -1;

      if (res.result.kind === 'exit') {
        animateExit(bi, dir, res.result.k);
        registerClear(bi);
      } else {
        animateMove(bi, before, res.result);
        Sound.move();
        Haptics.tap();
        view.burst(view.center(res.result.r, res.result.c).x, view.center(res.result.r, res.result.c).y,
          level.blocks[bi].color, 4, 0.4);
      }
      updateHud();
      if (Rules.remaining(st) === 0) pendingWin = true;
      return true;
    }

    function animateMove(bi, before, res) {
      visuals[bi] = {
        r: before.r, c: before.c, fr: before.r, fc: before.c,
        tr: res.r, tc: res.c, t: 0, dur: 170, alpha: 1, scale: 1, done: false,
        ox: 0, oy: 0
      };
    }

    function animateExit(bi, dir, k) {
      const v = visuals[bi] || {};
      const dirv = Rules.DIRS[dir];
      v.r = st.pos[bi].r; v.c = st.pos[bi].c;
      v.fr = v.r; v.fc = v.c; v.tr = v.r; v.tc = v.c;
      v.t = 0; v.dur = Math.min(420, 90 + k * 42);
      v.alpha = 1; v.scale = 1; v.done = false;
      v.exiting = true; v.dx = dirv[1]; v.dy = dirv[0];
      v.k = k; v.cell = view.cell; v.ox = 0; v.oy = 0;
      visuals[bi] = v;
    }

    function registerClear(bi) {
      const color = level.blocks[bi].color;
      const tnow = now();
      combo = tnow < comboTimer ? combo + 1 : 1;
      comboTimer = tnow + COMBO_WINDOW;
      const fever = feverUntil > tnow;
      const gain = fever ? 10 : 5;
      Store.addCoins(gain);
      Progress.onBlockCleared(1);
      Progress.onCombo(combo);
      Sound.exit(combo);
      Haptics.exit(combo);

      const p = view.center(v_from(bi).r, v_from(bi).c);
      view.burst(p.x, p.y, color, fever ? 20 : 12, fever ? 1.6 : 1);
      view.floatText(p.x, p.y - view.cell * 0.4, '+' + gain, '#fde68a');

      if (combo >= 3) U.emit('combo', combo);
      if (!fever && combo >= FEVER_AT && !feverCounted) {
        feverUntil = tnow + FEVER_MS;
        feverCounted = true;
        Progress.onFever();
        Sound.fever();
        view.shake(7, 320);
        U.emit('fever', true);
      }
      if (combo > 0 && combo % 5 === 0) {
        // every fifth chain clear pings a coin sound for extra feedback
        Sound.coin();
      }
      updateHud();
    }

    function v_from(bi) { return { r: st.pos[bi].r, c: st.pos[bi].c }; }

    function finishLevel() {
      if (winShown) return;
      winShown = true;
      const stars = moves <= level.stars3 ? 3 : moves <= level.stars2 ? 2 : 1;
      const bonus = 30 + stars * 10;
      Store.addCoins(bonus);
      Haptics.win();
      Sound.levelUp();
      let info = null;
      if (mode === 'daily') {
        const first = Progress.completeDaily(stars, moves, META.DAILY_REWARD);
        info = { daily: true, first };
      } else {
        info = Progress.onLevelComplete(level.id, stars, moves);
      }
      U.emit('level-complete', {
        levelId: level.id, stars, moves, optimal: level.stars3,
        bonus, mode, isNew: info && info.isNew, best: info && info.best,
        dailyReward: mode === 'daily' ? META.DAILY_REWARD : 0
      });
    }

    /* ------------------------------ boosters ------------------------------ */

    function setBooster(kind) {
      if (!active) return;
      if (kind === 'undo') { doUndo(); return; }
      if ((Store.data.boosters[kind] || 0) <= 0) {
        U.emit('booster-empty', kind);
        return;
      }
      boosterMode = boosterMode === kind ? null : kind;
      selected = -1;
      updateHud();
      U.emit('booster-mode', boosterMode);
    }

    function applyBooster(bi) {
      if (bi < 0 || !st.alive[bi]) return;
      const kind = boosterMode;
      if (kind === 'hammer') {
        if (!Store.useBooster('hammer')) return;
        Progress.onBoosterUsed();
        snapshot();
        const p = view.center(st.pos[bi].r, st.pos[bi].c);
        removeBlocks([bi], p);
        Sound.buy();
        moves += 1; // a booster use costs a move, so stars stay honest
      } else if (kind === 'magnet') {
        const color = level.blocks[bi].color;
        const ids = [];
        level.blocks.forEach((b, i) => { if (st.alive[i] && b.color === color) ids.push(i); });
        if (!Store.useBooster('magnet')) return;
        Progress.onBoosterUsed();
        snapshot();
        const p = view.center(st.pos[bi].r, st.pos[bi].c);
        removeBlocks(ids, p);
        view.shake(5, 250);
        Sound.fever();
        moves += 1;
      }
      boosterMode = null;
      lastMoveAt = now();
      selected = -1;
      updateHud();
      if (Rules.remaining(st) === 0) pendingWin = true;
    }

    function removeBlocks(ids, p) {
      ids.forEach((i) => {
        const pos = view.center(st.pos[i].r, st.pos[i].c);
        view.burst(pos.x, pos.y, level.blocks[i].color, 14, 1.2);
        st.alive[i] = false;
      });
      // thaw after a booster clear, like a normal clear
      for (let j = 0; j < st.ice.length; j++) {
        if (st.ice[j] > 0 && st.alive[j]) st.ice[j] = Math.max(0, st.ice[j] - 1);
      }
      Progress.onBlockCleared(ids.length);
      Store.addCoins(ids.length * 3);
      Sound.exit(Math.min(6, ids.length));
      Haptics.exit(2);
      U.emit('hud', { moves, remaining: Rules.remaining(st), combo, fever: feverUntil > now(), booster: boosterMode, selected });
    }

    function doUndo() {
      if (!history.length) { feedback('error'); return; }
      if (!Store.useBooster('undo')) { return; }
      Progress.onBoosterUsed();
      const h = history.pop();
      st = h.st;
      moves = h.moves;
      combo = h.combo;
      comboTimer = h.comboTimer;
      pendingWin = false;
      selected = -1;
      boosterMode = null;
      // clear exit visuals
      Object.keys(visuals).forEach((k) => { if (visuals[k].exiting) delete visuals[k]; });
      visuals = {};
      lastMoveAt = now();
      Sound.click();
      updateHud();
    }

    function buyBooster(kind) {
      const def = META.BOOSTERS[kind];
      if (!def) return false;
      if (!Store.spend(def.price)) {
        U.emit('toast', t('toast.notEnough'));
        return false;
      }
      Store.addBooster(kind, 1);
      Sound.buy();
      updateHud();
      U.emit('boosters-changed', kind);
      return true;
    }

    function grantBooster(kind) {
      Store.addBooster(kind, 1);
      updateHud();
      U.emit('boosters-changed', kind);
    }

    function pause() {
      if (!active) return;
      paused = true;
      Sound.stopMusic();
    }
    function resumePlay() {
      paused = false;
      lastMoveAt = now();
      Sound.startMusic();
    }
    function restart() {
      const data = stageData;
      const opts = { mode, onExit: callbacks.onExit, onComplete: callbacks.onComplete };
      start(data, opts);
      Sound.startMusic();
    }

    function getState() { return st; }
    function getLevel() { return level; }
    function isActive() { return active; }
    function isPaused() { return paused; }

    return {
      init, start, stop, pause, resumePlay, restart, setBooster, tryMove, buyBooster, grantBooster,
      doUndo, updateHud, getState, getLevel, isActive, isPaused,
      get moves() { return moves; },
      debug: {
        clearables: () => Rules.clearable(level, st),
        remaining: () => Rules.remaining(st),
        slide: (bi, d) => Rules.slide(level, st, bi, d)
      }
    };
  })();

  global.Game = Game;
})(window);
