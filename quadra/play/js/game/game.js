/* Quadra — play: drag a rectangle, snap when the area and gem agree, combo, boosters. */
(function (global) {
  'use strict';

  function same(a, b) {
    return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  }

  const Game = {
    stage: null,
    kind: 'campaign',
    rects: [],
    history: [],
    moves: 0,
    mistakes: 0,
    usedBooster: false,
    done: false,
    combo: 0,
    lastCutAt: 0,
    onWin: null,
    drag: null,

    open(stage, kind) {
      this.stage = stage;
      this.kind = kind || 'campaign';
      this.rects = (stage.anchors || []).map((a) => ({ x: a.x, y: a.y, w: a.w, h: a.h }));
      this.history = [];
      this.moves = 0;
      this.mistakes = 0;
      this.usedBooster = false;
      this.done = false;
      this.combo = 0;
      this.lastCutAt = 0;
      this.drag = null;
      Render.configure(stage, this, global.App && App.theme());
      this.sync();
      return this;
    },

    snapshot() {
      return {
        rects: this.rects.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })),
        moves: this.moves, mistakes: this.mistakes
      };
    },

    restore(s) {
      this.rects = s.rects.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
      this.moves = s.moves;
      this.mistakes = s.mistakes;
      this.done = false;
      this.sync();
    },

    sync() {
      if (global.Render) Render.state = this;
      this.bad = Rules.conflicts(this.stage, this.rects);
      if (global.Render) Render.bad = this.bad;
    },

    covered() {
      const n = this.stage.size;
      const cov = Rules.makeCovered(this.stage);
      this.rects.forEach((rect) => {
        Rules.cellsOf(rect).forEach((c) => { cov[c[1]][c[0]] = true; });
      });
      return cov;
    },

    /** The rectangle a drag between two cells describes. */
    rectBetween(a, b) {
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      const w = Math.abs(a.x - b.x) + 1, h = Math.abs(a.y - b.y) + 1;
      return { x, y, w, h };
    },

    beginDrag(cell) {
      if (!this.stage || this.done) return false;
      const rocks = Rules.rockSet(this.stage);
      if (rocks[cell.x + ',' + cell.y]) { Sound.play('deny'); return false; }
      this.drag = { start: cell, cell: cell, rect: this.rectBetween(cell, cell) };
      this.updateDrag(cell);
      return true;
    },

    updateDrag(cell) {
      if (!this.drag || this.done) return null;
      this.drag.cell = cell;
      const rect = this.rectBetween(this.drag.start, cell);
      const ok = Rules.validRect(this.stage, rect, this.covered(), null);
      this.drag.rect = rect;
      this.drag.ok = ok;
      this.drag.area = rect.w * rect.h;
      Render.drag = { rect, ok, area: rect.w * rect.h };
      return this.drag;
    },

    endDrag() {
      const d = this.drag;
      this.drag = null;
      Render.drag = null;
      if (!d || !d.rect) return false;
      // a plain tap on one cell is not a cut and is not punished
      if (!d.ok && d.rect.w === 1 && d.rect.h === 1) return false;
      return this.place(d.rect);
    },

    cancelDrag() {
      this.drag = null;
      Render.drag = null;
    },

    place(rect) {
      if (!this.stage || this.done) return false;
      if (!Rules.validRect(this.stage, rect, this.covered(), null)) {
        this.mistakes++;
        Sound.play('deny');
        Bridge.vibrate(24);
        Render.flash('rgba(255,90,110,0.5)');
        this.sync();
        if (global.App) App.syncGame();
        return false;
      }
      this.history.push(this.snapshot());
      this.rects.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
      this.moves++;
      if (global.Store) {
        Store.data.stats.cuts = (Store.data.stats.cuts || 0) + 1;
        Store.noteQuest('cut', 1);
        Store.save();
      }
      this.comboStep();
      this.sync();
      Sound.play('cut', Math.min(8, this.combo));
      Bridge.vibrate(14);
      Render.pulse(rect, '#5cff9d');
      const m = Render.metrics();
      Render.burst(m.ox + (rect.x + rect.w / 2) * m.cell, m.oy + (rect.y + rect.h / 2) * m.cell,
        this.combo >= 3 ? '#ffd166' : '#5cff9d', 14 + Math.min(18, this.combo * 3));
      if (this.combo >= 3) {
        Render.fever(3800);
        Sound.play('fever');
        if (global.App) App.toast(I18n.t('fever') + ' ×' + this.combo);
      }
      this.check();
      return true;
    },

    comboStep() {
      const now = performance.now();
      this.combo = now - this.lastCutAt < 7000 ? this.combo + 1 : 1;
      this.lastCutAt = now;
    },

    check() {
      if (this.done) return true;
      const clear = Rules.isSolved(this.stage, this.rects);
      if (!clear) {
        if (global.App) App.syncGame();
        return false;
      }
      this.done = true;
      const stars = this.stars();
      Sound.play('win');
      Bridge.vibrate([26, 44, 26]);
      Render.flash('rgba(200,255,230,0.6)');
      const m = Render.metrics();
      this.rects.forEach((r) => {
        Render.burst(m.ox + (r.x + r.w / 2) * m.cell, m.oy + (r.y + r.h / 2) * m.cell, '#3ee7ff', 12);
      });
      if (this.onWin) this.onWin(stars, this.moves, this.mistakes);
      return true;
    },

    stars() {
      if (this.usedBooster) return this.mistakes <= 2 ? 2 : 1;
      if (this.mistakes <= 1) return 3;
      return this.mistakes <= 4 ? 2 : 1;
    },

    /** Everything that is still legal to place, for the hint booster. */
    remainingSolution() {
      const sol = this.stage.sol.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
      return sol.filter((r) => !this.rects.some((p) => same(p, r)));
    },

    hint() {
      if (!this.stage || this.done) return null;
      const next = this.remainingSolution()[0];
      if (!next) return null;
      this.usedBooster = true;
      this.history.push(this.snapshot());
      this.rects.push(next);
      this.moves++;
      if (global.Store) {
        Store.data.stats.cuts = (Store.data.stats.cuts || 0) + 1;
        Store.save();
      }
      this.sync();
      Sound.play('hint');
      Render.pulse(next, '#ffd166');
      this.check();
      return next;
    },

    /** Wipe every player-drawn area, keep the fixed anchors. */
    clear() {
      if (!this.stage || this.done) return 0;
      const anchors = (this.stage.anchors || []).length;
      if (this.rects.length <= anchors) return 0;
      this.usedBooster = true;
      this.history.push(this.snapshot());
      this.rects = this.rects.slice(0, anchors);
      this.done = false;
      this.sync();
      Sound.play('wipe');
      if (global.App) App.syncGame();
      return this.history.length;
    },

    undo() {
      if (!this.history.length) return false;
      this.restore(this.history.pop());
      Sound.play('undo');
      if (global.App) App.syncGame();
      return true;
    },

    reset() { this.open(this.stage, this.kind); }
  };

  global.Game = Game;
})(window);
