/* Halo Loop — play: tap an edge to cycle it, drag to paint the loop, boosters,
   combo, fever and the win check. */
(function (global) {
  'use strict';

  const Game = {
    stage: null,
    kind: 'campaign',
    on: {},
    cross: {},
    sol: {},
    history: [],
    moves: 0,
    mistakes: 0,
    usedBooster: false,
    done: false,
    combo: 0,
    lastPlaceAt: 0,
    bad: {},
    drag: null,
    onWin: null,

    open(stage, kind) {
      this.stage = stage;
      this.kind = kind || 'campaign';
      this.on = {};
      this.cross = {};
      this.sol = {};
      (stage.anchors || []).forEach((a) => { this.on[Rules.ekey(a)] = true; });
      (stage.sol || []).forEach((e) => { this.sol[Rules.ekey(e)] = true; });
      this.history = [];
      this.moves = 0;
      this.mistakes = 0;
      this.usedBooster = false;
      this.done = false;
      this.combo = 0;
      this.lastPlaceAt = 0;
      this.bad = {};
      this.drag = null;
      Render.configure(stage, this, global.App && App.theme());
      Render.bad = this.bad;
      return this;
    },

    snapshot() {
      return { on: Object.assign({}, this.on), cross: Object.assign({}, this.cross),
               moves: this.moves, mistakes: this.mistakes };
    },

    restore(s) {
      this.on = Object.assign({}, s.on);
      this.cross = Object.assign({}, s.cross);
      this.moves = s.moves;
      this.mistakes = s.mistakes;
      this.done = false;
    },

    push() {
      this.history.push(this.snapshot());
      if (this.history.length > 400) this.history.shift();
    },

    edgeCount() { return Object.keys(this.on).length; },

    isWall(k) { return !!Rules.wallSet(this.stage)[k]; },

    isAnchor(k) { return !!Rules.anchorSet(this.stage)[k]; },

    /** Tap: empty → loop → × → empty. Walls and anchors stay put. */
    cycle(edge) {
      if (!this.stage || this.done) return false;
      const k = Rules.ekey(edge);
      if (this.isWall(k) || this.isAnchor(k)) { Sound.play('deny'); return false; }
      this.push();
      if (this.on[k]) {
        delete this.on[k];
        this.cross[k] = true;
        Sound.play('cross');
      } else if (this.cross[k]) {
        delete this.cross[k];
        Sound.play('off');
      } else {
        this.setOn(k, true);
      }
      this.moves++;
      if (global.Store) {
        Store.data.stats.links = (Store.data.stats.links || 0) + 1;
        Store.noteQuest('link', 1);
        Store.save();
      }
      this.check();
      if (global.App) App.syncGame();
      return true;
    },

    setOn(k, announce) {
      if (this.sol[k]) {
        this.on[k] = true;
        delete this.cross[k];
        this.comboStep();
        const e = Rules.parse(k);
        const vs = Rules.edgeVertices(k);
        const mid = [(vs[0][0] + vs[1][0]) / 2, (vs[0][1] + vs[1][1]) / 2];
        const p = Render.point(mid[0], mid[1]);
        Render.trail[k] = performance.now();
        Render.pulse(k, this.combo >= 3 ? '#ffd166' : '#3ee7ff');
        Render.burst(p[0], p[1], this.combo >= 3 ? '#ffd166' : '#3ee7ff', 7 + Math.min(10, this.combo), this.combo >= 3);
        Sound.play('link', this.combo);
        Bridge.vibrate(8);
        if (this.combo >= 8) {
          Render.fever(3600);
          Sound.play('fever');
          if (global.App) App.toast(I18n.t('fever') + ' ×' + this.combo);
        }
        if (announce && global.App) App.syncGame();
      } else {
        this.on[k] = true;
        delete this.cross[k];
        this.combo = 0;
        this.mistakes++;
        this.bad[k] = true;
        Render.trail[k] = performance.now();
        Render.flash('rgba(255,90,110,0.32)');
        Sound.play('deny');
        Bridge.vibrate(22);
      }
    },

    comboStep() {
      const now = performance.now();
      this.combo = now - this.lastPlaceAt < 6500 ? this.combo + 1 : 1;
      this.lastPlaceAt = now;
    },

    beginDrag(edge) {
      if (!this.stage || this.done || !edge) return false;
      const k = Rules.ekey(edge);
      if (this.isWall(k) || this.isAnchor(k)) { Sound.play('deny'); return false; }
      this.drag = { mode: this.on[k] ? 'erase' : 'draw', seen: {}, last: k };
      this.drag.seen[k] = true;
      this.applyDrag(k);
      return true;
    },

    applyDrag(k) {
      if (!this.drag || this.done) return;
      if (this.drag.seen[k]) return;
      this.drag.seen[k] = true;
      this.drag.last = k;
      if (this.isWall(k)) return;
      if (this.drag.mode === 'erase' && this.isAnchor(k)) return;
      this.push();
      if (this.drag.mode === 'draw') {
        if (!this.on[k]) this.setOn(k, false);
      } else {
        if (this.on[k]) {
          delete this.on[k];
          this.bad[k] = false;
          Sound.play('off');
        }
      }
      this.moves++;
      if (global.Store) Store.noteQuest('link', 1);
      this.check();
    },

    endDrag() {
      this.drag = null;
      if (global.Store) Store.save();
      if (global.App) App.syncGame();
    },

    cancelDrag() {
      this.drag = null;
    },

    check() {
      if (this.done) return true;
      if (!Rules.isSolved(this.stage, this.on)) {
        if (global.App) App.syncGame();
        return false;
      }
      this.done = true;
      Render.bad = {};
      const stars = this.stars();
      Sound.play('win');
      Bridge.vibrate([26, 44, 26]);
      Render.flash('rgba(200,255,230,0.6)');
      Object.keys(this.on).forEach((k) => {
        const vs = Rules.edgeVertices(k);
        const p = Render.point((vs[0][0] + vs[1][0]) / 2, (vs[0][1] + vs[1][1]) / 2);
        Render.burst(p[0], p[1], '#3ee7ff', 9, true);
        Render.coinBurst(p[0], p[1], 3);
      });
      if (this.onWin) this.onWin(stars, this.moves, this.mistakes);
      return true;
    },

    stars() {
      const par = this.stage.par || 20;
      if (this.usedBooster) return this.moves <= par * 2.2 ? 2 : 1;
      if (this.moves <= Math.ceil(par * 1.55) && this.mistakes <= 1) return 3;
      if (this.moves <= par * 2.4) return 2;
      return 1;
    },

    /** One correct, still-empty segment from the answer. */
    hint() {
      if (!this.stage || this.done) return null;
      const keys = Object.keys(this.sol).filter((k) => !this.on[k]);
      if (!keys.length) return null;
      this.usedBooster = true;
      this.push();
      this.setOn(keys[0], false);
      if (this.on[keys[0]]) this.moves++;
      this.check();
      Sound.play('hint');
      if (global.App) App.syncGame();
      return keys[0];
    },

    /** Auto ×: zeros lock out their cell, satisfied cells lock out the rest. */
    autoCross() {
      if (!this.stage || this.done) return 0;
      this.usedBooster = true;
      this.push();
      const cm = Rules.clueMap(this.stage);
      let added = 0;
      Object.keys(cm).forEach((ck) => {
        const p = ck.split(',');
        const es = Rules.cellEdges(Number(p[0]), Number(p[1]));
        let ons = 0;
        es.forEach((e) => { if (this.on[e]) ons++; });
        if (ons < cm[ck]) return;
        es.forEach((e) => {
          if (this.on[e] || this.cross[e] || this.isWall(e)) return;
          this.cross[e] = true;
          added++;
        });
      });
      if (added) Sound.play('cross');
      this.check();
      if (global.App) App.syncGame();
      return added;
    },

    /** Check: flag loop segments that are not in the answer and crosses that
        sit on the answer. Returns how many problems it found. */
    checkErrors() {
      if (!this.stage || this.done) return 0;
      this.usedBooster = true;
      const bad = {};
      let issues = 0;
      Object.keys(this.on).forEach((k) => {
        if (!this.sol[k]) { bad[k] = true; issues++; }
      });
      Object.keys(this.cross).forEach((k) => {
        if (this.sol[k]) { bad[k] = true; issues++; }
      });
      this.bad = bad;
      Render.bad = bad;
      if (issues) {
        Render.flash('rgba(255,90,110,0.22)');
        Sound.play('deny');
      } else {
        Sound.play('check');
      }
      if (global.App) App.syncGame();
      return issues;
    },

    undo() {
      if (!this.history.length) return false;
      this.restore(this.history.pop());
      Sound.play('undo');
      if (global.App) App.syncGame();
      return true;
    },

    clear() {
      if (!this.stage || this.done) return 0;
      const anchors = (this.stage.anchors || []).length;
      if (this.edgeCount() <= anchors && !Object.keys(this.cross).length) return 0;
      this.push();
      this.on = {};
      this.cross = {};
      (this.stage.anchors || []).forEach((a) => { this.on[Rules.ekey(a)] = true; });
      this.done = false;
      this.bad = {};
      Render.bad = {};
      Sound.play('wipe');
      if (global.App) App.syncGame();
      return 1;
    },

    reset() { this.open(this.stage, this.kind); }
  };

  global.Game = Game;
})(window);
