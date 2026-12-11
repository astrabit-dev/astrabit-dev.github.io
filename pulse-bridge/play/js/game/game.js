/* Pulse Bridge — play loop: tap/drag bridges, gimmicks, boosters, win. */
(function (global) {
  'use strict';

  var R = global.Rules;

  function key(a, b) { return a < b ? a + ':' + b : b + ':' + a; }

  var Game = {
    board: null,
    stage: null,
    values: null,
    mode: 'campaign',
    canvas: null,
    ctx: null,
    selected: -1,
    dragging: false,
    dragFrom: -1,
    history: [],
    startedAt: 0,
    elapsed: 0,
    streak: 0,
    bestStreak: 0,
    feverUntil: 0,
    boostersUsed: 0,
    over: false,
    lockTouch: false,
    onWin: null,
    onHud: null,
    raf: null,
    hintEdge: -1,
    hintIsland: -1,
    hintUntil: 0,
    flashIslands: [],
    flashUntil: 0,
    lastError: 0,
    shake: 0,
    bridgesBuilt: 0,

    start: function (stage, mode, hooks) {
      this.stage = stage;
      this.board = R.parse(stage);
      this.mode = mode || 'campaign';
      this.values = R.fresh(this.board);
      this.selected = -1;
      this.dragging = false;
      this.dragFrom = -1;
      this.history = [];
      this.over = false;
      this.streak = 0;
      this.bestStreak = 0;
      this.feverUntil = 0;
      this.boostersUsed = 0;
      this.hintEdge = -1;
      this.hintIsland = -1;
      this.flashIslands = [];
      this.bridgesBuilt = 0;
      this.elapsed = 0;
      this.startedAt = Date.now();
      this.onWin = hooks && hooks.onWin;
      this.onHud = hooks && hooks.onHud;
      Render.particles.length = 0;
      Render.pulseAt = {};
      Render.skin = Store.data.skin || 'pulse';
      this.bindCanvas();
      this.ctx = Render.resize(this.canvas, this.board);
      this.hud();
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
        ev.preventDefault();
        var p = pos(ev);
        if (self.dragging) self.move(p.x, p.y);
      });
      function up() {
        self.dragging = false;
        self.dragFrom = -1;
      }
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('pointerleave', up);
      this._bound = true;
    },

    relayout: function () {
      if (!this.board) return;
      this.ctx = Render.resize(this.canvas, this.board);
    },

    degrees: function () {
      var d = [];
      for (var i = 0; i < this.board.n; i++) d.push(R.degree(this.board, this.values, i));
      return d;
    },

    down: function (px, py) {
      if (this.over) return;
      var i = Render.hitIsland(px, py, this.board);
      if (i < 0) { this.selected = -1; this.hud(); return; }
      var prev = this.selected;
      this.dragging = true;
      this.dragFrom = i;
      if (prev >= 0 && prev !== i) {
        if (R.edgeOf(this.board, prev, i) >= 0) {
          this.toggle(prev, i);
          this.dragFrom = i;
          this.selected = -1;
          return;
        }
      }
      this.selected = (prev === i) ? -1 : i;
      Sound.tap();
      this.hud();
    },

    move: function (px, py) {
      if (!this.dragging || this.dragFrom < 0) return;
      var i = Render.hitIsland(px, py, this.board);
      if (i < 0 || i === this.dragFrom) return;
      if (R.edgeOf(this.board, this.dragFrom, i) >= 0) {
        this.toggle(this.dragFrom, i);
        if (!this.over) {
          this.dragFrom = i;
          this.selected = i;
          this.hud();
        }
      }
    },

    toggle: function (a, c) {
      var b = this.board;
      var e = R.edgeOf(b, a, c);
      if (e < 0) return false;
      if (b.locked[e] !== undefined) {
        this.error('locked');
        return false;
      }
      var cur = this.values[e];
      var next = cur >= b.maxcap[e] ? 0 : cur + 1;
      if (next > 0 && !R.canSet(b, this.values, e, next)) {
        this.error('sum');
        return false;
      }
      this.setEdge(e, next);
      return true;
    },

    setEdge: function (e, value) {
      var b = this.board;
      var before = [];
      for (var i = 0; i < b.n; i++) before.push(R.degree(b, this.values, i));
      this.history.push([e, this.values[e]]);
      if (this.history.length > 120) this.history.shift();
      this.values[e] = value;
      var a = b.edges[e][0], c = b.edges[e][1];
      var pa = Render.center(a, b), pc = Render.center(c, b);
      var th = Render.def();
      if (value > 0) {
        Render.pulseAt[e] = Render.pulse;
        Sound.bridge(value);
        Sound.vibrate(8);
        this.bridgesBuilt++;
        this.streak++;
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;
        if (this.streak > 0 && this.streak % 8 === 0) {
          this.feverUntil = Date.now() + 6000;
          Sound.fever();
        }
        Render.burst((pa.x + pc.x) / 2, (pa.y + pc.y) / 2, th.hot, 5, 0.7);
      } else {
        Sound.remove();
        this.streak = 0;
      }
      for (var k = 0; k < 2; k++) {
        var idx = k === 0 ? a : c;
        var deg = R.degree(b, this.values, idx);
        var was = before[idx];
        if (deg === b.islands[idx].num && was !== deg) {
          Render.burstIsland(idx, b, th.gold, 12);
          Sound.satisfied(true);
          Sound.vibrate(14);
        }
      }
      this.hud();
      this.checkWin();
    },

    error: function (why) {
      var now = Date.now();
      if (now - this.lastError > 110) {
        this.lastError = now;
        this.streak = 0;
        this.shake = 1;
        Sound.error();
        Sound.vibrate(10);
      }
    },

    /* ---- boosters -------------------------------------------------- */
    hint: function () {
      if (this.over || !this.stage.sol) return false;
      var b = this.board;
      var target = null;
      for (var k = 0; k < this.stage.sol.length; k++) {
        var a = this.stage.sol[k][0], c = this.stage.sol[k][1], v = this.stage.sol[k][2];
        var e = R.edgeOf(b, a, c);
        if (e < 0) continue;
        if (this.values[e] !== v) { target = [e, v, a, c]; break; }
      }
      if (!target) {
        // everything matches the recorded network: point at a stray bridge
        for (var e2 = 0; e2 < b.edges.length; e2++) {
          if (this.values[e2] > 0 && b.locked[e2] === undefined) {
            var want = 0;
            for (var s = 0; s < this.stage.sol.length; s++) {
              if (R.edgeOf(b, this.stage.sol[s][0], this.stage.sol[s][1]) === e2) want = this.stage.sol[s][2];
            }
            target = [e2, want, b.edges[e2][0], b.edges[e2][1]];
            break;
          }
        }
      }
      if (!target) return false;
      var e3 = target[0], val = target[1];
      // a hint writes the right value even if the sum guard would refuse it
      this.history.push([e3, this.values[e3]]);
      this.values[e3] = val;
      this.hintEdge = e3;
      this.hintIsland = target[2];
      this.hintUntil = Date.now() + 5200;
      Render.pulseAt[e3] = Render.pulse;
      this.boostersUsed++;
      Sound.hint();
      Sound.vibrate(12);
      Render.burstIsland(target[2], b, Render.def().gold, 10);
      this.hud();
      this.checkWin();
      return true;
    },

    undo: function () {
      if (this.over) return false;
      while (this.history.length) {
        var last = this.history.pop();
        if (this.board.locked[last[0]] !== undefined) continue;
        if (this.values[last[0]] === last[1]) continue;
        this.values[last[0]] = last[1];
        this.boostersUsed++;
        this.streak = 0;
        Sound.remove();
        this.hud();
        return true;
      }
      return false;
    },

    check: function () {
      if (this.over) return -1;
      var b = this.board, d = this.degrees();
      var bad = [];
      for (var i = 0; i < b.n; i++) {
        if (d[i] < b.islands[i].num) bad.push(i);
      }
      // islands cut off from the main network also count as problems
      var parent = [];
      for (var j = 0; j < b.n; j++) parent.push(j);
      function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
      for (var e = 0; e < b.edges.length; e++) {
        if (this.values[e] > 0) {
          var ra = find(b.edges[e][0]), rb = find(b.edges[e][1]);
          if (ra !== rb) parent[rb] = ra;
        }
      }
      var groups = {};
      for (var k = 0; k < b.n; k++) {
        var root = find(k);
        if (!groups[root]) groups[root] = [];
        groups[root].push(k);
      }
      var roots = Object.keys(groups);
      if (roots.length > 1) {
        roots.sort(function (x, y) { return groups[y].length - groups[x].length; });
        for (var g = 1; g < roots.length; g++) {
          bad = bad.concat(groups[roots[g]]);
        }
      }
      bad = bad.filter(function (v, idx, arr) { return arr.indexOf(v) === idx; });
      this.flashIslands = bad;
      this.flashUntil = Date.now() + 3600;
      this.boostersUsed++;
      Sound.check();
      this.hud();
      return bad.length;
    },

    /* ---- win ------------------------------------------------------- */
    checkWin: function () {
      if (this.over) return;
      if (!R.solved(this.board, this.values)) return;
      this.over = true;
      this.dragging = false;
      this.selected = -1;
      this.elapsed = Math.round((Date.now() - this.startedAt) / 1000);
      Sound.win();
      Sound.vibrate(32);
      var th = Render.def();
      for (var i = 0; i < this.board.n; i++) Render.burstIsland(i, this.board, th.gold, 10);
      var self = this;
      setTimeout(function () { if (self.onWin) self.onWin(self.summary()); }, 480);
      this.hud();
    },

    summary: function () {
      var par = this.stage.par || 1;
      var time = this.elapsed;
      var target = par * 5 + 16;
      var stars = 1;
      if (this.boostersUsed === 0 && time <= target) stars = 3;
      else if (this.boostersUsed === 0 || time <= target) stars = 2;
      var fever = Date.now() < this.feverUntil;
      var bridges = 0;
      for (var e = 0; e < this.values.length; e++) bridges += this.values[e];
      var coins = 10 + stars * 5 + (fever ? 8 : 0) + (this.boostersUsed === 0 ? 4 : 0);
      var anchors = 0;
      for (var lk in this.board.locked) {
        if (Object.prototype.hasOwnProperty.call(this.board.locked, lk)) anchors++;
      }
      return {
        stageId: this.stage.id,
        mode: this.mode,
        time: time,
        stars: stars,
        coins: coins,
        islands: this.board.n,
        bridges: bridges,
        anchors: anchors,
        boosters: this.boostersUsed,
        streak: this.bestStreak,
        fever: !!fever,
        perfect: this.boostersUsed === 0 && time <= target
      };
    },

    hud: function () {
      if (!this.board) return;
      if (this.onHud) this.onHud(this.degrees());
    },

    /* ---- loop ------------------------------------------------------ */
    loop: function () {
      var self = this;
      if (this.raf) cancelAnimationFrame(this.raf);
      var prev = 0;
      function frame(ts) {
        if (!self.board || !self.ctx) return;
        var dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
        prev = ts;
        Render.tick(dt);
        if (self.shake > 0) self.shake = Math.max(0, self.shake - dt * 4);
        if (Date.now() > self.hintUntil) { self.hintEdge = -1; self.hintIsland = -1; }
        if (Date.now() > self.flashUntil) self.flashIslands = [];
        var ctx = self.ctx;
        if (self.shake > 0) {
          ctx.save();
          ctx.translate(Math.sin(ts / 22) * 2 * self.shake, 0);
        }
        Render.draw(ctx, self.board, self.values, {
          selected: self.selected,
          degrees: self.degrees(),
          hintEdge: self.hintEdge,
          hintIsland: self.hintIsland,
          flashIslands: self.flashIslands,
          won: self.over
        });
        if (self.shake > 0) ctx.restore();
        if (!self.over) {
          var t = Math.round((Date.now() - self.startedAt) / 1000);
          if (t !== self.elapsed) {
            self.elapsed = t;
            if (self.onHud) self.onHud(null);
          }
        }
        self.raf = requestAnimationFrame(frame);
      }
      this.raf = requestAnimationFrame(frame);
    },

    stop: function () {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
      this.board = null;
      this.values = null;
    }
  };

  global.Game = Game;
})(window);
