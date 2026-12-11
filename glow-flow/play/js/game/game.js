/* Glow Flow — play loop: dragging, bridges, portals, boosters, win. */
(function (global) {
  'use strict';

  const R = global.Rules;

  const Game = {
    puz: null,
    paths: {},
    state: null,
    canvas: null,
    ctx: null,
    active: -1,
    dragging: false,
    lastCell: -1,
    startedAt: 0,
    elapsed: 0,
    timer: null,
    combo: 0,
    lastPairAt: 0,
    feverUntil: 0,
    previewUntil: 0,
    boostersUsed: 0,
    over: false,
    mode: 'campaign',
    onWin: null,
    onPair: null,
    raf: null,
    lastFrame: 0,
    hintTimer: null,

    start: function (stage, mode, hooks) {
      this.puz = R.parse(stage);
      this.stage = stage;
      this.mode = mode || 'campaign';
      this.paths = {};
      this.active = -1;
      this.dragging = false;
      this.lastCell = -1;
      this.over = false;
      this.combo = 0;
      this.lastPairAt = 0;
      this.boostersUsed = 0;
      this.previewUntil = 0;
      this.elapsed = 0;
      this.startedAt = Date.now();
      this.onWin = hooks && hooks.onWin;
      this.onPair = hooks && hooks.onPair;
      this.state = R.rebuild(this.puz, this.paths);
      Render.particles.length = 0;
      Render.theme = Store.data.theme || 'neon';
      this.bindCanvas();
      this.loop();
    },

    bindCanvas: function () {
      const canvas = document.getElementById('board');
      this.canvas = canvas;
      this.ctx = Render.resize(canvas, this.puz);
      if (this._bound) return;
      const self = this;
      const pos = function (ev) {
        const rect = canvas.getBoundingClientRect();
        return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
      };
      canvas.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        Sound.unlock();
        const p = pos(ev);
        self.down(p.x, p.y);
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      });
      canvas.addEventListener('pointermove', function (ev) {
        if (!self.dragging) return;
        ev.preventDefault();
        const p = pos(ev);
        self.move(p.x, p.y);
      });
      const up = function (ev) {
        if (!self.dragging) return;
        self.up();
      };
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('pointerleave', up);
      this._bound = true;
    },

    relayout: function () {
      if (!this.puz) return;
      this.ctx = Render.resize(this.canvas, this.puz);
    },

    down: function (px, py) {
      if (this.over) return;
      const cell = Render.cellAt(px, py, this.puz);
      if (cell < 0) return;
      const dot = this.puz.dots[cell];
      if (dot !== undefined) {
        this.active = dot;
        this.paths[dot] = [cell];
        this.dragging = true;
        this.lastCell = cell;
        Sound.dot();
        this.refresh();
        return;
      }
      /* tapping an existing line re-draws that colour from the nearer dot */
      const owner = this.state.own[cell] >= 0 ? this.state.own[cell] : this.state.hown[cell];
      if (owner >= 0 && this.paths[owner] && this.paths[owner].length) {
        this.active = owner;
        const pair = this.puz.pairs[owner];
        const cells = this.paths[owner];
        const startAt = cells[cells.length - 1] === pair.b ? pair.a : pair.b;
        this.paths[owner] = [startAt];
        this.dragging = true;
        this.lastCell = startAt;
        this.refresh();
      }
    },

    move: function (px, py) {
      if (!this.dragging) return;
      const cell = Render.cellAt(px, py, this.puz);
      if (cell < 0 || cell === this.lastCell) return;
      const path = this.paths[this.active];
      if (!path || !path.length) return;
      const head = path[path.length - 1];
      if (R.dirOf(this.puz.cols, head, cell) >= 0) { this.step(cell); return; }
      /* a fast drag: walk the straight line towards the finger, but never
         rewind the line just because the finger travels back over it */
      const cols = this.puz.cols;
      const hx = head % cols, hy = Math.floor(head / cols);
      const tx = cell % cols, ty = Math.floor(cell / cols);
      if (hx !== tx && hy !== ty) return;
      let x = hx, y = hy, guard = 0;
      while ((x !== tx || y !== ty) && guard++ < 64) {
        if (x !== tx) x += Math.sign(tx - x);
        else y += Math.sign(ty - y);
        const next = y * cols + x;
        if (this.paths[this.active].indexOf(next) >= 0) return;
        if (this.step(next) === false) return;
        if (!this.dragging) return;
      }
    },

    /* one drag step onto `cell`; returns true when the move was accepted */
    step: function (cell) {
      const puz = this.puz, colour = this.active;
      const path = this.paths[colour];
      if (!path || !path.length) return false;
      const head = path[path.length - 1];

      const at = path.indexOf(cell);
      if (at >= 0) {
        path.length = at + 1;
        this.lastCell = cell;
        this.refresh();
        return true;
      }
      if (puz.blocked[cell]) return false;

      const d = R.dirOf(puz.cols, head, cell);
      if (d < 0) return false;
      const st = this.state;

      if (puz.bridge[cell]) {
        const far = R.step(puz.cols, puz.rows, cell, d);
        if (far < 0 || puz.blocked[far] || puz.bridge[far] || puz.portal[far] >= 0) return false;
        if (!R.axisFree(st, cell, d, colour)) return false;
        if (!R.canLand(puz, st, far, colour)) return false;
        path.push(cell, far);
        this.lastCell = far;
        Sound.bridge();
        Render.burst(cell, puz, Render.dotColour(colour), 4);
        this.refresh();
        this.checkPair(colour);
        return far;
      }

      if (puz.portal[cell] >= 0) {
        const mate = puz.portal[cell];
        if (mate < 0 || st.own[mate] !== -1 && st.own[mate] !== colour) return false;
        if (mate === head) return false;
        path.push(cell, mate);
        this.lastCell = mate;
        Sound.portal();
        Render.burst(mate, puz, Render.dotColour(colour), 6);
        this.refresh();
        this.checkPair(colour);
        return mate;
      }

      if (!R.canLand(puz, st, cell, colour)) {
        if (puz.dots[cell] === undefined) Sound.error();
        return false;
      }
      path.push(cell);
      this.lastCell = cell;
      this.refresh();
      this.checkPair(colour);
      return true;
    },

    checkPair: function (colour) {
      const pair = this.puz.pairs[colour];
      if (!R.pairDone(this.puz, this.paths, pair)) return;
      const cells = this.paths[colour];
      const end = cells[cells.length - 1];
      const now = Date.now();
      this.combo = (now - this.lastPairAt < 6500) ? this.combo + 1 : 1;
      this.lastPairAt = now;
      if (this.combo >= 3) {
        this.feverUntil = now + 5000;
        Sound.fever();
      }
      Sound.connect(this.combo);
      Sound.vibrate(12);
      Render.burst(end, this.puz, Render.dotColour(colour), 10);
      if (this.onPair) this.onPair(colour, this.combo);
      this.dragging = false;
      this.lastCell = -1;
      this.checkWin();
    },

    up: function () {
      this.dragging = false;
      this.lastCell = -1;
    },

    refresh: function () {
      this.state = R.rebuild(this.puz, this.paths);
    },

    countPairs: function () {
      return R.doneCount(this.puz, this.paths);
    },

    freeCells: function () {
      return this.puz.validCount - this.state.covered;
    },

    checkWin: function () {
      if (this.over) return;
      if (!R.solved(this.puz, this.paths)) return;
      this.over = true;
      this.dragging = false;
      this.elapsed = Math.round((Date.now() - this.startedAt) / 1000);
      Sound.win();
      Sound.vibrate(28);
      this.puz.pairs.forEach(function (p) {
        Render.burst(p.a, this.puz, Render.dotColour(p.c), 10);
        Render.burst(p.b, this.puz, Render.dotColour(p.c), 10);
      }, this);
      const self = this;
      setTimeout(function () { if (self.onWin) self.onWin(self.summary()); }, 420);
    },

    summary: function () {
      const time = this.elapsed;
      const stage = this.stage;
      const par = stage.par || this.puz.validCount;
      let stars = 1;
      const target = Math.max(20, Math.round(par * 2.4));
      if (this.boostersUsed === 0 && time <= target) stars = 3;
      else if (this.boostersUsed === 0 || time <= target) stars = 2;
      return {
        stageId: stage.id,
        mode: this.mode,
        time: time,
        stars: stars,
        combo: this.combo,
        boosters: this.boostersUsed,
        pairs: this.puz.pairs.length,
        perfect: this.boostersUsed === 0 && this.combo >= this.puz.pairs.length
      };
    },

    /* ---- boosters ------------------------------------------------------- */
    hint: function () {
      if (this.over) return false;
      if (!this.stage.sol) return false;
      const self = this;
      let target = null;
      for (let i = 0; i < this.puz.pairs.length; i++) {
        if (!R.pairDone(this.puz, this.paths, this.puz.pairs[i])) { target = this.puz.pairs[i]; break; }
      }
      if (!target) return false;
      const entry = this.stage.sol.filter(function (e) { return e.c === target.c; })[0];
      if (!entry) return false;
      const cells = entry.p.map(function (p) { return p[1] * self.puz.cols + p[0]; });
      this.paths[target.c] = cells;
      this.boostersUsed++;
      this.refresh();
      Render.burst(cells[0], this.puz, Render.dotColour(target.c), 8);
      Sound.coin();
      this.checkWin();
      return true;
    },

    clearPath: function () {
      if (this.over) return false;
      let target = this.active;
      if (target < 0 || !this.paths[target] || !this.paths[target].length) {
        const keys = Object.keys(this.paths).filter(function (k) {
          return this.paths[k] && this.paths[k].length;
        }, this);
        if (!keys.length) return false;
        target = +keys[keys.length - 1];
      }
      this.paths[target] = [];
      this.boostersUsed++;
      this.refresh();
      Sound.tap();
      return true;
    },

    preview: function () {
      if (this.over || !this.stage.sol) return false;
      this.previewUntil = Date.now() + 5000;
      this.boostersUsed++;
      Sound.portal();
      return true;
    },

    /* ---- loop ----------------------------------------------------------- */
    loop: function () {
      const self = this;
      if (this.raf) cancelAnimationFrame(this.raf);
      let prev = 0;
      const frame = function (ts) {
        if (!self.puz || !self.ctx) return;
        const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
        prev = ts;
        Render.tick(dt);
        const preview = Date.now() < self.previewUntil;
        Render.draw(self.ctx, self.puz, self.state, self.paths, { preview: preview });
        if (!self.over) self.timerElapsed();
        self.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
    },

    timerElapsed: function () {
      const t = Math.round((Date.now() - this.startedAt) / 1000);
      if (t !== this.elapsed) {
        this.elapsed = t;
        if (this.onTick) this.onTick(t);
      }
    },

    stop: function () {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.puz = null;
      this.paths = {};
    }
  };

  global.Game = Game;
})(window);
