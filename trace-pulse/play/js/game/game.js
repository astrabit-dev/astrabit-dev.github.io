/* Trace Pulse — play loop: one-line dragging, portals, boosters, win. */
(function (global) {
  'use strict';

  var R = global.Rules;

  var Game = {
    puz: null,
    stage: null,
    st: null,
    mode: 'campaign',
    canvas: null,
    ctx: null,
    dragging: false,
    startedAt: 0,
    elapsed: 0,
    timer: null,
    streak: 0,
    bestStreak: 0,
    feverUntil: 0,
    boostersUsed: 0,
    over: false,
    onWin: null,
    onCharge: null,
    onTick: null,
    raf: null,
    hintUntil: 0,
    lastError: 0,
    shake: 0,

    start: function (stage, mode, hooks) {
      this.stage = stage;
      this.puz = R.parse(stage);
      this.mode = mode || 'campaign';
      this.st = R.fresh(this.puz);
      this.dragging = false;
      this.over = false;
      this.streak = 0;
      this.bestStreak = 0;
      this.feverUntil = 0;
      this.boostersUsed = 0;
      this.hintUntil = 0;
      this.elapsed = 0;
      this.startedAt = Date.now();
      this.onWin = hooks && hooks.onWin;
      this.onCharge = hooks && hooks.onCharge;
      this.onTick = hooks && hooks.onTick;
      Render.particles.length = 0;
      Render.hint = [];
      Render.skin = Store.data.skin || 'pulse';
      this.bindCanvas();
      this.ctx = Render.resize(this.canvas, this.puz);
      this.loop();
    },

    bindCanvas: function () {
      var canvas = document.getElementById('board');
      this.canvas = canvas;
      if (this._bound) return;
      var self = this;
      function pos(ev) {
        var rect = canvas.getBoundingClientRect();
        return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
      }
      canvas.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        Sound.unlock();
        var p = pos(ev);
        self.down(p.x, p.y);
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      });
      canvas.addEventListener('pointermove', function (ev) {
        if (!self.dragging) return;
        ev.preventDefault();
        var p = pos(ev);
        self.move(p.x, p.y);
      });
      function up() {
        if (!self.dragging) return;
        self.dragging = false;
      }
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
      var cell = Render.cellAt(px, py, this.puz);
      if (cell < 0) return;
      var path = this.st.path;
      if (cell === this.puz.start && path.length === 1) {
        this.dragging = true;
        Sound.tap();
        return;
      }
      if (cell === path[path.length - 1]) {
        this.dragging = true;
        return;
      }
      var at = path.indexOf(cell);
      if (at >= 0 && this.st.counts[cell] >= this.puz.need[cell]) {
        this.truncate(at);
        this.dragging = true;
      } else if (at < 0 && cell === this.puz.start) {
        this.dragging = true;
      }
    },

    move: function (px, py) {
      if (!this.dragging) return;
      var cell = Render.cellAt(px, py, this.puz);
      if (cell < 0) return;
      var path = this.st.path;
      if (cell === path[path.length - 1]) return;
      var at = path.indexOf(cell);
      if (at >= 0 && this.st.counts[cell] >= this.puz.need[cell]) {
        this.truncate(at);
        return;
      }
      var err = R.push(this.puz, this.st, cell);
      if (err) {
        if (err !== 'same' && Date.now() - this.lastError > 90) {
          this.lastError = Date.now();
          this.streak = 0;
          this.shake = 1;
          Sound.error();
          Sound.vibrate(8);
        }
        return;
      }
      Sound.step(this.streak);
      Sound.vibrate(6);
      Render.burst(cell, this.puz, Render.def().hot, 4);
      if (this.streak > 0 && this.streak % 12 === 0) {
        this.feverUntil = Date.now() + 6000;
        Sound.fever();
      }
      this.streak++;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      var jumped = path.length > 1 && this.puz.portal[path[path.length - 2]] === cell;
      if (jumped) {
        Sound.portal();
        Render.burst(cell, this.puz, Render.def().warm, 8);
      }
      if (this.onCharge) this.onCharge(this.countCharged());
      this.checkWin();
    },

    truncate: function (at) {
      var path = this.st.path;
      if (at < 0 || at >= path.length - 1) return;
      for (var k = path.length - 1; k > at; k--) {
        var c = path[k];
        this.st.counts[c]--;
        this.st.filled--;
        path.pop();
      }
      this.st.progress = 0;
      for (var j = 1; j < path.length; j++) {
        var w = this.puz.waypoint[path[j]];
        if (w) this.st.progress = w;
      }
      var head = path[path.length - 1];
      this.st.jumped = path.length > 1 && this.puz.portal[path[path.length - 2]] === head;
      Sound.back();
      if (this.onCharge) this.onCharge(this.countCharged());
    },

    countCharged: function () {
      return this.st ? this.st.filled : 0;
    },

    /* ---- boosters -------------------------------------------------- */
    hint: function () {
      if (this.over || !this.puz.sol || !this.puz.sol.length) return false;
      var sol = this.puz.sol, path = this.st.path;
      var mismatch = false;
      for (var i = 0; i < path.length; i++) {
        if (sol[i] !== path[i]) { mismatch = true; break; }
      }
      if (mismatch) {
        // the player is on a different branch: point at where the solution starts
        this.hintUntil = Date.now() + 5000;
        Render.hint = sol.slice(0, 3);
      } else {
        this.hintUntil = Date.now() + 5000;
        Render.hint = sol.slice(path.length, path.length + 3);
      }
      this.boostersUsed++;
      Sound.hint();
      return true;
    },

    undo: function () {
      if (this.over) return false;
      var path = this.st.path;
      if (path.length < 2) return false;
      var back = 1;
      if (path.length >= 2 && this.puz.portal[path[path.length - 2]] === path[path.length - 1]) back = 2;
      this.truncate(path.length - 1 - back);
      this.boostersUsed++;
      return true;
    },

    restart: function () {
      if (this.over || this.st.path.length < 2) return false;
      this.boostersUsed++;
      this.st = R.fresh(this.puz);
      this.streak = 0;
      Render.hint = [];
      Sound.back();
      if (this.onCharge) this.onCharge(0);
      return true;
    },

    /* ---- win ------------------------------------------------------- */
    checkWin: function () {
      if (this.over) return;
      if (!R.won(this.puz, this.st)) return;
      this.over = true;
      this.dragging = false;
      this.elapsed = Math.round((Date.now() - this.startedAt) / 1000);
      Sound.win();
      Sound.vibrate(30);
      var path = this.st.path;
      var self = this;
      for (var k = 0; k < path.length; k += 2) {
        Render.burst(path[k], this.puz, Render.def().hot, 6);
      }
      var fever = Date.now() < this.feverUntil;
      setTimeout(function () { if (self.onWin) self.onWin(self.summary(fever)); }, 480);
    },

    summary: function (fever) {
      var par = this.stage.par || this.puz.total;
      var time = this.elapsed;
      var stars = 1;
      var target = Math.round(par * 2.6) + 6;
      if (this.boostersUsed === 0 && time <= target) stars = 3;
      else if (this.boostersUsed === 0 || time <= target) stars = 2;
      var coins = 10 + stars * 5 + (fever ? 8 : 0) + (this.boostersUsed === 0 ? 4 : 0);
      var jumps = 0;
      var path = this.st.path;
      for (var k = 1; k < path.length; k++) {
        if (this.puz.portal[path[k - 1]] === path[k]) jumps++;
      }
      return {
        stageId: this.stage.id,
        mode: this.mode,
        time: time,
        stars: stars,
        coins: coins,
        tiles: this.st.filled,
        jumps: jumps,
        cells: this.puz.active.length,
        boosters: this.boostersUsed,
        streak: this.bestStreak,
        fever: !!fever,
        perfect: this.boostersUsed === 0 && this.bestStreak >= this.puz.active.length
      };
    },

    /* ---- loop ------------------------------------------------------ */
    loop: function () {
      var self = this;
      if (this.raf) cancelAnimationFrame(this.raf);
      var prev = 0;
      function frame(ts) {
        if (!self.puz || !self.ctx) return;
        var dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
        prev = ts;
        Render.tick(dt);
        if (self.shake > 0) self.shake = Math.max(0, self.shake - dt * 4);
        if (Date.now() > self.hintUntil) Render.hint = [];
        var ctx = self.ctx;
        if (self.shake > 0) {
          ctx.save();
          ctx.translate(Math.sin(ts / 22) * 2 * self.shake, 0);
        }
        Render.draw(ctx, self.puz, self.st, { won: self.over });
        if (self.shake > 0) ctx.restore();
        if (!self.over) {
          var t = Math.round((Date.now() - self.startedAt) / 1000);
          if (t !== self.elapsed) {
            self.elapsed = t;
            if (self.onTick) self.onTick(t);
          }
        }
        self.raf = requestAnimationFrame(frame);
      }
      this.raf = requestAnimationFrame(frame);
    },

    stop: function () {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.puz = null;
      this.st = null;
    }
  };

  global.Game = Game;
})(window);
