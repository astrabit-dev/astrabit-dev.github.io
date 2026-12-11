/* Prism Tangle — board rules. Mirrors solver/prism.py exactly. */
(function (global) {
  'use strict';

  const EPS = 1e-9;

  function orient(ax, ay, bx, by, cx, cy) {
    const v = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (v > EPS) return 1;
    if (v < -EPS) return -1;
    return 0;
  }

  function segCross(p1, p2, p3, p4) {
    const d1 = orient(p3[0], p3[1], p4[0], p4[1], p1[0], p1[1]);
    const d2 = orient(p3[0], p3[1], p4[0], p4[1], p2[0], p2[1]);
    const d3 = orient(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
    const d4 = orient(p1[0], p1[1], p2[0], p2[1], p4[0], p4[1]);
    return d1 * d2 < 0 && d3 * d4 < 0;
  }

  function mirrorMap(slots) {
    return slots.map((p) => {
      let best = 0;
      let bd = Infinity;
      slots.forEach((q, i) => {
        const d = (p[0] + q[0] - 1) ** 2 + (p[1] + q[1] - 1) ** 2;
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    });
  }

  class Board {
    constructor(stage) {
      this.id = stage.id;
      this.world = stage.world || 1;
      this.kind = stage.kind || 'campaign';
      this.par = stage.par || 0;
      this.slots = stage.slots.map((p) => [p[0], p[1]]);
      this.nodes = stage.nodes.map((n) => ({ pinned: !!n.pinned, twin: n.twin === undefined ? null : n.twin }));
      this.edges = stage.edges.map((e) => [e[0], e[1]]);
      this.mirror = mirrorMap(this.slots);
      this.start = stage.nodes.map((n) => n.slot);
      this.state = this.start.slice();
      this.crossPairs = [];
      this.edges.forEach((e1, i) => {
        this.edges.forEach((e2, j) => {
          if (j <= i) return;
          if (e1[0] === e2[0] || e1[0] === e2[1] || e1[1] === e2[0] || e1[1] === e2[1]) return;
          this.crossPairs.push([i, j]);
        });
      });
      this._reset();
    }

    _reset() {
      this.occ = [];
      this.state.forEach((s, n) => { this.occ[s] = n; });
    }

    setState(state) {
      this.state = state.slice();
      this._reset();
      return this;
    }

    reset() {
      return this.setState(this.start);
    }

    pos(node) {
      return this.slots[this.state[node]];
    }

    crossings() {
      let total = 0;
      for (const [i, j] of this.crossPairs) {
        const ei = this.edges[i];
        const ej = this.edges[j];
        if (segCross(this.slots[this.state[ei[0]]], this.slots[this.state[ei[1]]],
                     this.slots[this.state[ej[0]]], this.slots[this.state[ej[1]]])) total++;
      }
      return total;
    }

    crossingPoints() {
      const out = [];
      for (const [i, j] of this.crossPairs) {
        const a = this.pos(this.edges[i][0]);
        const b = this.pos(this.edges[i][1]);
        const c = this.pos(this.edges[j][0]);
        const d = this.pos(this.edges[j][1]);
        if (segCross(a, b, c, d)) {
          const p = intersectPoint(a, b, c, d);
          if (p) out.push(p);
        }
      }
      return out;
    }

    /* legal moves: [{node, slot}] */
    moves(state) {
      const st = state || this.state;
      const occ = [];
      st.forEach((s, n) => { occ[s] = n; });
      const out = [];
      this.nodes.forEach((meta, n) => {
        if (meta.pinned) return;
        const me = st[n];
        if (meta.twin === null) {
          for (let s = 0; s < this.slots.length; s++) {
            if (s === me) continue;
            const x = occ[s];
            if (x !== undefined && this.nodes[x].pinned) continue;
            out.push({ node: n, slot: s });
          }
        } else {
          const t = meta.twin;
          for (let s = 0; s < this.slots.length; s++) {
            const s2 = this.mirror[s];
            if (s === me || s === s2) continue;
            if (s === st[t] || s2 === st[t] || s2 === me) continue;
            const x = occ[s];
            if (x !== undefined && this.nodes[x].pinned) continue;
            const y = occ[s2];
            if (y !== undefined && this.nodes[y].pinned) continue;
            out.push({ node: n, slot: s });
          }
        }
      });
      return out;
    }

    isLegal(move, state) {
      return this.moves(state).some((m) => m.node === move.node && m.slot === move.slot);
    }

    apply(move, state) {
      const st = (state || this.state).slice();
      const occ = [];
      st.forEach((s, n) => { occ[s] = n; });
      const n = move.node;
      const s = move.slot;
      const meta = this.nodes[n];
      const me = st[n];
      const x = occ[s];
      if (x !== undefined) st[x] = me;
      st[n] = s;
      if (meta.twin !== null) {
        const t = meta.twin;
        const s2 = this.mirror[s];
        const mt = st[t];
        const y = occ[s2];
        if (y !== undefined && y !== n) st[y] = mt;
        st[t] = s2;
      }
      this.state = st;
      this._reset();
      return st;
    }

    solved(state) {
      const saved = this.state;
      if (state) this.setState(state);
      const c = this.crossings();
      this.state = saved;
      this._reset();
      return c === 0;
    }

    /* Fewest further moves to 0 crossings: [{node, slot}, ...] or null. */
    solve(maxDepth = 9, budget = 60000) {
      if (this.crossings() === 0) return [];
      const key = (st) => st.join(',');
      const seen = new Set([key(this.state)]);
      let frontier = [this.state.slice()];
      const parents = new Map();
      let depth = 0;
      let expansions = 0;
      while (frontier.length && depth < maxDepth) {
        depth++;
        const next = [];
        for (const cur of frontier) {
          for (const mv of this.moves(cur)) {
            if (++expansions > budget) return null;
            const ns = this._applyPure(cur, mv);
            const k = key(ns);
            if (seen.has(k)) continue;
            seen.add(k);
            parents.set(k, [key(cur), mv]);
            const saved = this.state;
            this.state = ns;
            const c = this.crossings();
            this.state = saved;
            if (c === 0) {
              const path = [mv];
              let kk = key(cur);
              while (parents.has(kk)) {
                const [pk, pmv] = parents.get(kk);
                path.push(pmv);
                kk = pk;
              }
              return path.reverse();
            }
            next.push(ns);
          }
        }
        frontier = next;
      }
      return null;
    }

    _applyPure(state, move) {
      const st = state.slice();
      const occ = [];
      st.forEach((s, n) => { occ[s] = n; });
      const n = move.node;
      const s = move.slot;
      const meta = this.nodes[n];
      const me = st[n];
      const x = occ[s];
      if (x !== undefined) st[x] = me;
      st[n] = s;
      if (meta.twin !== null) {
        const t = meta.twin;
        const s2 = this.mirror[s];
        const mt = st[t];
        const y = occ[s2];
        if (y !== undefined && y !== n) st[y] = mt;
        st[t] = s2;
      }
      return st;
    }
  }

  function intersectPoint(a, b, c, d) {
    const r = [b[0] - a[0], b[1] - a[1]];
    const s = [d[0] - c[0], d[1] - c[1]];
    const den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
    return [a[0] + t * r[0], a[1] + t * r[1]];
  }

  function starsFor(moves, par) {
    if (!par) return 1;
    if (moves <= par) return 3;
    if (moves <= par + 2) return 2;
    return 1;
  }

  global.PrismRules = { Board, segCross, starsFor, mirrorMap };
})(window);
