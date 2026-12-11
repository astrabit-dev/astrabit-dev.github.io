/* Coral Tide — Nurikabe rules engine (mirror of solver/rules.py). */
(function (global) {
  'use strict';

  var UNKNOWN = 0, OCEAN = 1, ISLAND = 2;
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  function inb(n, x, y) { return x >= 0 && y >= 0 && x < n && y < n; }

  function neighbors(n, x, y) {
    var out = [];
    for (var d = 0; d < 4; d++) {
      var nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (inb(n, nx, ny)) out.push([nx, ny]);
    }
    return out;
  }

  function clueMap(stage) {
    var m = {};
    (stage.clues || []).forEach(function (c) { m[c.x + ',' + c.y] = c.n; });
    return m;
  }

  function reefMap(stage) {
    var m = {};
    (stage.reefs || []).forEach(function (r) { m[r.x + ',' + r.y] = r.v; });
    return m;
  }

  function solFlags(stage) {
    var out = new Array(stage.size * stage.size);
    for (var i = 0; i < out.length; i++) out[i] = stage.sol.charAt(i) === '#' ? ISLAND : OCEAN;
    return out;
  }

  function components(cells) {
    var set = {}, seen = {}, out = [];
    cells.forEach(function (c) { set[c[0] + ',' + c[1]] = c; });
    cells.forEach(function (c) {
      var k = c[0] + ',' + c[1];
      if (seen[k]) return;
      var stack = [c], comp = [];
      seen[k] = 1;
      while (stack.length) {
        var cur = stack.pop();
        comp.push(cur);
        for (var d = 0; d < 4; d++) {
          var q = [cur[0] + DIRS[d][0], cur[1] + DIRS[d][1]];
          var qk = q[0] + ',' + q[1];
          if (set[qk] && !seen[qk]) { seen[qk] = 1; stack.push(q); }
        }
      }
      out.push(comp);
    });
    return out;
  }

  function islandComponents(n, flags) {
    var land = [];
    for (var i = 0; i < flags.length; i++) if (flags[i] === ISLAND) land.push([i % n, Math.floor(i / n)]);
    return components(land);
  }

  function has2x2Ocean(n, flags) {
    for (var y = 0; y < n - 1; y++) {
      for (var x = 0; x < n - 1; x++) {
        var i = y * n + x;
        if (flags[i] === OCEAN && flags[i + 1] === OCEAN && flags[i + n] === OCEAN && flags[i + n + 1] === OCEAN) return true;
      }
    }
    return false;
  }

  function isSolved(stage, flags) {
    var n = stage.size, i;
    if (!flags || flags.length !== n * n) return false;
    for (i = 0; i < flags.length; i++) if (flags[i] === UNKNOWN) return false;
    var reefs = reefMap(stage);
    for (var rk in reefs) {
      var p = rk.split(',');
      if (flags[(+p[1]) * n + (+p[0])] !== reefs[rk]) return false;
    }
    var clues = clueMap(stage);
    var keys = Object.keys(clues);
    if (!keys.length) return false;
    var islands = islandComponents(n, flags), used = {};
    for (var a = 0; a < islands.length; a++) {
      var comp = islands[a], got = [];
      for (var b = 0; b < comp.length; b++) {
        var ck = comp[b][0] + ',' + comp[b][1];
        if (clues[ck] !== undefined) got.push(clues[ck]);
      }
      if (got.length !== 1 || comp.length !== got[0]) return false;
      for (var c2 = 0; c2 < comp.length; c2++) {
        var ck2 = comp[c2][0] + ',' + comp[c2][1];
        if (clues[ck2] !== undefined) used[ck2] = 1;
      }
    }
    if (Object.keys(used).length !== keys.length) return false;
    var ocean = [];
    for (i = 0; i < flags.length; i++) if (flags[i] === OCEAN) ocean.push([i % n, Math.floor(i / n)]);
    if (!ocean.length || components(ocean).length !== 1) return false;
    if (has2x2Ocean(n, flags)) return false;
    return true;
  }

  /* Number of answers, up to `limit` — the same rules as solver/rules.py. */
  function countSolutions(stage, limit, nodesLimit) {
    limit = limit || 2;
    nodesLimit = nodesLimit || 2000000;
    var n = stage.size, total = n * n;
    var clues = (stage.clues || []).slice().sort(function (a, b) {
      return a.y - b.y || a.x - b.x;
    });
    if (!clues.length) return { count: 0, solutions: [] };
    var clueId = {};
    var clueList = [];
    for (var c0 = 0; c0 < clues.length; c0++) {
      var c = clues[c0];
      var i0 = c.y * n + c.x;
      clueId[i0] = c0 + 1;
      clueList.push([i0, c0 + 1, c.n]);
    }
    var start = new Array(total);
    for (var i = 0; i < total; i++) start[i] = UNKNOWN;
    var reefs = reefMap(stage);
    for (var rk in reefs) {
      var p = rk.split(',');
      start[(+p[1]) * n + (+p[0])] = reefs[rk];
    }
    for (var q = 0; q < clues.length; q++) {
      var ci0 = clues[q].y * n + clues[q].x;
      if (start[ci0] === OCEAN) return { count: 0, solutions: [] };
      start[ci0] = ISLAND;
    }
    var nb = [];
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var list = [];
        for (var d = 0; d < 4; d++) {
          var nx = x + DIRS[d][0], ny = y + DIRS[d][1];
          if (inb(n, nx, ny)) list.push(ny * n + nx);
        }
        nb.push(list);
      }
    }
    var squares = [];
    for (var sy = 0; sy < n - 1; sy++) {
      for (var sx = 0; sx < n - 1; sx++) {
        squares.push([sy * n + sx, sy * n + sx + 1, (sy + 1) * n + sx, (sy + 1) * n + sx + 1]);
      }
    }
    var found = [], nodes = 0;

    function propagate(v) {
      var changed = true;
      while (changed) {
        changed = false;
        for (var s = 0; s < squares.length; s++) {
          var qd = squares[s], oc = 0;
          for (var t = 0; t < 4; t++) if (v[qd[t]] === OCEAN) oc++;
          if (oc === 4) return false;
          if (oc === 3) {
            for (var t2 = 0; t2 < 4; t2++) {
              if (v[qd[t2]] === UNKNOWN) { v[qd[t2]] = ISLAND; changed = true; }
            }
          }
        }
        for (var ci = 0; ci < clueList.length; ci++) {
          var clue = clueList[ci], ciPos = clue[0], cid = clue[1], k = clue[2];
          if (v[ciPos] !== ISLAND) return false;
          var comp = [ciPos], seen = {}, stack = [ciPos];
          seen[ciPos] = 1;
          while (stack.length) {
            var cur = stack.pop();
            var adj = nb[cur];
            for (var a = 0; a < adj.length; a++) {
              var j = adj[a];
              if (v[j] === ISLAND && !seen[j]) {
                if (clueId[j] !== undefined && clueId[j] !== cid) return false;
                seen[j] = 1;
                comp.push(j);
                stack.push(j);
              }
            }
          }
          if (comp.length > k) return false;
          if (comp.length === k) {
            for (var m = 0; m < comp.length; m++) {
              var mj = nb[comp[m]];
              for (var mm = 0; mm < mj.length; mm++) {
                var jj = mj[mm];
                if (v[jj] === UNKNOWN) { v[jj] = OCEAN; changed = true; }
                else if (v[jj] === ISLAND && !seen[jj]) return false;
              }
            }
          }
        }
        // an unknown cell touching two different clue islands must be ocean
        var owner = new Array(total);
        for (var oi = 0; oi < total; oi++) owner[oi] = -1;
        for (var cl = 0; cl < clueList.length; cl++) {
          var root = clueList[cl][0], id = clueList[cl][1];
          var st2 = [root];
          owner[root] = id;
          while (st2.length) {
            var cu = st2.pop();
           var ad = nb[cu];
            for (var aa = 0; aa < ad.length; aa++) {
              var jn = ad[aa];
              if (v[jn] === ISLAND && owner[jn] < 0) { owner[jn] = id; st2.push(jn); }
            }
          }
        }
        for (var u = 0; u < total; u++) {
          if (v[u] !== UNKNOWN) continue;
          var first = -1, conflict = false;
          var un = nb[u];
          for (var uk = 0; uk < un.length; uk++) {
            var ju = un[uk];
            if (v[ju] === ISLAND && owner[ju] >= 0) {
              if (first < 0) first = owner[ju];
              else if (first !== owner[ju]) { conflict = true; break; }
            }
          }
          if (conflict) { v[u] = OCEAN; changed = true; }
        }
      }
      // a pocket of ocean that can no longer reach the rest is a dead end
      var ocean = [];
      for (var o = 0; o < total; o++) if (v[o] === OCEAN) ocean.push(o);
      if (ocean.length) {
        var seenO = {}, comps = 0, sealed = false;
        for (var f = 0; f < ocean.length; f++) {
          var s0 = ocean[f];
          if (seenO[s0]) continue;
          comps++;
          var st3 = [s0], touch = false;
          seenO[s0] = 1;
          while (st3.length) {
            var cv = st3.pop();
            var av = nb[cv];
            for (var vv = 0; vv < av.length; vv++) {
              var jv = av[vv];
              if (v[jv] === OCEAN && !seenO[jv]) { seenO[jv] = 1; st3.push(jv); }
              else if (v[jv] === UNKNOWN) touch = true;
            }
          }
          if (!touch && comps > 0) sealed = true;
        }
        if (sealed && comps > 1) return false;
      }
      return true;
    }

    function pick(v) {
      var best = -1, score = -1;
      for (var i2 = 0; i2 < total; i2++) {
        if (v[i2] !== UNKNOWN) continue;
        var sc = 0, adj = nb[i2];
        for (var k2 = 0; k2 < adj.length; k2++) {
          if (v[adj[k2]] === ISLAND) sc += 3;
          else if (v[adj[k2]] === OCEAN) sc += 1;
        }
        if (adj.length < 4) sc += 2;
        if (sc > score) { score = sc; best = i2; }
      }
      return best;
    }

    function rec(v) {
      nodes++;
      if (nodes > nodesLimit) throw new Error('solver node limit');
      if (!propagate(v)) return;
      var i3 = pick(v);
      if (i3 < 0) {
        if (isSolved(stage, v)) found.push(v.slice());
        return;
      }
      for (var b = 0; b < 2; b++) {
        var nv = v.slice();
        nv[i3] = b === 0 ? ISLAND : OCEAN;
        rec(nv);
        if (found.length >= limit) return;
      }
    }

    try { rec(start.slice()); } catch (e) { /* node limit: not proven unique */ }
    return { count: found.length, solutions: found };
  }

  global.Rules = {
    UNKNOWN: UNKNOWN, OCEAN: OCEAN, ISLAND: ISLAND, DIRS: DIRS,
    inb: inb, neighbors: neighbors, clueMap: clueMap, reefMap: reefMap,
    solFlags: solFlags, components: components, islandComponents: islandComponents,
    has2x2Ocean: has2x2Ocean, isSolved: isSolved, countSolutions: countSolutions
  };
})(this);
