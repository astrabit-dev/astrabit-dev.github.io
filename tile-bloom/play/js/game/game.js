/* Tile Bloom — play loop: taps, tray, combos, fever, boosters. */
(function (global) {
  'use strict';

  const { Board, TRAY, starsFor } = global.TileRules;

  const Game = {
    canvas: null,
    renderer: null,
    board: null,
    stage: null,
    active: false,
    undoStack: [],
    combo: 0,
    bestCombo: 0,
    feverUntil: 0,
    lastPopAt: 0,
    usedBooster: false,
    finished: false,
    lost: false,
    hintTile: -1,
    raf: 0,
    lastFrame: 0,

    init(canvas) {
      this.canvas = canvas;
      this.renderer = new global.TileRender.Renderer(canvas);
      canvas.addEventListener('pointerdown', (e) => this.onDown(e));
      global.addEventListener('resize', () => this.renderer.resize());
      if (global.ResizeObserver) {
        new ResizeObserver(() => this.renderer.resize()).observe(canvas.parentElement || canvas);
      }
      return this;
    },

    load(stage) {
      this.stage = stage;
      this.board = new Board(stage);
      this.undoStack = [];
      this.combo = 0;
      this.bestCombo = 0;
      this.feverUntil = 0;
      this.usedBooster = false;
      this.finished = false;
      this.lost = false;
      this.hintTile = -1;
      this.renderer.setTheme(global.Store ? Store.data.skin : 'garden');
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
    },

    stop() {
      this.active = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    },

    isActive() { return this.active; },
    level() { return this.stage; },

    frame(dt) {
      this.renderer.step(dt);
      if (!this.board) return;
      this.renderer.draw(this.board, {
        fever: performance.now() < this.feverUntil,
        hint: this.hintTile
      });
    },

    onDown(e) {
      if (!this.active || this.finished) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const i = this.renderer.hit(this.board, x, y);
      this.hintTile = -1;
      if (i < 0) return;
      this.attemptTap(i);
    },

    attemptTap(i) {
      const t = this.board.tiles[i];
      if (this.board.topOf(t.c, t.r) !== i) {
        this.renderer.shake = 0.8;
        Sound.play('deny');
        App.toast(I18n.t('covered'));
        return false;
      }
      if (t.s > this.board.pops) {
        this.renderer.shake = 0.6;
        Sound.play('frozen');
        App.toast(I18n.t(t.s >= 3 ? 'chained' : 'frozen'));
        return false;
      }
      return this.tapTile(i);
    },

    tileScreen(i) {
      const m = this.renderer.metrics(this.board);
      return this.renderer.tilePos(m, this.board.tiles[i]);
    },

    tapTile(i) {
      if (this.finished) return false;
      const before = this.board.isTappable(i, true);
      if (!before) return false;
      this.undoStack.push(this.board.snapshot());
      if (this.undoStack.length > 60) this.undoStack.shift();
      const res = this.board.tap(i, true);
      if (!res) { this.undoStack.pop(); return false; }
      const [sx, sy] = this.tileScreen(i);
      const col = global.TileRender.TYPES[this.board.tiles[i].t % 8].a;
      this.renderer.burst(sx, sy, col, 6, 60);
      Sound.play('drop');
      Bridge.vibrate(8);
      if (res.popped !== null) {
        const now = performance.now();
        this.combo = now - this.lastPopAt < 4500 ? this.combo + 1 : 1;
        this.lastPopAt = now;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        if (this.combo >= 3) this.feverUntil = now + 5000;
        const slot = this.renderer.traySlot(this.board, Math.max(0, this.board.traySize));
        for (let k = 0; k < 3; k++) {
          this.renderer.burst(slot[0] + slot[2] / 2 + (k - 1) * 10, slot[1] + slot[2] / 2,
                              global.TileRender.TYPES[res.popped % 8].a, 9, 150);
        }
        Sound.play('pop');
        if (this.combo >= 3) Sound.play('fever');
        else if (this.combo > 1) Sound.play('combo', this.combo);
        Bridge.vibrate(18);
        this.renderer.pulse = 1;
      }
      this.syncHud();
      if (this.board.traySize >= TRAY) {
        this.finished = true;
        this.lost = true;
        Sound.play('lose');
        setTimeout(() => { if (this.lost) App.onStageFail(); }, 380);
        return true;
      }
      if (this.board.solved()) {
        this.finished = true;
        this.board.wonPeak = this.board.peak;
        this.renderer.celebrate();
        Sound.play('win');
        Bridge.vibrate([0, 24, 40, 24]);
        setTimeout(() => { if (!this.lost) App.onStageClear(this.result()); }, 620);
      }
      return true;
    },

    result() {
      const b = this.board;
      const stars = starsFor(b.peak, b.target);
      return {
        id: b.id,
        kind: b.kind,
        stars,
        peak: b.peak,
        target: b.target,
        tiles: b.n,
        usedBooster: this.usedBooster,
        combo: this.bestCombo,
        fever: this.bestCombo >= 3,
        ice: b.tiles.some((t) => t.s === 1 || t.s === 2),
        lock: b.tiles.some((t) => t.s === 3),
        daily: b.kind === 'daily',
        pops: b.pops
      };
    },

    /* ---------------------------------------------------------- boosters --- */
    undo() {
      if (!this.undoStack.length || this.finished) return false;
      this.board.restore(this.undoStack.pop());
      this.usedBooster = true;
      this.combo = 0;
      this.hintTile = -1;
      this.syncHud();
      Sound.play('ui');
      return true;
    },

    magnet() {
      if (this.finished) return false;
      const i = this.board.hint();
      this.usedBooster = true;
      if (i < 0) { App.toast(I18n.t('no_moves')); return false; }
      this.hintTile = i;
      const ok = this.tapTile(i);
      return ok;
    },

    shuffle() {
      if (this.finished) return false;
      this.usedBooster = true;
      const ok = this.board.shuffle(Math.random);
      Sound.play('shuffle');
      this.renderer.shake = 0.5;
      if (!ok) { App.toast(I18n.t('no_moves')); return false; }
      this.syncHud();
      return true;
    },

    revive() {
      const back = this.board.emptyTray();
      this.lost = false;
      this.finished = false;
      this.combo = 0;
      this.syncHud();
      return back;
    },

    hint() {
      const i = this.board.hint();
      this.hintTile = i;
      return i;
    },

    hud() {
      if (!this.board) return {};
      return {
        left: this.board.remaining(),
        tray: this.board.traySize,
        peak: this.board.peak,
        target: this.board.target,
        combo: this.combo,
        pops: this.board.pops,
        fever: performance.now() < this.feverUntil
      };
    },

    syncHud() {
      if (global.App && App.renderHud) App.renderHud(this.hud());
    },

    debug: {
      solved() { return Game.board ? Game.board.solved() : false; },
      hintMove() { return Game.board ? Game.board.hint() : -1; },
      tap(i) { return Game.tapTile(i); },
      step() {
        const i = Game.board.hint();
        return i >= 0 ? Game.tapTile(i) : false;
      },
      state() { return Game.board ? { lo: Game.board.lo, hi: Game.board.hi } : null; },
      tray() { return Game.board ? Game.board.traySize : -1; },
      peak() { return Game.board ? Game.board.peak : -1; },
      remaining() { return Game.board ? Game.board.remaining() : -1; },
      solveAll() { return Game.board ? Game.board.solve(300000) : null; }
    }
  };

  global.Game = Game;
})(window);
