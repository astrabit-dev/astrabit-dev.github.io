/* Halo Loop — Slitherlink rules. Mirrors solver/rules.py exactly. */
(function (global) {
  'use strict';

  function key(o, x, y) { return o + ':' + x + ':' + y; }

  function ekey(e) {
    if (typeof e === 'string') return e;
    return e.o + ':' + e.x + ':' + e.y;
  }

  /** Every edge of an n x n cell board. */
  function edgeList(n) {
    const out = [];
    for (let y = 0; y <= n; y++) for (let x = 0; x < n; x++) out.push('h:' + x + ':' + y);
    for (let y = 0; y < n; y++) for (let x = 0; x <= n; x++) out.push('v:' + x + ':' + y);
    return out;
  }

  function parse(k) {
    const p = k.split(':');
    return { o: p[0], x: Number(p[1]), y: Number(p[2]) };
  }

  function cellEdges(cx, cy) {
    return ['h:' + cx + ':' + cy, 'h:' + cx + ':' + (cy + 1),
            'v:' + cx + ':' + cy, 'v:' + (cx + 1) + ':' + cy];
  }

  function vertexEdges(n, x, y) {
    const out = [];
    if (x > 0) out.push('h:' + (x - 1) + ':' + y);
    if (x < n) out.push('h:' + x + ':' + y);
    if (y > 0) out.push('v:' + x + ':' + (y - 1));
    if (y < n) out.push('v:' + x + ':' + y);
    return out;
  }

  function edgeVertices(k) {
    const e = parse(k);
    return e.o === 'h' ? [[e.x, e.y], [e.x + 1, e.y]] : [[e.x, e.y], [e.x, e.y + 1]];
  }

  function onSet(stage, edges) {
    const src = edges || stage.sol || [];
    const s = {};
    src.forEach((e) => { s[ekey(e)] = true; });
    return s;
  }

  function clueMap(stage) {
    const m = {};
    (stage.clues || []).forEach((c) => { m[c.x + ',' + c.y] = c.n; });
    return m;
  }

  function wallSet(stage) {
    const s = {};
    (stage.walls || []).forEach((e) => { s[ekey(e)] = true; });
    return s;
  }

  function anchorSet(stage) {
    const s = {};
    (stage.anchors || []).forEach((e) => { s[ekey(e)] = true; });
    return s;
  }

  /** Clue counts of the live board: how many on edges touch each clue cell. */
  function counts(stage, edges) {
    const on = onSet(stage, edges);
    const out = {};
    (stage.clues || []).forEach((c) => {
      let n = 0;
      cellEdges(c.x, c.y).forEach((e) => { if (on[e]) n++; });
      out[c.x + ',' + c.y] = n;
    });
    return out;
  }

  function isSolved(stage, edges) {
    const n = stage.size;
    let on;
    if (typeof edges === 'object' && edges !== null && !Array.isArray(edges)) on = edges;
    else on = onSet(stage, edges);
    const keys = Object.keys(on).filter((k) => on[k]);
    if (!keys.length) return false;
    const walls = wallSet(stage);
    const anchors = anchorSet(stage);
    for (const a in anchors) if (!on[a]) return false;
    for (const w in walls) if (on[w]) return false;
    const cm = clueMap(stage);
    for (const ck in cm) {
      const p = ck.split(',');
      let c = 0;
      cellEdges(Number(p[0]), Number(p[1])).forEach((e) => { if (on[e]) c++; });
      if (c !== cm[ck]) return false;
    }
    const deg = {};
    for (const k of keys) {
      const e = parse(k);
      if (e.o === 'h') {
        if (!(e.x >= 0 && e.x < n && e.y >= 0 && e.y <= n)) return false;
      } else if (!(e.x >= 0 && e.x <= n && e.y >= 0 && e.y < n)) return false;
      edgeVertices(k).forEach((v) => {
        const vk = v[0] + ',' + v[1];
        deg[vk] = (deg[vk] || 0) + 1;
      });
    }
    for (const vk in deg) if (deg[vk] !== 2) return false;
    // one cycle only
    const start = keys[0];
    const visited = {};
    visited[start] = true;
    let cur = start;
    let curV = edgeVertices(start)[1];
    let guard = 0;
    while (guard++ < keys.length + 2) {
      let nxt = null;
      const cands = vertexEdges(n, curV[0], curV[1]);
      for (let i = 0; i < cands.length; i++) {
        const e = cands[i];
        if (e !== cur && on[e]) { nxt = e; break; }
      }
      if (!nxt) return false;
      if (nxt === start) break;
      if (visited[nxt]) return false;
      visited[nxt] = true;
      const vs = edgeVertices(nxt);
      curV = (vs[0][0] === curV[0] && vs[0][1] === curV[1]) ? vs[1] : vs[0];
      cur = nxt;
    }
    return Object.keys(visited).length === keys.length;
  }

  /** Backtracking + propagation, the same algorithm as solver/rules.py. */
  function countSolutions(stage, limit, nodeLimit) {
    limit = limit || 2;
    const n = stage.size;
    const edges = edgeList(n);
    const idx = {};
    edges.forEach((e, i) => { idx[e] = i; });
    const m = edges.length;
    const val = new Int8Array(m).fill(-1);
    const cm = clueMap(stage);
    const cellE = {}, cellK = {};
    Object.keys(cm).forEach((ck) => {
      const p = ck.split(',');
      cellE[ck] = cellEdges(Number(p[0]), Number(p[1])).map((e) => idx[e]);
      cellK[ck] = cm[ck];
    });
    const cellKeys = Object.keys(cellE);
    const vertE = {}, vertKeys = [];
    for (let y = 0; y <= n; y++) {
      for (let x = 0; x <= n; x++) {
        const k = x + ',' + y;
        vertE[k] = vertexEdges(n, x, y).map((e) => idx[e]);
        vertKeys.push(k);
      }
    }
    const walls = wallSet(stage), anchors = anchorSet(stage);
    for (const w in walls) { if (idx[w] === undefined) return { count: 0, solutions: [] }; val[idx[w]] = 0; }
    for (const a in anchors) { if (idx[a] === undefined) return { count: 0, solutions: [] }; val[idx[a]] = 1; }

    const found = [];
    const state = { nodes: 0, limit: nodeLimit || 4000000 };

    function propagate(v) {
      let changed = true;
      while (changed) {
        changed = false;
        for (let ci = 0; ci < cellKeys.length; ci++) {
          const es = cellE[cellKeys[ci]];
          const k = cellK[cellKeys[ci]];
          let ons = 0;
          const unk = [];
          for (let i = 0; i < es.length; i++) {
            if (v[es[i]] === 1) ons++;
            else if (v[es[i]] === -1) unk.push(es[i]);
          }
          if (ons > k || ons + unk.length < k) return false;
          if (ons === k) {
            for (let i = 0; i < unk.length; i++) { v[unk[i]] = 0; changed = true; }
          } else if (ons + unk.length === k) {
            for (let i = 0; i < unk.length; i++) { v[unk[i]] = 1; changed = true; }
          }
        }
        for (let vi = 0; vi < vertKeys.length; vi++) {
          const es = vertE[vertKeys[vi]];
          let ons = 0;
          const unk = [];
          for (let i = 0; i < es.length; i++) {
            if (v[es[i]] === 1) ons++;
            else if (v[es[i]] === -1) unk.push(es[i]);
          }
          if (ons > 2) return false;
          if (ons === 1 && !unk.length) return false;
          if (ons === 2) {
            for (let i = 0; i < unk.length; i++) { v[unk[i]] = 0; changed = true; }
          } else if (ons === 1 && unk.length === 1) {
            v[unk[0]] = 1; changed = true;
          } else if (ons === 0 && unk.length === 1) {
            v[unk[0]] = 0; changed = true;
          }
        }
      }
      return true;
    }

    function scoreEdge(v, i) {
      const e = parse(edges[i]);
      let score = 0;
      const vs = edgeVertices(edges[i]);
      for (let q = 0; q < 2; q++) {
        const es = vertE[vs[q][0] + ',' + vs[q][1]];
        let unk = 0;
        for (let t = 0; t < es.length; t++) if (v[es[t]] === -1) unk++;
        score += unk === 1 ? 4 : 1;
      }
      const cells = [];
      if (e.o === 'h') {
        if (e.y - 1 >= 0 && cm[(e.x) + ',' + (e.y - 1)] !== undefined) cells.push((e.x) + ',' + (e.y - 1));
        if (e.y < n && cm[(e.x) + ',' + (e.y)] !== undefined) cells.push((e.x) + ',' + (e.y));
      } else {
        if (e.x - 1 >= 0 && cm[(e.x - 1) + ',' + (e.y)] !== undefined) cells.push((e.x - 1) + ',' + (e.y));
        if (e.x < n && cm[(e.x) + ',' + (e.y)] !== undefined) cells.push((e.x) + ',' + (e.y));
      }
      for (let c = 0; c < cells.length; c++) {
        const es = cellE[cells[c]];
        let unk = 0;
        for (let t = 0; t < es.length; t++) if (v[es[t]] === -1) unk++;
        score += unk === 1 ? 3 : 1;
      }
      return score;
    }

    function rec(v) {
      state.nodes++;
      if (state.nodes > state.limit) throw new Error('solver node limit');
      if (!propagate(v)) return;
      let best = -1, bestScore = -1;
      for (let i = 0; i < m; i++) {
        if (v[i] !== -1) continue;
        const sc = scoreEdge(v, i);
        if (sc > bestScore) { bestScore = sc; best = i; }
      }
      if (best < 0) {
        const onArr = [];
        for (let i = 0; i < m; i++) if (v[i] === 1) onArr.push(edges[i]);
        if (isSolved(stage, onArr)) found.push(onArr.map(parse));
        return;
      }
      for (let b = 1; b >= 0; b--) {
        const nv = new Int8Array(v);
        nv[best] = b;
        rec(nv);
        if (found.length >= limit) return;
      }
    }

    rec(val);
    return { count: found.length, solutions: found };
  }

  global.Rules = {
    key, ekey, parse, edgeList, cellEdges, vertexEdges, edgeVertices,
    onSet, clueMap, wallSet, anchorSet, counts, isSolved, countSolutions
  };
})(window);
