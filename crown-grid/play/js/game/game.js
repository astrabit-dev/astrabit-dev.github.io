/* Crown Grid — play: tap cycle, drag X, auto-X, undo, hint, reveal, combo. */
(function (global) {
  'use strict';

  const Game = {
    stage: null,
    kind: 'campaign',
    marks: {},
    history: [],
    moves: 0,
    usedBooster: false,
    solution: null,
    done: false,
    combo: 0,
    lastLineAt: 0,
    onWin: null,
    lastPlaced: null,

    open(stage, kind) {
      this.stage = stage;
      this.kind = kind || 'campaign';
      this.marks = {};
      (stage.locked || []).forEach((c) => { this.marks[c.x + ',' + c.y] = 2; });
      this.history = [];
      this.moves = 0;
      this.usedBooster = false;
      this.done = false;
      this.combo = 0;
      this.lastLineAt = 0;
      this.lastPlaced = null;
      this.solution = Rules.solve(stage);
      Render.configure(stage, this.marks, global.App && App.theme());
      this.check(false, true);
      return this;
    },

    snapshot() {
      return { marks: Object.assign({}, this.marks), moves: this.moves };
    },

    restore(s) {
      this.marks = Object.assign({}, s.marks);
      this.moves = s.moves;
      Render.marks = this.marks;
      this.done = false;
    },

    count() {
      let n = 0;
      Object.keys(this.marks).forEach((k) => { if (this.marks[k] === 2) n++; });
      return n;
    },

    valueAt(cell) { return this.marks[cell.x + ',' + cell.y] || 0; },

    isLocked(cell) {
      return (this.stage.locked || []).some((c) => c.x === cell.x && c.y === cell.y);
    },

    isStone(cell) {
      return (this.stage.stones || []).some((c) => c.x === cell.x && c.y === cell.y);
    },

    cycle(cell) {
      if (!this.stage || this.done) return false;
      if (this.isLocked(cell) || this.isStone(cell)) { Sound.play('deny'); return false; }
      const key = cell.x + ',' + cell.y;
      const before = this.marks[key] || 0;
      this.history.push(this.snapshot());
      const after = (before + 1) % 3;
      this.marks[key] = after === 0 ? 0 : after;
      if (after === 2) {
        this.moves++;
        this.lastPlaced = { x: cell.x, y: cell.y };
        Sound.play('crown');
        Bridge.vibrate(18);
        Render.pulse(cell.x, cell.y, (global.App && App.theme().accent2) || '#ffd166');
        this.afterCrown(cell);
      } else if (after === 1) {
        Sound.play('mark');
        Bridge.vibrate(8);
      } else {
        Sound.play('undo');
      }
      this.check(true);
      return true;
    },

    markX(cell) {
      if (!this.stage || this.done) return false;
      if (this.isLocked(cell) || this.isStone(cell)) return false;
      const key = cell.x + ',' + cell.y;
      if ((this.marks[key] || 0) !== 0) return false;
      this.marks[key] = 1;
      return true;
    },

    afterCrown(cell) {
      const settings = global.Store && Store.data.settings;
      if (settings && settings.autoX) this.sweepFrom(cell, false);
      const lines = Rules.linesComplete(this.stage, this.marks);
      const n = this.stage.size;
      let completed = 0;
      if (lines.rows[cell.y] === 1) { Render.flash('row', cell.y); completed++; }
      if (lines.cols[cell.x] === 1) { Render.flash('col', cell.x); completed++; }
      const reg = Rules.regionOf(this.stage, cell.x, cell.y);
      if (lines.regions[reg] === 1) { Render.flash('region', reg); completed++; }
      if (completed) {
        const now = performance.now();
        this.combo = now - this.lastLineAt < 4200 ? this.combo + completed : completed;
        this.lastLineAt = now;
        Sound.play('line', Math.min(8, this.combo));
        if (this.combo >= 3) {
          Render.fever(4200);
          Sound.play('fever');
          Render.burst(Render.canvas.width / 2, Render.canvas.height / 2, '#ffd166', 24);
          if (global.App) App.toast(I18n.t('fever'));
        }
      }
    },

    sweepFrom(cell, full) {
      const s = this.stage;
      const n = s.size;
      const mark = (x, y) => {
        if (x < 0 || y < 0 || x >= n || y >= n) return;
        const key = x + ',' + y;
        if ((this.marks[key] || 0) === 0 && !this.isStone({ x, y })) this.marks[key] = 1;
      };
      if (full) {
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) mark(x, y);
        return;
      }
      const reg = Rules.regionOf(s, cell.x, cell.y);
      for (let i = 0; i < n; i++) {
        mark(cell.x, i);
        mark(i, cell.y);
      }
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) if (Rules.regionOf(s, x, y) === reg) mark(x, y);
      }
      Rules.NEIGH.forEach((d) => mark(cell.x + d[0], cell.y + d[1]));
      mark(cell.x, cell.y);
      if (this.marks[cell.x + ',' + cell.y] === 1) this.marks[cell.x + ',' + cell.y] = 2;
    },

    check(animate, silent) {
      const crowns = Rules.crownsOf(this.marks);
      const clear = Rules.isSolved(this.stage, crowns);
      if (clear && !this.done) {
        this.done = true;
        const par = this.stage.par;
        const stars = this.moves <= par ? 3 : (this.moves <= par + 2 ? 2 : 1);
        Sound.play('win');
        Bridge.vibrate([24, 40, 24]);
        const m = Render.metrics();
        crowns.forEach((c) => Render.burst(m.ox + (c[0] + 0.5) * m.cell, m.oy + (c[1] + 0.5) * m.cell,
          '#ffd166', 14));
        if (this.onWin) this.onWin(stars, this.moves);
      } else if (animate && !silent && crowns.length && !clear) {
        if (Rules.conflicts(this.stage, crowns) && Object.keys(Rules.conflicts(this.stage, crowns)).length) {
          Sound.play('clash');
        }
      }
      return clear;
    },

    undo() {
      if (!this.history.length) return false;
      this.restore(this.history.pop());
      Sound.play('undo');
      return true;
    },

    hint() {
      if (!this.solution) return false;
      this.usedBooster = true;
      for (let i = 0; i < this.solution.length; i++) {
        const c = this.solution[i];
        const key = c[0] + ',' + c[1];
        if ((this.marks[key] || 0) !== 2) {
          this.marks[key] = 2;
          Render.marks = this.marks;
          Render.pulse(c[0], c[1], '#9dff5c');
          Sound.play('hint');
          this.afterCrown({ x: c[0], y: c[1] });
          this.check(true);
          return { x: c[0], y: c[1] };
        }
      }
      return false;
    },

    reveal() {
      if (!this.solution) return false;
      this.usedBooster = true;
      const keep = {};
      this.solution.forEach((c) => { keep[c[0] + ',' + c[1]] = true; });
      (this.stage.locked || []).forEach((c) => { keep[c.x + ',' + c.y] = true; });
      const n = this.stage.size;
      let marked = 0;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const key = x + ',' + y;
          if (keep[key]) continue;
          if (this.isStone({ x, y })) continue;
          if ((this.marks[key] || 0) === 0) { this.marks[key] = 1; marked++; }
        }
      }
      Sound.play('reveal');
      this.check(true);
      return marked;
    },

    reset() { this.open(this.stage, this.kind); }
  };

  global.Game = Game;
})(window);
