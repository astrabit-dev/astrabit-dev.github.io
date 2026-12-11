/* Ray Bounce — stage play: rotation, tray placement, undo/hint/preview. */
(function (global) {
  'use strict';

  const Game = {
    stage: null,
    kind: 'campaign',
    live: { rots: {}, placements: {} },
    history: [],
    moves: 0,
    usedBooster: false,
    trayIndex: -1,
    solution: null,
    done: false,
    onWin: null,
    onExit: null,

    open(stage, kind) {
      this.stage = stage;
      this.kind = kind || 'campaign';
      this.live = { rots: {}, placements: {} };
      (stage.pieces || []).forEach((p) => {
        if (p.t === 'mirror' && !p.fixed) this.live.rots[p.x + ',' + p.y] = p.rot || 0;
      });
      this.history = [];
      this.moves = 0;
      this.usedBooster = false;
      this.trayIndex = -1;
      this.solution = Rules.solve(stage);
      this.done = false;
      Render.configure(stage, this.live, global.App && App.theme());
      this.check(false);
      return this;
    },

    snapshot() {
      return {
        rots: Object.assign({}, this.live.rots),
        placements: JSON.parse(JSON.stringify(this.live.placements)),
        moves: this.moves
      };
    },

    restore(s) {
      this.live.rots = Object.assign({}, s.rots);
      this.live.placements = JSON.parse(JSON.stringify(s.placements));
      this.moves = s.moves;
    },

    current() {
      return Rules.applyState(this.stage, this.live.rots, this.live.placements);
    },

    tap(cell) {
      if (!this.stage || this.done) return false;
      const key = cell.x + ',' + cell.y;
      const piece = (this.stage.pieces || []).find((p) => p.x === cell.x && p.y === cell.y);
      const socket = (this.stage.sockets || []).find((s) => s.x === cell.x && s.y === cell.y);
      if (piece && piece.t === 'mirror' && !piece.fixed) {
        this.history.push(this.snapshot());
        this.live.rots[key] = (this.live.rots[key] || 0) ? 0 : 1;
        this.moves++;
        Sound.play('rotate');
        Bridge.vibrate(12);
        this.check(true);
        return true;
      }
      if (socket) {
        const filled = this.live.placements[key];
        if (filled) {
          this.history.push(this.snapshot());
          filled.rot = filled.rot ? 0 : 1;
          this.moves++;
          Sound.play('rotate');
          Bridge.vibrate(12);
          this.check(true);
          return true;
        }
        if (this.trayIndex >= 0) {
          this.history.push(this.snapshot());
          this.live.placements[key] = { base: this.stage.tray[this.trayIndex], rot: 0 };
          this.trayIndex = -1;
          this.moves++;
          Sound.play('place');
          Bridge.vibrate(18);
          this.check(true);
          return true;
        }
      }
      return false;
    },

    pickTray(i) {
      this.trayIndex = this.trayIndex === i ? -1 : i;
      if (this.trayIndex >= 0) Sound.play('place');
      return this.trayIndex;
    },

    check(animate) {
      const st = this.current();
      const clear = Rules.isClear(st);
      if (clear && !this.done) {
        this.done = true;
        const par = this.stage.par;
        const stars = this.moves <= par ? 3 : (this.moves <= par + 2 ? 2 : 1);
        Sound.play('win');
        Bridge.vibrate([24, 40, 24]);
        const m = Render.metrics();
        (this.stage.targets || []).forEach((tg) => {
          Render.burst(m.ox + (tg.x + 0.5) * m.cell, m.oy + (tg.y + 0.5) * m.cell);
        });
        if (this.onWin) this.onWin(stars, this.moves);
      } else if (animate) {
        Sound.play('beam');
      }
      return clear;
    },

    undo() {
      if (!this.history.length) return false;
      this.restore(this.history.pop());
      this.done = false;
      Sound.play('undo');
      return true;
    },

    hint() {
      if (!this.solution) return false;
      this.usedBooster = true;
      const sol = this.solution;
      const keys = Object.keys(sol.rots);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if ((this.live.rots[k] || 0) !== sol.rots[k]) {
          this.live.rots[k] = sol.rots[k];
          Sound.play('hint');
          this.check(true);
          return k;
        }
      }
      const sk = Object.keys(sol.placements);
      for (let i = 0; i < sk.length; i++) {
        const k = sk[i];
        const cur = this.live.placements[k];
        const want = sol.placements[k];
        if (!cur || cur.base !== want.base || (cur.rot || 0) !== want.rot) {
          this.live.placements[k] = { base: want.base, rot: want.rot };
          Sound.play('hint');
          this.check(true);
          return k;
        }
      }
      return false;
    },

    preview() {
      if (!this.solution) return false;
      const st = Rules.applyState(this.stage, this.solution.rots, this.solution.placements);
      const tr = new Rules.Board(st).trace();
      Render.setPreview(tr.segs, 1800);
      Sound.play('hint');
      this.usedBooster = true;
      return true;
    },

    reset() {
      this.open(this.stage, this.kind);
    }
  };

  global.Game = Game;
})(window);
