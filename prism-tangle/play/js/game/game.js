/* Prism Tangle — play loop: drag/swap input, combos, boosters. */
(function (global) {
  'use strict';

  const { Board, starsFor } = global.PrismRules;

  const Game = {
    canvas: null,
    renderer: null,
    board: null,
    stage: null,
    active: false,
    moves: 0,
    undoStack: [],
    dragged: null,
    selected: null,
    dragPos: null,
    hoverSlot: null,
    combo: 0,
    bestCombo: 0,
    feverUntil: 0,
    usedBooster: false,
    solvedAt: 0,
    hintMove: null,
    lastFrame: 0,
    raf: 0,

    init(canvas) {
      this.canvas = canvas;
      this.renderer = new global.PrismRender.Renderer(canvas);
      canvas.addEventListener('pointerdown', (e) => this.onDown(e));
      canvas.addEventListener('pointermove', (e) => this.onMove(e));
      canvas.addEventListener('pointerup', (e) => this.onUp(e));
      canvas.addEventListener('pointercancel', (e) => this.onUp(e));
      global.addEventListener('resize', () => this.renderer.resize());
      if (global.ResizeObserver) {
        new ResizeObserver(() => this.renderer.resize()).observe(canvas.parentElement || canvas);
      }
      return this;
    },

    load(stage) {
      this.stage = stage;
      this.board = new Board(stage);
      this.moves = 0;
      this.undoStack = [];
      this.dragged = null;
      this.selected = null;
      this.combo = 0;
      this.bestCombo = 0;
      this.feverUntil = 0;
      this.usedBooster = false;
      this.hintMove = null;
      this.solvedAt = 0;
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
    },

    stop() {
      this.active = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    },

    isActive() {
      return this.active;
    },

    level() {
      return this.stage;
    },

    frame(dt) {
      this.renderer.step(dt);
      if (!this.board) return;
      const dragNode = this.dragged;
      this.renderer.draw(this.board, {
        drag: dragNode ? { node: dragNode } : null,
        selected: this.selected,
        targetSlot: this.hoverSlot,
        trail: this.board.crossings() === 0,
        hintMove: this.hintMove
      });
      if (dragNode) {
        // keep the dragged node under the finger
        const [x, y] = this.renderer.toScreen(this.dragPos);
        const ctx = this.renderer.ctx;
        const p = this.board.pos(dragNode);
        const from = this.renderer.toScreen(p);
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = this.renderer.theme.node;
        ctx.beginPath();
        ctx.arc(from[0], from[1], this.renderer.nodeRadius() * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        this.renderer.drawNodeShape(ctx, x, y, this.renderer.nodeRadius() * 1.15,
                                     this.board.nodes[dragNode], this.renderer.theme, true, 1);
      }
    },

    /* ---------------------------------------------------------- input --- */
    nearestSlot(pos, maxDist) {
      let best = -1;
      let bd = maxDist;
      this.board.slots.forEach((p, i) => {
        const d = Math.hypot(p[0] - pos[0], p[1] - pos[1]);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    },

    nearestNode(pos, maxDist) {
      let best = -1;
      let bd = maxDist;
      this.board.nodes.forEach((meta, n) => {
        const p = this.board.pos(n);
        const d = Math.hypot(p[0] - pos[0], p[1] - pos[1]);
        if (d < bd) { bd = d; best = n; }
      });
      return best;
    },

    localPos(e) {
      const rect = this.canvas.getBoundingClientRect();
      return this.renderer.fromScreen(e.clientX - rect.left, e.clientY - rect.top);
    },

    onDown(e) {
      if (!this.active || this.board.crossings() === 0) return;
      const p = this.localPos(e);
      const R = this.renderer.nodeRadius();
      const scale = Math.min(...this.renderer.box().slice(0, 2));
      const hit = this.nearestNode(p, (R * 1.6) / scale);
      this.hintMove = null;
      if (hit >= 0) {
        if (this.board.nodes[hit].pinned) {
          this.renderer.shake = 1;
          global.Sound && Sound.play('locked');
          global.App && App.toast(global.I18n.t('node_pinned'));
          return;
        }
        this.dragged = hit;
        this.dragPos = p;
        this.selected = hit;
        this.canvas.setPointerCapture && this.canvas.setPointerCapture(e.pointerId);
        global.Sound && Sound.play('pick');
      } else if (this.selected !== null) {
        const slot = this.nearestSlot(p, (R * 1.9) / scale);
        if (slot >= 0) this.tryMove(this.selected, slot);
      }
    },

    onMove(e) {
      if (!this.active) return;
      const p = this.localPos(e);
      if (this.dragged === null) return;
      this.dragPos = p;
      const R = this.renderer.nodeRadius();
      const scale = Math.min(...this.renderer.box().slice(0, 2));
      this.hoverSlot = this.nearestSlot(p, (R * 1.9) / scale);
    },

    onUp(e) {
      if (!this.active) return;
      if (this.dragged === null) return;
      const node = this.dragged;
      this.dragged = null;
      const p = this.localPos(e);
      const R = this.renderer.nodeRadius();
      const scale = Math.min(...this.renderer.box().slice(0, 2));
      const slot = this.nearestSlot(p, (R * 2.1) / scale);
      this.hoverSlot = null;
      if (slot >= 0 && slot !== this.board.state[node]) {
        const ok = this.tryMove(node, slot);
        if (!ok) this.selected = null;
      }
    },

    tryMove(node, slot) {
      const mv = { node, slot };
      if (!this.board.isLegal(mv)) {
        this.renderer.shake = 1;
        global.Sound && Sound.play('deny');
        this.selected = null;
        return false;
      }
      this.undoStack.push(this.board.state.slice());
      const before = this.board.crossings();
      this.board.apply(mv);
      const after = this.board.crossings();
      this.moves++;
      this.selected = null;
      global.Sound && Sound.play('swap');
      if (global.Bridge) Bridge.vibrate(12);
      if (after < before) {
        this.combo++;
        this.bestCombo = Math.max(this.bestCombo, this.combo);
        if (this.combo >= 3) this.feverUntil = performance.now() + 5000;
        const p = this.board.slots[this.board.state[node]];
        this.renderer.burst(p, this.renderer.theme.glow, 10 + Math.min(18, this.combo * 3));
        global.Sound && Sound.play('combo', Math.min(6, this.combo));
      } else if (after > before) {
        this.combo = 0;
        global.Sound && Sound.play('tangle');
      }
      this.syncHud();
      if (after === 0) this.onSolved();
      return true;
    },

    onSolved() {
      if (this.solvedAt) return;
      this.solvedAt = performance.now();
      this.renderer.celebrate();
      global.Sound && Sound.play('win');
      if (global.Bridge) Bridge.vibrate([0, 24, 40, 24]);
      const par = this.board.par;
      const stars = starsFor(this.moves, par);
      const result = {
        id: this.board.id,
        moves: this.moves,
        par,
        stars,
        perfect: par > 0 && this.moves <= par,
        crossings: this.board.startCrossings || 0,
        usedBooster: this.usedBooster,
        combo: this.bestCombo,
        fever: this.bestCombo >= 3,
        pinned: this.board.nodes.some((n) => n.pinned),
        twin: this.board.nodes.some((n) => n.twin !== null),
        daily: this.board.kind === 'daily'
      };
      setTimeout(() => {
        if (this.solvedAt) global.App && App.onStageClear(result);
      }, 900);
    },

    /* -------------------------------------------------------- boosters --- */
    undo() {
      if (!this.undoStack.length) return false;
      this.board.setState(this.undoStack.pop());
      this.moves = Math.max(0, this.moves - 1);
      this.usedBooster = true;
      this.combo = 0;
      this.hintMove = null;
      this.syncHud();
      global.Sound && Sound.play('undo');
      return true;
    },

    hint() {
      const path = this.board.solve(9, 120000);
      if (!path || !path.length) return false;
      const mv = path[0];
      this.hintMove = mv;
      this.usedBooster = true;
      return mv;
    },

    resetStage() {
      this.board.reset();
      this.moves = 0;
      this.undoStack = [];
      this.combo = 0;
      this.usedBooster = true;
      this.solvedAt = 0;
      this.hintMove = null;
      this.syncHud();
      return true;
    },

    hud() {
      if (!this.board) return { moves: 0, par: 0, crossings: 0, combo: 0 };
      return {
        moves: this.moves,
        par: this.board.par,
        crossings: this.board.crossings(),
        combo: this.combo,
        fever: performance.now() < this.feverUntil,
        nodes: this.board.nodes.length
      };
    },

    syncHud() {
      if (global.App && App.renderHud) App.renderHud(this.hud());
    },

    debug: {
      solved() { return Game.board ? Game.board.crossings() === 0 : false; },
      hintMove() { return Game.board ? Game.board.solve(9, 120000) : null; },
      setSelected(n) { Game.selected = n; },
      tap(slot) { if (Game.selected !== null) Game.tryMove(Game.selected, slot); },
      state() { return Game.board ? Game.board.state.slice() : null; },
      crossings() { return Game.board ? Game.board.crossings() : -1; },
      solveAll() { const p = Game.board.solve(12, 400000); return p; }
    }
  };

  global.Game = Game;
})(window);
