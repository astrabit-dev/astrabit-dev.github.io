/* Bolt Pop: Screw Jam — play loop: taps, box clears, combos, boosters. */
(function (global) {
  'use strict';

  const COLORS = global.BoltRules.COLORS;

  const Game = {
    canvas: null,
    renderer: null,
    board: null,
    stage: null,
    active: false,
    moves: 0,
    undoStack: [],
    combo: 0,
    bestCombo: 0,
    feverUntil: 0,
    usedBooster: false,
    solvedAt: 0,
    failedAt: 0,
    hintBolt: null,
    lastFrame: 0,
    raf: 0,
    busy: false,

    init(canvas) {
      this.canvas = canvas;
      this.renderer = new global.BoltRender.Renderer(canvas);
      canvas.addEventListener('pointerdown', (e) => this.onDown(e));
      global.addEventListener('resize', () => this.renderer.resize());
      if (global.ResizeObserver) {
        new ResizeObserver(() => this.renderer.resize()).observe(canvas.parentElement || canvas);
      }
      return this;
    },

    load(stage) {
      this.stage = stage;
      this.board = new global.BoltRules.Board(stage);
      this.moves = 0;
      this.undoStack = [];
      this.combo = 0;
      this.bestCombo = 0;
      this.feverUntil = 0;
      this.usedBooster = false;
      this.solvedAt = 0;
      this.failedAt = 0;
      this.hintBolt = null;
      this.busy = false;
      this.renderer.setTheme(global.Store ? Store.data.skin : 'neon');
      this.renderer.resize();
      return this;
    },

    start() {
      this.active = true;
      if (!this.raf) {
        this.lastFrame = performance.now();
        const loop = (t) => {
          const dt = Math.min(0.05, (t - this.lastFrame) / 1000);
          this.lastFrame = t;
          this.frame(dt);
          this.raf = requestAnimationFrame(loop);
        };
        this.raf = requestAnimationFrame(loop);
      }
      this.syncHud();
      return this;
    },

    stop() {
      this.active = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      return this;
    },

    isActive() { return this.active && !!this.board && !this.solvedAt; },
    level() { return this.stage; },
    hudObject() { return this.board; },

    frame(dt) {
      this.renderer.step(dt);
      if (!this.board) return;
      this.renderer.draw(this.board, { hintBolt: this.hintBolt ? this.hintBolt.id : -1 });
    },

    /* ------------------------------------------------------------- input --- */
    hitTest(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const r = this.renderer.boltR * 1.7;
      let best = null;
      let bd = r;
      this.board.bolts.forEach((b) => {
        if (b.removed) return;
        const [px, py] = this.renderer.toScreen([b.x, b.y]);
        const d = Math.hypot(px - x, py - y);
        if (d < bd) { bd = d; best = b; }
      });
      return best;
    },

    onDown(e) {
      if (!this.active || !this.board || this.solvedAt || this.failedAt) return;
      const b = this.hitTest(e.clientX, e.clientY);
      if (!b) return;
      this.hintBolt = null;
      if (!this.board.clickable(b)) {
        const [px, py] = this.renderer.toScreen([b.x, b.y]);
        this.renderer.burst(px, py, '#8899bb', 4);
        if (global.Sound) Sound.play('locked');
        if (global.App) App.toast(global.I18n.t('bolt_covered'));
        return;
      }
      this.tapBolt(b);
    },

    tapBolt(b) {
      const snap = this.board.snapshot();
      const res = this.board.tap(b);
      if (!res.ok) {
        if (global.Sound) Sound.play('deny');
        if (global.App) App.toast(global.I18n.t(res.reason === 'full' ? 'holding_full' : 'bolt_covered'));
        return false;
      }
      this.undoStack.push(snap);
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.moves++;
      this.applyEvents(res.events, b);
      this.syncHud();
      if (res.dead) this.onFailed();
      else if (res.solved) this.onSolved();
      return true;
    },

    applyEvents(events, sourceBolt) {
      let boxed = 0;
      events.forEach((ev) => {
        if (ev.type === 'crack') {
          const [x, y] = this.renderer.toScreen([ev.x, ev.y]);
          this.renderer.burst(x, y, '#bfefff', 10);
          if (global.Sound) Sound.play('crack');
          if (global.Bridge) Bridge.vibrate(10);
        } else if (ev.type === 'box' || ev.type === 'pour') {
          boxed++;
          const k = ev.k;
          const r = this.renderer.boxRect(k);
          const [bx, by] = this.renderer.toScreen([(ev.bolt && ev.bolt.x) || 0.5, (ev.bolt && ev.bolt.y) || 0.5]);
          const to = [r.x + r.w * (0.24 + ((ev.fill - 1) % 3) * 0.26), r.y + r.h * 0.6];
          if (ev.type === 'box' && ev.bolt && ev.bolt.x !== undefined) {
            this.renderer.fly({ id: ev.bolt.id }, [bx, by], to);
          }
          this.renderer.burst(to[0], to[1], COLORS[ev.color], 5);
          if (global.Sound) Sound.play('place');
          if (global.Bridge) Bridge.vibrate(8);
        } else if (ev.type === 'hold') {
          if (global.Sound) Sound.play('hold');
        } else if (ev.type === 'clear') {
          const r = this.renderer.boxRect(ev.k);
          this.combo++;
          this.bestCombo = Math.max(this.bestCombo, this.combo);
          if (this.combo >= 3) this.feverUntil = performance.now() + 5000;
          this.renderer.burst(r.x + r.w / 2, r.y + r.h / 2, COLORS[ev.color], 22 + this.combo * 4);
          if (global.Sound) Sound.play(this.combo >= 3 ? 'fever' : 'boxclear', this.combo);
          if (global.Bridge) Bridge.vibrate([0, 18, 30, 18]);
          this.syncHud();
        } else if (ev.type === 'fall') {
          this.renderer.fallPlate(ev.z);
          const p = this.board.plates[ev.z];
          const [fx, fy] = this.renderer.toScreen([p.x + p.w / 2, p.y + p.h / 2]);
          this.renderer.burst(fx, fy, this.renderer.theme.accent, 16);
          if (global.Sound) Sound.play('fall');
          if (global.Bridge) Bridge.vibrate(24);
        }
      });
      if (boxed > 1) this.combo++;
    },

    onSolved() {
      if (this.solvedAt) return;
      this.solvedAt = performance.now();
      this.renderer.celebrate();
      if (global.Sound) Sound.play('win');
      if (global.Bridge) Bridge.vibrate([0, 24, 40, 24]);
      const board = this.board;
      const peak = board.peekHolding;
      const stars = global.BoltRules.starsFor({ holdingPeak: peak, usedBooster: this.usedBooster });
      const result = {
        id: board.id,
        moves: this.moves,
        par: board.par,
        stars,
        perfect: peak <= 2 && !this.usedBooster,
        holdingPeak: peak,
        usedBooster: this.usedBooster,
        combo: this.bestCombo,
        fever: this.bestCombo >= 3,
        ice: board.bolts.some((b) => board.stage.bolts[b.id].ice > 0),
        mystery: board.bolts.some((b) => b.mystery),
        daily: board.kind === 'daily'
      };
      setTimeout(() => {
        if (this.solvedAt && global.App) App.onStageClear(result);
      }, 820);
    },

    onFailed() {
      if (this.failedAt || this.solvedAt) return;
      this.failedAt = performance.now();
      if (global.Sound) Sound.play('fail');
      if (global.Bridge) Bridge.vibrate([0, 40, 60, 40]);
      setTimeout(() => {
        if (this.failedAt && global.App) App.onStageFail();
      }, 500);
    },

    /* ---------------------------------------------------------- boosters --- */
    undo() {
      if (!this.undoStack.length) return false;
      this.board.restore(this.undoStack.pop());
      this.moves = Math.max(0, this.moves - 1);
      this.usedBooster = true;
      this.combo = 0;
      this.hintBolt = null;
      this.failedAt = 0;
      this.syncHud();
      if (global.Sound) Sound.play('undo');
      return true;
    },

    hint() {
      const sol = this.board.solve(30000);
      if (!sol || !sol.length) return false;
      this.hintBolt = this.board.bolts[sol[0]];
      this.usedBooster = true;
      return this.hintBolt;
    },

    resetStage() {
      this.board.restart();
      this.moves = 0;
      this.undoStack = [];
      this.combo = 0;
      this.usedBooster = true;
      this.solvedAt = 0;
      this.failedAt = 0;
      this.hintBolt = null;
      this.syncHud();
      return true;
    },

    /* Extra Slot: +1 holding slot for this stage. */
    extraSlot() {
      this.board.addCap(1);
      this.usedBooster = true;
      this.syncHud();
      if (global.Sound) Sound.play('coin');
      return true;
    },

    /* Magnet: fills the left-most open box instantly. */
    magnet() {
      const res = this.board.magnet();
      if (!res.ok) return false;
      this.usedBooster = true;
      this.applyEvents(res.events);
      this.syncHud();
      if (res.solved) this.onSolved();
      else if (res.dead) this.onFailed();
      return true;
    },

    /* Drill: rips out the first blocked or iced bolt. */
    drill() {
      const res = this.board.drill();
      if (!res.ok) return false;
      this.usedBooster = true;
      this.applyEvents(res.events);
      this.syncHud();
      if (res.solved) this.onSolved();
      else if (res.dead) this.onFailed();
      return true;
    },

    /* --------------------------------------------------------------- hud --- */
    hud() {
      if (!this.board) return { moves: 0, par: 0, holding: 0, cap: 5, boxes: 0, combo: 0 };
      const b = this.board;
      const filled = b.bolts.length - b.remaining();
      return {
        moves: this.moves,
        par: b.par,
        holding: b.holding.length,
        cap: b.cap,
        taken: filled,
        total: b.bolts.length,
        boxes: b.qpos,
        combo: this.combo,
        fever: performance.now() < this.feverUntil
      };
    },

    syncHud() {
      if (global.App && App.renderHud) App.renderHud(this.hud());
    },

    debug: {
      solved() { return Game.board ? Game.board.remaining() === 0 : false; },
      dead() { return Game.board ? Game.board.dead() : false; },
      remaining() { return Game.board ? Game.board.remaining() : -1; },
      hint() { return Game.board ? Game.board.solve(30000) : null; },
      play(id) { return Game.tapBolt(Game.board.bolts[id]); },
      clickable() {
        return Game.board ? Game.board.bolts.filter((b) => Game.board.clickable(b)).map((b) => b.id) : [];
      },
      playAll() {
        /* clears the stage through the shipped rules, one tap at a time */
        const sol = Game.board.solve(30000);
        if (!sol) return -1;
        sol.forEach((id) => {
          for (let k = 0; k < 2; k++) {
            const b = Game.board.bolts[id];
            if (b.removed || Game.failedAt) return;
            if (Game.board.clickable(b)) Game.tapBolt(b);
          }
        });
        return Game.board.remaining();
      },
      state() { return Game.board ? Game.board.snapshot() : null; }
    }
  };

  global.Game = Game;
})(window);
