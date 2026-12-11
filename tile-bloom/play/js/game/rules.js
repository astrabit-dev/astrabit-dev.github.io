/* Tile Bloom — board rules and exact solver (mirrors solver/tiles.py). */
(function (global) {
  'use strict';

  const TRAY = 7;

  function key(lo, hi) { return lo + ':' + hi; }

  class Board {
    constructor(stage) {
      this.id = stage.id;
      this.world = stage.world || 1;
      this.kind = stage.kind || 'campaign';
      this.w = stage.w;
      this.h = stage.h;
      this.types = stage.types;
      this.target = stage.target || 5;
      this.tiles = (stage.tiles || []).map((t) => ({
        c: t[0], r: t[1], l: t[2], t: t[3], s: t[4] || 0, m: t[5] || 0
      }));
      this.n = this.tiles.length;
      this.fullLo = this.n >= 32 ? 0xFFFFFFFF : ((1 << this.n) - 1) >>> 0;
      this.fullHi = this.n > 32 ? ((1 << (this.n - 32)) - 1) >>> 0 : 0;
      this.stage = stage;
      this.cols = {};
      this.tiles.forEach((t, i) => {
        const k = t.c + ',' + t.r;
        (this.cols[k] = this.cols[k] || []).push(i);
      });
      Object.keys(this.cols).forEach((k) => this.cols[k].sort((a, b) => this.tiles[a].l - this.tiles[b].l));
      this.reset();
    }

    reset() {
      this.lo = 0;
      this.hi = 0;
      this.counts = new Array(this.types).fill(0);
      this.traySize = 0;
      this.pops = 0;
      this.peak = 0;
      this.removedCount = 0;
      this.trayTiles = [];
      return this;
    }

    has(i) {
      if (i < 32) return ((this.lo >>> i) & 1) === 1;
      return ((this.hi >>> (i - 32)) & 1) === 1;
    }

    topOf(c, r, lo, hi) {
      const l = lo === undefined ? this.lo : lo;
      const h = hi === undefined ? this.hi : hi;
      const col = this.cols[c + ',' + r];
      if (!col) return -1;
      for (let k = col.length - 1; k >= 0; k--) {
        const i = col[k];
        const on = i < 32 ? ((l >>> i) & 1) : ((h >>> (i - 32)) & 1);
        if (!on) return i;
      }
      return -1;
    }

    tops(lo, hi) {
      const out = [];
      Object.keys(this.cols).forEach((k) => {
        const parts = k.split(',');
        const i = this.topOf(+parts[0], +parts[1], lo, hi);
        if (i >= 0) out.push(i);
      });
      return out;
    }

    isTappable(i, allowFull) {
      const t = this.tiles[i];
      if (!t || this.has(i)) return false;
      if (this.topOf(t.c, t.r) !== i) return false;
      if (t.s > this.pops) return false;
      const pop = this.counts[t.t] === 2;
      return this.traySize + (pop ? -2 : 1) < (allowFull ? TRAY + 1 : TRAY);
    }

    /* Tap result or null. Mutates the board. */
    tap(i, allowFull) {
      if (!this.isTappable(i, allowFull)) return null;
      const t = this.tiles[i];
      this.setBit(i);
      this.trayTiles.push(i);
      this.counts[t.t]++;
      this.removedCount++;
      let popped = null;
      if (this.counts[t.t] === 3) {
        this.counts[t.t] = 0;
        this.traySize -= 2;
        this.pops++;
        popped = t.t;
        this.trayTiles = this.trayTiles.filter((j) => this.tiles[j].t !== t.t);
      } else {
        this.traySize++;
      }
      this.peak = Math.max(this.peak, this.traySize);
      return { popped, traySize: this.traySize, pops: this.pops };
    }

    setBit(i) {
      if (i < 32) this.lo = (this.lo | (1 << i)) >>> 0;
      else this.hi = (this.hi | (1 << (i - 32))) >>> 0;
    }

    snapshot() {
      return { lo: this.lo, hi: this.hi, counts: this.counts.slice(), traySize: this.traySize,
               pops: this.pops, peak: this.peak, removedCount: this.removedCount,
               trayTiles: this.trayTiles.slice() };
    }

    restore(s) {
      this.lo = s.lo; this.hi = s.hi; this.counts = s.counts.slice();
      this.traySize = s.traySize; this.pops = s.pops; this.peak = s.peak;
      this.removedCount = s.removedCount; this.trayTiles = s.trayTiles.slice();
      return this;
    }

    /* Put every tray tile back on the board (used by the revive flow). */
    emptyTray() {
      const back = this.trayTiles.slice();
      back.forEach((i) => this.clearBit(i));
      this.trayTiles = [];
      this.counts = new Array(this.types).fill(0);
      this.traySize = 0;
      this.removedCount -= back.length;
      return back.length;
    }

    clearBit(i) {
      if (i < 32) this.lo = (this.lo & ~(1 << i)) >>> 0;
      else this.hi = (this.hi & ~(1 << (i - 32))) >>> 0;
    }

    remaining() { return this.n - this.removedCount; }

    solved() { return this.removedCount === this.n; }

    /* The tray as a list of type ids, in stable type order. */
    trayList() {
      const out = [];
      for (let t = 0; t < this.types; t++) {
        for (let k = 0; k < this.counts[t]; k++) out.push(t);
      }
      return out;
    }

    /* Next move from the stored solution when the player is still on it,
       otherwise a fresh search. */
    hint() {
      const sol = this.stage && this.stage.solution;
      if (sol) {
        const lo0 = 0;
        let ok = true;
        let lo = 0;
        let hi = 0;
        const counts = new Array(this.types).fill(0);
        let tray = 0;
        for (let k = 0; k < sol.length; k++) {
          const i = sol[k];
          if (lo === this.lo && hi === this.hi) return i;
          // advance the stored path
          const t = this.tiles[i].t;
          if (i < 32) lo = (lo | (1 << i)) >>> 0; else hi = (hi | (1 << (i - 32))) >>> 0;
          counts[t]++;
          if (counts[t] === 3) { counts[t] = 0; tray -= 2; } else tray++;
          if (tray < 0) { ok = false; break; }
        }
        if (!ok) return -1;
      }
      const path = this.solve(160000);
      return path && path.length ? path[0] : -1;
    }

    solve(budget) {
      const clean = this.evaluate(this.lo, this.hi, this.counts, this.traySize, this.pops, budget || 200000);
      return clean;
    }

    evaluate(lo0, hi0, counts0, tray0, pops0, budget) {
      const tiles = this.tiles;
      const fullLo = this.fullLo;
      const fullHi = this.fullHi;
      const counts = counts0.slice();
      const failed = new Set();
      const path = [];
      let nodes = 0;
      let tray = tray0;
      const topsAt = (lo, hi) => {
        const out = [];
        const ks = Object.keys(this.cols);
        for (let q = 0; q < ks.length; q++) {
          const col = this.cols[ks[q]];
          for (let k = col.length - 1; k >= 0; k--) {
            const i = col[k];
            const on = i < 32 ? ((lo >>> i) & 1) : ((hi >>> (i - 32)) & 1);
            if (!on) { out.push(i); break; }
          }
        }
        return out;
      };
      const depthOf = (i, lo, hi) => {
        const t = tiles[i];
        const col = this.cols[t.c + ',' + t.r];
        let d = 0;
        for (let k = 0; k < col.length; k++) {
          const j = col[k];
          const on = j < 32 ? ((lo >>> j) & 1) : ((hi >>> (j - 32)) & 1);
          if (j !== i && !on) d++;
        }
        return d;
      };
      const dfs = (lo, hi, traySize, pops) => {
        if (lo === fullLo && hi === fullHi) return true;
        const k = lo + ':' + hi;
        if (failed.has(k)) return false;
        if (++nodes > budget) return false;
        const moves = [];
        const tops = topsAt(lo, hi);
        for (let q = 0; q < tops.length; q++) {
          const i = tops[q];
          const t = tiles[i];
          if (t.s > pops) continue;
          const pop = counts[t.t] === 2;
          if (traySize + (pop ? -2 : 1) >= TRAY) continue;
          let rank = 0;
          if (pop) rank += 100;
          else if (counts[t.t] === 1) rank += 60;
          rank += Math.min(3, depthOf(i, lo, hi)) * 8;
          moves.push([rank + Math.random() * 0.1, i, pop]);
        }
        moves.sort((a, b) => b[0] - a[0]);
        for (let m = 0; m < moves.length; m++) {
          const i = moves[m][1];
          const pop = moves[m][2];
          const t = tiles[i].t;
          counts[t]++;
          const nl = i < 32 ? (lo | (1 << i)) >>> 0 : lo;
          const nh = i >= 32 ? (hi | (1 << (i - 32))) >>> 0 : hi;
          const nt = pop ? traySize - 2 : traySize + 1;
          const np = pop ? pops + 1 : pops;
          if (pop) counts[t] = 0;
          path.push(i);
          if (dfs(nl, nh, nt, np)) return true;
          path.pop();
          if (pop) counts[t] = 2;
          else counts[t]--;
        }
        failed.add(k);
        return false;
      };
      const ok = dfs(lo0, hi0, tray0, pops0);
      return ok ? path.slice() : null;
    }

    /* Reshuffle types among the tiles still on the board; keep it solvable. */
    shuffle(rng) {
      const alive = [];
      for (let i = 0; i < this.n; i++) if (!this.has(i)) alive.push(i);
      const pool = alive.map((i) => this.tiles[i].t);
      const original = alive.map((i) => this.tiles[i].t);
      for (let attempt = 0; attempt < 8; attempt++) {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor((rng ? rng() : Math.random()) * (i + 1));
          const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        alive.forEach((i, k) => { this.tiles[i].t = pool[k]; });
        if (this.solve(60000)) return true;
      }
      alive.forEach((i, k) => { this.tiles[i].t = original[k]; });
      return false;
    }
  }

  function starsFor(peak, target) {
    if (peak <= target) return 3;
    if (peak <= target + 1) return 2;
    return 1;
  }

  global.TileRules = { Board, TRAY, starsFor };
})(window);
