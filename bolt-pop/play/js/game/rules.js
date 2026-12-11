/* Bolt Pop: Screw Jam — board rules. Mirrors solver/bolt.py exactly. */
(function (global) {
  'use strict';

  const CAP = 5;
  const COLORS = ['#ff5c8a', '#38f0ff', '#ffd166', '#4dffb8', '#b07bff', '#ff9f45', '#7bdcff', '#ff7bd0'];

  class Board {
    constructor(stage, cap) {
      this.stage = stage;
      this.id = stage.id;
      this.world = stage.world || 1;
      this.kind = stage.kind || 'campaign';
      this.par = stage.par || 0;
      this.cap = cap || CAP;
      this.plates = stage.plates.map((p) => ({ z: p.z, x: p.x, y: p.y, w: p.w, h: p.h }));
      this.bolts = stage.bolts.map((b, i) => ({
        id: i, p: b.p, x: b.x, y: b.y, c: b.c,
        ice: b.ice || 0, mystery: !!b.mystery, removed: false
      }));
      this.plateBolts = this.plates.map((_, z) => this.bolts.filter((b) => b.p === z).map((b) => b.id));
      this.queue = stage.queue.slice();
      this.restart();
    }

    restart() {
      this.bolts.forEach((b) => { b.removed = false; b.ice = (this.stage.bolts[b.id].ice || 0); });
      this.slots = [0, 1, 2].map((k) => (this.queue[k] === undefined ? null : { c: this.queue[k], fill: 0 }));
      this.qpos = Math.min(3, this.queue.length);
      this.holding = [];
      this.removedCount = 0;
      this.peekHolding = 0;
      return this;
    }

    /* ------------------------------------------------------------ state --- */
    plateAlive(z) {
      const ids = this.plateBolts[z];
      for (let i = 0; i < ids.length; i++) if (!this.bolts[ids[i]].removed) return true;
      return false;
    }

    covering(b) {
      const me = this.plates[b.p];
      for (let k = 0; k < this.plates.length; k++) {
        const q = this.plates[k];
        if (q.z <= me.z) continue;
        if (b.x > q.x && b.x < q.x + q.w && b.y > q.y && b.y < q.y + q.h && this.plateAlive(q.z)) return true;
      }
      return false;
    }

    clickable(b) {
      if (b.removed) return false;
      if (!this.plateAlive(b.p)) return false;
      return !this.covering(b);
    }

    aliveMask(removed, z) {
      const ids = this.plateBolts[z];
      for (let i = 0; i < ids.length; i++) if (!((removed >> ids[i]) & 1)) return true;
      return false;
    }

    coveringMask(removed, b) {
      const me = this.plates[b.p];
      for (let k = 0; k < this.plates.length; k++) {
        const q = this.plates[k];
        if (q.z <= me.z) continue;
        if (b.x > q.x && b.x < q.x + q.w && b.y > q.y && b.y < q.y + q.h && this.aliveMask(removed, q.z)) return true;
      }
      return false;
    }

    clickableMask(removed, i) {
      if ((removed >> i) & 1) return false;
      const b = this.bolts[i];
      if (!this.aliveMask(removed, b.p)) return false;
      return !this.coveringMask(removed, b);
    }

    clickableBolts() {
      return this.bolts.filter((b) => this.clickable(b));
    }

    openColor(c) {
      for (let k = 0; k < 3; k++) {
        const s = this.slots[k];
        if (s && s.c === c && s.fill < 3) return k;
      }
      return -1;
    }

    remaining() {
      return this.bolts.length - this.removedCount;
    }

    /* ------------------------------------------------------------- moves --- */
    tap(b) {
      if (!this.clickable(b)) return { ok: false, reason: 'blocked' };
      if (b.ice > 0) {
        b.ice -= 1;
        return {
          ok: true, cracked: true, bolt: b,
          events: [{ type: 'crack', x: b.x, y: b.y }]
        };
      }
      const events = [];
      let k = this.openColor(b.c);
      if (k < 0) {
        if (this.holding.length >= this.cap) return { ok: false, reason: 'full' };
        this.holding.push({ c: b.c, id: b.id, x: b.x, y: b.y });
        this.peekHolding = Math.max(this.peekHolding, this.holding.length);
        events.push({ type: 'hold', bolt: b });
      } else {
        this.fillSlot(k, b, events);
      }
      b.removed = true;
      this.removedCount++;
      this.pour(events);
      const fallen = this.dropFallen();
      fallen.forEach((z) => events.push({ type: 'fall', z }));
      events.push({ type: 'take', bolt: b });
      return { ok: true, events, dead: this.dead(), solved: this.remaining() === 0 };
    }

    fillSlot(k, boltLike, events) {
      const s = this.slots[k];
      s.fill += 1;
      events.push({ type: 'box', k, color: s.c, fill: s.fill, bolt: boltLike });
      if (s.fill >= 3) {
        events.push({ type: 'clear', k, color: s.c });
        this.slots[k] = this.qpos < this.queue.length ? { c: this.queue[this.qpos], fill: 0 } : null;
        this.qpos += 1;
        for (let j = k + 1; j < 3; j++) {
          if (this.slots[j] === undefined) this.slots[j] = null;
        }
      }
    }

    pour(events) {
      let changed = true;
      while (changed) {
        changed = false;
        for (let k = 0; k < 3; k++) {
          const s = this.slots[k];
          if (!s || s.fill >= 3) continue;
          const idx = this.holding.findIndex((h) => h.c === s.c);
          if (idx < 0) continue;
          const h = this.holding.splice(idx, 1)[0];
          this.fillSlot(k, h, events);
          events.push({ type: 'pour', k, color: s.c, from: h });
          changed = true;
          break;
        }
      }
    }

    dropFallen() {
      const out = [];
      this.plates.forEach((p) => {
        if (!this.aliveCache) this.aliveCache = {};
        const alive = this.plateAlive(p.z);
        const was = this.aliveCache[p.z] !== false;
        if (was && !alive) out.push(p.z);
        this.aliveCache[p.z] = alive;
      });
      return out;
    }

    dead() {
      if (this.remaining() === 0) return false;
      if (this.holding.length < this.cap) return false;
      return !this.clickableBolts().some((b) => b.ice === 0 && this.openColor(b.c) >= 0);
    }

    /* ---------------------------------------------------- boosters extras --- */
    addCap(n) {
      this.cap += n;
      return this.cap;
    }

    magnet() {
      /* fills the left-most open box in one go */
      for (let k = 0; k < 3; k++) {
        const s = this.slots[k];
        if (!s || s.fill >= 3) continue;
        const events = [];
        const color = s.c;
        for (let n = s.fill; n < 3; n++) this.fillSlot(k, { c: color }, events);
        this.pour(events);
        const fallen = this.dropFallen();
        fallen.forEach((z) => events.push({ type: 'fall', z }));
        return { ok: true, events, dead: this.dead(), solved: this.remaining() === 0 };
      }
      return { ok: false };
    }

    drill() {
      /* pulls the first blocked or iced bolt out with no box */
      const target = this.bolts.find((b) => !b.removed && (b.ice > 0 || !this.clickable(b)));
      if (!target) return { ok: false };
      target.removed = true;
      this.removedCount++;
      const events = [{ type: 'drill', bolt: target }];
      const fallen = this.dropFallen();
      fallen.forEach((z) => events.push({ type: 'fall', z }));
      return { ok: true, events, dead: this.dead(), solved: this.remaining() === 0 };
    }

    /* --------------------------------------------------------- solution --- */
    key() {
      let mask = 0;
      let ice = 0;
      this.bolts.forEach((b) => {
        if (b.removed) mask |= 1 << b.id;
        if (b.ice > 0) ice |= 1 << b.id;
      });
      const slots = this.slots.map((s) => (s ? s.c + ':' + s.fill : '-')).join(',');
      const hold = this.holding.map((h) => h.c).sort().join(',');
      return mask + '|' + ice + '|' + slots + '|' + this.qpos + '|' + hold;
    }

    snapshot() {
      return {
        removed: this.bolts.map((b) => b.removed),
        ice: this.bolts.map((b) => b.ice),
        slots: this.slots.map((s) => (s ? { c: s.c, fill: s.fill } : null)),
        qpos: this.qpos,
        holding: this.holding.map((h) => ({ c: h.c, id: h.id, x: h.x, y: h.y })),
        removedCount: this.removedCount,
        cap: this.cap
      };
    }

    restore(s) {
      this.bolts.forEach((b, i) => { b.removed = s.removed[i]; b.ice = s.ice[i]; });
      this.slots = s.slots.map((x) => (x ? { c: x.c, fill: x.fill } : null));
      this.qpos = s.qpos;
      this.holding = s.holding.map((h) => ({ c: h.c, id: h.id, x: h.x, y: h.y }));
      this.removedCount = s.removedCount;
      this.cap = s.cap;
      this.aliveCache = {};
      return this;
    }

    /* Depth-first search used by the in-game hint. Returns bolt ids or null. */
    solve(budget) {
      const bolts = this.bolts;
      const n = bolts.length;
      const full = (1 << n) - 1;
      const seen = new Set();
      let nodes = 0;
      const limit = budget || 40000;
      const path = [];

      const startRemoved = bolts.reduce((a, b) => (b.removed ? a | (1 << b.id) : a), 0);
      const startIce = bolts.reduce((a, b) => (b.ice > 0 ? a | (1 << b.id) : a), 0);

      const rec = (removed, ice, slots, qpos, holding) => {
        nodes++;
        if (nodes > limit) return false;
        if (removed === full) return true;
        const sig = removed + '|' + ice + '|' + JSON.stringify(slots) + '|' + qpos + '|' + holding.join(',');
        if (seen.has(sig)) return false;
        const cands = [];
        for (let i = 0; i < n; i++) {
          if ((removed >> i) & 1) continue;
          if (!this.clickableMask(removed, i)) continue;
          let rank = 1;
          if ((ice >> i) & 1) rank = 0;
          else if (slots.some((s) => s && s.c === bolts[i].c && s.fill < 3)) rank = 2;
          cands.push([rank, i]);
        }
        cands.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
        const capNow = this.cap;
        for (const [, i] of cands) {
          let nRemoved = removed;
          let nIce = ice;
          let nSlots = slots.map((s) => (s ? { c: s.c, fill: s.fill } : null));
          let nQ = qpos;
          let nHold = holding.slice();
          if ((ice >> i) & 1) {
            nIce &= ~(1 << i);
          } else {
            const c = bolts[i].c;
            let k = nSlots.findIndex((s) => s && s.c === c && s.fill < 3);
            if (k < 0) {
              if (nHold.length >= capNow) continue;
              nHold.push(c);
            } else {
              nSlots[k].fill++;
              if (nSlots[k].fill >= 3) {
                nSlots[k] = nQ < this.queue.length ? { c: this.queue[nQ], fill: 0 } : null;
                nQ++;
              }
            }
            nRemoved |= 1 << i;
            /* pour */
            let ch = true;
            while (ch) {
              ch = false;
              for (let j = 0; j < 3; j++) {
                const s = nSlots[j];
                if (!s || s.fill >= 3) continue;
                const at = nHold.indexOf(s.c);
                if (at < 0) continue;
                nHold.splice(at, 1);
                s.fill++;
                if (s.fill >= 3) {
                  nSlots[j] = nQ < this.queue.length ? { c: this.queue[nQ], fill: 0 } : null;
                  nQ++;
                }
                ch = true;
                break;
              }
            }
          }
          if (nRemoved !== full && nHold.length >= capNow) {
            const any = [];
            for (let j = 0; j < n; j++) {
              if ((nRemoved >> j) & 1) continue;
              if (!this.clickableMask(nRemoved, j)) continue;
              if (nSlots.some((s) => s && s.c === bolts[j].c && s.fill < 3)) any.push(j);
            }
            if (!any.length) { seen.add(sig); continue; }
          }
          path.push(i);
          if (rec(nRemoved, nIce, nSlots, nQ, nHold)) return true;
          path.pop();
          if (nodes > limit) return false;
        }
        seen.add(sig);
        return false;
      };

      const slots0 = this.slots.map((s) => (s ? { c: s.c, fill: s.fill } : null));
      const hold0 = this.holding.map((h) => h.c);
      const start = rec(startRemoved, startIce, slots0, this.qpos, hold0);
      return start ? path.slice() : null;
    }
  }

  function starsFor(res) {
    /* res: {holdingPeak, usedBooster} — 3 stars when nothing ever waited */
    const peak = res.holdingPeak || 0;
    if (peak <= 2) return 3;
    if (peak <= 4) return 2;
    return 1;
  }

  global.BoltRules = { Board, starsFor, COLORS, CAP };
})(window);
