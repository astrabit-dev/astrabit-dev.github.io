/* Game session: pouring, boosters, combos, fever, stars and the win flow. */
(function (global) {
  'use strict';

  const PALETTE = META.PALETTE;

  const Game = (function () {
    let stage = null;
    let board = [];
    let cap = 4;
    let ice = [];
    let moves = 0;
    let history = [];
    let selected = -1;
    let running = false;
    let cleared = 0;            // flasks completed this run
    let combo = 0;
    let lastComplete = 0;
    let feverUntil = 0;
    let par = 0;
    let busy = false;
    let hintMove = null;
    let hintTimer = null;
    let daily = false;

    function start(stageObj, opts) {
      stage = stageObj;
      cap = stage.cap || 4;
      board = stage.flasks.map((f) => f.slice());
      par = stage.par;
      ice = (stage.ice || []).slice();
      moves = 0;
      history = [];
      selected = -1;
      cleared = 0;
      combo = 0;
      lastComplete = 0;
      feverUntil = 0;
      hintMove = null;
      busy = false;
      running = true;
      daily = !!(opts && opts.daily);
      Render.setSkin(Store.data.skin);
      Render.setState({
        board: board, cap: cap, stage: stage, ice: ice, selected: -1,
        hint: null, combo: 0, fever: false
      });
      Bridge.setBannerVisible(false);
      Sound.resume();
      if (Store.data.music && Store.data.sound) Sound.startMusic();
    }

    function stop() {
      running = false;
      if (hintTimer) { clearTimeout(hintTimer); hintTimer = null; }
      selected = -1;
      Bridge.setBannerVisible(true);
      Sound.stopMusic();
    }

    function isActive() { return running; }
    function level() { return stage; }
    function state() { return board; }

    function hud() {
      return {
        stage: stage ? stage.id : 0,
        moves: moves,
        par: par,
        combo: combo,
        cleared: cleared,
        fever: performance.now() < feverUntil,
        boosters: { undo: Store.booster('undo'), extra: Store.booster('extra'), hint: Store.booster('hint') }
      };
    }

    function snapshot() { return board.map((f) => f.slice()); }

    function completeCount() {
      let n = 0;
      for (let i = 0; i < board.length; i++) if (Rules.isComplete(board[i], cap)) n++;
      return n;
    }

    function tap(idx) {
      if (!running || busy) return false;
      if (idx < 0 || idx >= board.length) return false;

      // tap the selected flask again: put it back
      if (selected === idx) {
        selected = -1;
        Render.setState({ selected: -1 });
        Sound.click();
        return true;
      }

      if (selected < 0) {
        if (!board[idx].length) { Sound.block(); return false; }
        if (Rules.sealed(ice, idx)) { Sound.block(); Haptics.error(); App.toast(t('game.iceSealed')); return false; }
        if (stage.lock && Rules.lockedIndex(board, stage, cap) === idx) {
          Sound.block();
          Haptics.error();
          App.toast(t('game.locked', { colour: t('colour.' + (stage.lock.color % 12)) }));
          return false;
        }
        selected = idx;
        hintMove = null;
        Render.setState({ selected: idx, hint: null });
        Sound.pick();
        return true;
      }

      const src = selected;
      const reason = Rules.check(board, cap, stage, ice, src, idx);
      if (reason) {
        if (reason === 'ice') { Sound.block(); App.toast(t('game.iceSealed')); }
        else if (reason === 'lock') { Sound.block(); App.toast(t('game.locked', { colour: t('colour.' + (stage.lock.color % 12)) })); }
        else if (reason === 'colour') { Sound.block(); App.toast(t('game.colourMismatch')); }
        else if (reason === 'full') { Sound.block(); App.toast(t('game.flaskFull')); }
        else { Sound.block(); }
        return false;
      }

      history.push({ board: snapshot(), ice: ice.slice(), moves: moves, cleared: cleared });
      const hadIce = ice.length;
      const res = Rules.apply(board, src, idx, cap);
      if (ice.length) ice = [];        // the first pour cracks every seal
      selected = -1;
      moves += 1;
      busy = true;
      Render.setState({ board: board, ice: ice, selected: -1, hint: null });
      Render.pour(src, idx, res.color, res.amount);
      Sound.pour();
      Haptics.pour();
      Store.bump('pours');

      if (hadIce) {
        setTimeout(() => { Sound.crack(); Render.boxes.forEach((b, i) => { if (i !== idx) Render.crack(i); }); }, 40);
      }

      const wasComplete = Rules.isComplete(board[idx], cap);
      const now = performance.now();
      if (wasComplete && res.amount > 0) {
        cleared += 1;
        Store.bump('flasksFilled');
        Store.bump('todayFlask');
        if (now - lastComplete < META.FEVER_WINDOW) combo += 1;
        else combo = 1;
        lastComplete = now;
        Store.setMax('comboBest', combo);
        Render.burst(idx, board[idx][0]);
        Render.float(Render.boxes[idx].cx, Render.boxes[idx].y - 6,
          combo > 1 ? t('game.combo', { n: combo }) : t('game.sorted'), PALETTE[board[idx][0] % PALETTE.length], 18);
        Sound.complete(combo);
        Haptics.complete();
        if (combo >= 3 && now > feverUntil) {
          feverUntil = now + META.FEVER_LENGTH;
          Store.bump('fever');
          Sound.fever();
          App.showFever();
        }
        Render.setState({ combo: combo, fever: now < feverUntil });
      }

      setTimeout(() => {
        busy = false;
        if (Rules.isSolved(board, cap)) finish();
      }, 280);
      return true;
    }

    function finish() {
      if (!running) return;
      running = false;
      const stars = moves <= par ? 3 : moves <= Math.ceil(par * 1.35) ? 2 : 1;
      const feverBonus = performance.now() < feverUntil ? 1.5 : 1;
      const base = 20 + stars * 10 + Math.max(0, cleared - (stage.colors || 4)) * 4;
      const coins = Math.round(base * (1 + Math.max(0, combo - 1) * 0.15) * feverBonus);
      Store.addCoins(coins);
      Store.bump('cleared');
      if (stars === 3) Store.bump('perfect');
      Store.recordStage(stage.id, stars, moves);
      if (daily) Store.markDaily();
      const awards = Store.checkAwards();
      Bridge.setBannerVisible(true);
      Sound.stopMusic();
      Haptics.win();
      for (let i = 0; i < 3; i++) setTimeout(() => Sound.star(i), 120 + i * 140);
      const box = Render.boxes[Render.boxes.length - 1];
      if (box) setTimeout(() => Render.coins(box.cx, box.y, Math.min(14, 4 + stars * 2)), 200);
      App.showWin({
        stage: stage.id, stars: stars, moves: moves, par: par, coins: coins,
        awards: awards, daily: daily
      });
    }

    function useBooster(id) {
      if (!running) return false;
      if (Store.booster(id) <= 0) {
        App.showBoosterShop(id);
        return false;
      }
      if (id === 'undo') {
        if (!history.length) { App.toast(t('game.nothingToUndo')); return false; }
        Store.takeBooster('undo');
        const prev = history.pop();
        board = prev.board;
        ice = prev.ice;
        moves = prev.moves;
        cleared = prev.cleared;
        selected = -1;
        Render.setState({ board: board, ice: ice, selected: -1, hint: null });
        Sound.click();
        App.syncHud();
        return true;
      }
      if (id === 'extra') {
        if (board.length >= 14) { App.toast(t('game.maxFlasks')); return false; }
        Store.takeBooster('extra');
        history.push({ board: snapshot(), ice: ice.slice(), moves: moves, cleared: cleared });
        board.push([]);
        Render.setState({ board: board, ice: ice });
        Sound.unlock();
        App.syncHud();
        return true;
      }
      if (id === 'hint') {
        const h = Rules.hint(board, cap, stage, ice);
        if (!h) { App.toast(t('game.noHint')); return false; }
        Store.takeBooster('hint');
        Store.bump('hintsUsed');
        hintMove = h;
        selected = -1;
        Render.setState({ selected: -1, hint: h });
        Sound.click();
        App.syncHud();
        if (hintTimer) clearTimeout(hintTimer);
        hintTimer = setTimeout(() => {
          Render.setState({ hint: null });
          hintMove = null;
        }, 4200);
        return true;
      }
      return false;
    }

    function releaseHint() { hintMove = null; Render.setState({ hint: null }); }

    return {
      start, stop, isActive, level, state, hud, tap, useBooster, finish,
      debug: {
        solved: () => Rules.isSolved(board, cap),
        hint: () => { const h = Rules.hint(board, cap, stage, ice); return h ? h.src : -1; },
        hintMove: () => Rules.hint(board, cap, stage, ice),
        tap: (i) => tap(i),
        pourTo: (s, d) => { selected = s; return tap(d); },
        level: () => stage,
        setSelected: (i) => { selected = i; Render.setState({ selected: i }); },
        board: () => board,
        ice: () => ice
      }
    };
  })();

  global.Game = Game;
})(window);
