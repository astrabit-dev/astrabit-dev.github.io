/* Arrow Dash — game session: taps, gimmicks, combos, boosters, win/lose. */
(function (global) {
  'use strict';

  const now = () => performance.now();

  const Game = {
    level: null, mode: 'campaign',
    blocks: [], open: {}, cols: 5, rows: 5,
    moves: 0, mistakes: 0, combo: 0, bestCombo: 0,
    lastEscape: 0, feverUntil: 0,
    status: 'idle', statusAt: 0,
    history: [], armed: null,
    fx: { flying: [], particles: [], floaters: [], bumps: {}, shake: 0, flash: 0 },
    hintId: 0, hintUntil: 0,
    theme: null,
    onEnd: null,
    stats: { escapes: 0, boosters: 0 },

    palette() {
      const id = (global.Store && Store.data.theme) || 'void';
      for (let i = 0; i < META.themes.length; i++) if (META.themes[i].id === id) return META.themes[i];
      return META.themes[0];
    },

    start(level, mode, onEnd) {
      this.level = level;
      this.mode = mode || 'campaign';
      this.cols = level.cols;
      this.rows = level.rows;
      this.blocks = Rules.cloneBlocks(level.blocks);
      this.open = {};
      this.moves = 0;
      this.mistakes = 0;
      this.combo = 0;
      this.bestCombo = 0;
      this.lastEscape = 0;
      this.feverUntil = 0;
      this.status = 'playing';
      this.statusAt = now();
      this.history = [];
      this.armed = null;
      this.hintId = 0;
      this.hintUntil = 0;
      this.stats = { escapes: 0, boosters: 0 };
      this.onEnd = onEnd || null;
      this.fx = { flying: [], particles: [], floaters: [], bumps: {}, shake: 0, flash: 0 };
      this.theme = this.palette();
      if (global.Render) Render.reset(this);
      return this;
    },

    stop() {
      this.status = 'idle';
      this.blocks = [];
    },

    isActive() { return this.status === 'playing'; },
    remaining() { return this.blocks.length; },
    fever() { return now() < this.feverUntil; },

    snapshot() {
      return {
        blocks: Rules.cloneBlocks(this.blocks),
        open: Object.assign({}, this.open),
        moves: this.moves, mistakes: this.mistakes,
        combo: this.combo, bestCombo: this.bestCombo
      };
    },

    restore(s) {
      this.blocks = Rules.cloneBlocks(s.blocks);
      this.open = Object.assign({}, s.open);
      this.moves = s.moves;
      this.mistakes = s.mistakes;
      this.combo = s.combo;
      this.bestCombo = s.bestCombo;
      this.status = 'playing';
      this.hintId = 0;
    },

    cellOf(id) {
      for (let i = 0; i < this.blocks.length; i++) if (this.blocks[i].i === id) return this.blocks[i];
      return null;
    },

    tap(id) {
      if (this.status !== 'playing') return { ok: false, reason: 'inactive' };
      const b = this.cellOf(id);
      if (!b) return { ok: false, reason: 'missing' };

      if (this.armed === 'smash') {
        this.armed = null;
        return this.smash(id);
      }

      const before = this.snapshot();
      const res = Rules.apply(this.blocks, this.open, this.cols, this.rows, id, false);
      if (!res.ok) {
        this.fx.bumps[id] = now();
        this.fx.shake = Math.min(1, this.fx.shake + 0.45);
        if (global.Sound) Sound.play(res.reason === 'blocked' ? 'bump' : 'deny');
        if (global.Bridge) Bridge.vibrate(30);
        this.mistakes += 1;
        return res;
      }
      this.history.push(before);
      if (this.history.length > 24) this.history.shift();
      this.moves += 1;

      if (res.kind === 'rotate') {
        if (global.Sound) Sound.play('rotate');
        this.fx.flash = Math.max(this.fx.flash, 0.12);
        Rules.tickBombs(this.blocks);
      } else {
        this.registerEscape(res.block);
        for (let i = 0; i < res.events.length; i++) {
          const ev = res.events[i];
          if (ev.type === 'thaw') this.puff(ev.x, ev.y, '#bfe9ff', 10);
          if (ev.type === 'unlock') {
            if (global.Sound) Sound.play('unlock');
            this.float(ev.x, ev.y, '✓', '#ffe9a3', 900);
          }
        }
        Rules.tickBombs(this.blocks);
      }
      this.afterMove();
      return res;
    },

    registerEscape(b) {
      const t = now();
      this.combo = (t - this.lastEscape < 2400 && this.combo > 0) ? this.combo + 1 : 1;
      this.lastEscape = t;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      if (this.combo >= 5) {
        const was = this.fever();
        this.feverUntil = t + 6000;
        if (!was && global.Sound) Sound.play('fever');
      }
      const fever = this.fever();
      const coins = fever ? 2 : 1;
      if (global.Store) {
        Store.addCoins(coins);
        Store.noteQuest('escape', 1);
        Store.data.stats.escapes = (Store.data.stats.escapes || 0) + 1;
        Store.data.stats.bestCombo = Math.max(Store.data.stats.bestCombo || 0, this.combo);
        Store.save();
      }
      this.stats.escapes += 1;
      if (fever) this.float(b.x, b.y, 'x2', '#ffe066', 700);
      if (this.combo >= 3) this.float(b.x, b.y, 'x' + this.combo, '#9dff5c', 650);
      this.launchFx(b, fever);
      if (global.Sound) Sound.play(fever ? 'combo' : 'launch', this.combo);
      if (global.Bridge) Bridge.vibrate(this.combo >= 5 ? 40 : 18);
    },

    launchFx(b, fever) {
      const d = Rules.DIRS[b.d];
      this.fx.flying.push({
        x: b.x, y: b.y, dx: d[0], dy: d[1], t: now(), dur: 360,
        color: this.theme ? this.theme.colors[b.c % 5] : '#fff', fever: fever
      });
      this.puff(b.x, b.y, this.theme.colors[b.c % 5], fever ? 16 : 10);
      this.fx.shake = Math.min(1, this.fx.shake + 0.16);
    },

    puff(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 0.5 + Math.random() * 1.7;
        this.fx.particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 380 + Math.random() * 320, t: now(), color: color,
          size: 0.06 + Math.random() * 0.09
        });
      }
    },

    float(x, y, text, color, dur) {
      this.fx.floaters.push({ x: x, y: y, text: text, color: color, t: now(), dur: dur || 700 });
    },

    afterMove() {
      if (this.blocks.length === 0) {
        this.win();
        return;
      }
      if (Rules.bombDead(this.blocks)) {
        this.lose('bomb');
        return;
      }
      if (Rules.legalMoves(this.blocks, this.open, this.cols, this.rows).length === 0) {
        this.lose('moves');
      }
    },

    starsFor() {
      if (this.mistakes === 0 && this.stats.boosters === 0) return 3;
      if (this.mistakes <= 3 && this.stats.boosters <= 1) return 2;
      return 1;
    },

    win() {
      if (this.status !== 'playing') return;
      this.status = 'won';
      this.statusAt = now();
      const stars = this.starsFor();
      const bonus = 10 + stars * 5;
      if (global.Store) {
        Store.addCoins(bonus);
        Store.noteQuest('clear', 1);
        if (this.mode === 'daily') {
          const r = Store.solveDaily();
          Store.noteQuest('daily', 1);
          Store.data.stats.dailyStreak = r.streak;
          // 7-day attendance bonus
          if (r.streak > 0 && r.streak % 7 === 0) {
            Store.addCoins(100);
            this.streakBonus = 100;
            this.float(1, 1, '+100', '#ffd166', 1400);
          }
        }
        Store.recordClear(this.level.id, stars, this.moves, this.mode);
        Store.data.stats.clears = (Store.data.stats.clears || 0) + 1;
        if (stars === 3) Store.data.stats.threeStars = (Store.data.stats.threeStars || 0) + 1;
        if (this.stats.boosters === 0) Store.data.stats.noBooster = (Store.data.stats.noBooster || 0) + 1;
        const h = new Date().getHours();
        if (h >= 22 || h < 6) Store.data.stats.nightClears = (Store.data.stats.nightClears || 0) + 1;
        Store.save();
      }
      if (global.Sound) Sound.play('win');
      this.fx.flash = 0.5;
      for (let i = 0; i < 5; i++) this.puff(1 + i, 1, '#ffe066', 12);
      if (this.onEnd) this.onEnd('won', { stars: stars, bonus: bonus });
    },

    lose(reason) {
      if (this.status !== 'playing') return;
      this.status = 'lost';
      this.statusAt = now();
      if (reason === 'bomb' && global.Sound) Sound.play('bomb');
      else if (global.Sound) Sound.play('lose');
      this.fx.shake = 1;
      if (this.onEnd) this.onEnd('lost', { reason: reason });
    },

    canUndo() { return this.history.length > 0; },

    undo() {
      if (!this.history.length) return false;
      const s = this.history.pop();
      this.restore(s);
      this.statusAt = now();
      if (global.Sound) Sound.play('ui');
      return true;
    },

    smash(id) {
      if (this.status !== 'playing') return { ok: false };
      const b = this.cellOf(id);
      if (!b) return { ok: false };
      const before = this.snapshot();
      const res = Rules.apply(this.blocks, this.open, this.cols, this.rows, id, true);
      if (!res.ok) return res;
      this.history.push(before);
      this.moves += 1;
      this.stats.boosters += 1;
      this.puff(b.x, b.y, '#ff7a9c', 16);
      if (global.Sound) Sound.play('smash');
      if (global.Bridge) Bridge.vibrate(35);
      this.afterMove();
      return { ok: true, kind: 'smash' };
    },

    /* ---- solver used by hint and by the headless QA ---- */

    solveFrom(blocks, open, limit) {
      const cap = limit || 40000;
      let nodes = 0;
      const seen = new Set();
      const cols = this.cols;
      const rows = this.rows;
      const DIRS = Rules.DIRS;

      const sig = (bs, op, moves) => {
        const ids = bs.map((b) => b.i).sort((a, b) => a - b).join(',');
        const rot = bs.filter((b) => b.k === 'r').map((b) => b.i + ':' + b.d + ':' + (b.rot || 0)).join('|');
        return ids + '#' + rot + '#' + Object.keys(op).sort().join('') + '#' + moves;
      };

      const score = (bs, op, m) => {
        let s = 3;
        const b = bs.find((z) => z.i === m.id);
        if (m.kind === 'rotate') return -5;
        if (b.k === 'K') s += 6;
        for (let i = 0; i < bs.length; i++) {
          const n = bs[i];
          if (n.k === 'i' && Math.abs(n.x - b.x) + Math.abs(n.y - b.y) === 1) s += 2.5;
        }
        const bc = Rules.cloneBlocks(bs);
        const oc = Object.assign({}, op);
        const r = Rules.apply(bc, oc, cols, rows, m.id, false);
        if (r.ok) {
          Rules.tickBombs(bc);
          s += Math.min(6, Rules.legalMoves(bc, oc, cols, rows).length) * 0.35;
          if (Rules.bombDead(bc)) s -= 100;
        }
        return s;
      };

      const dfs = (bs, op, moves, depth) => {
        if (nodes++ > cap) return null;
        if (!bs.length) return [];
        if (Rules.bombDead(bs)) return null;
        const key = sig(bs, op, moves);
        if (seen.has(key)) return null;
        seen.add(key);
        const movesList = Rules.legalMoves(bs, op, cols, rows);
        if (!movesList.length) return null;
        const ranked = movesList
          .map((m) => ({ m: m, s: score(bs, op, m) }))
          .sort((a, b) => b.s - a.s);
        for (let i = 0; i < ranked.length; i++) {
          const m = ranked[i].m;
          const nb = Rules.cloneBlocks(bs);
          const no = Object.assign({}, op);
          const r = Rules.apply(nb, no, cols, rows, m.id, false);
          if (!r.ok) continue;
          Rules.tickBombs(nb);
          const rest = dfs(nb, no, moves + 1, depth + 1);
          if (rest) return [m].concat(rest);
        }
        return null;
      };

      const sol = dfs(Rules.cloneBlocks(blocks), Object.assign({}, open), 0, 0);
      return sol;
    },

    hint() {
      if (this.status !== 'playing') return null;
      const sol = this.solveFrom(this.blocks, this.open, 30000);
      let id = null;
      if (sol && sol.length) {
        const first = sol[0];
        if (first.kind === 'escape') id = first.id;
      }
      if (id === null) {
        const legal = Rules.legalMoves(this.blocks, this.open, this.cols, this.rows);
        if (legal.length) id = legal[0].id;
      }
      if (id === null) return null;
      this.hintId = id;
      this.hintUntil = now() + 2600;
      this.stats.boosters += 1;
      return id;
    },

    update(dt) {
      const t = now();
      const fx = this.fx;
      fx.flying = fx.flying.filter((f) => t - f.t < f.dur);
      fx.particles = fx.particles.filter((p) => {
        const age = t - p.t;
        if (age > p.life) return false;
        const k = age / 1000;
        p.x += p.vx * dt * (1 - age / p.life);
        p.y += p.vy * dt * (1 - age / p.life);
        p.vy += 3.4 * dt;
        return true;
      });
      fx.floaters = fx.floaters.filter((f) => t - f.t < f.dur);
      fx.shake = Math.max(0, fx.shake - dt * 3.2);
      fx.flash = Math.max(0, fx.flash - dt * 2.4);
      if (fx.bumps) {
        Object.keys(fx.bumps).forEach((k) => { if (t - fx.bumps[k] > 240) delete fx.bumps[k]; });
      }
      if (this.hintUntil && t > this.hintUntil) this.hintId = 0;
    },

    /* QA helpers */
    debug: {
      solved() { return Game.status === 'won' || Game.blocks.length === 0; },
      remaining() { return Game.blocks.length; },
      step() {
        const sol = Game.solveFrom(Game.blocks, Game.open, 60000);
        if (sol && sol.length) {
          Game.tap(sol[0].id);
          return true;
        }
        const legal = Rules.legalMoves(Game.blocks, Game.open, Game.cols, Game.rows);
        if (!legal.length) return false;
        Game.tap(legal[0].id);
        return true;
      },
      hintMove() {
        const sol = Game.solveFrom(Game.blocks, Game.open, 60000);
        return sol && sol.length ? sol[0] : null;
      }
    }
  };

  global.Game = Game;
})(window);
