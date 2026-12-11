/* Mine Grid — rules engine (shared by the game, the hint system and the QA
   harness). It knows the mine layout and answers: what does this tile's number
   mean, which tile can be proven next, is the board finished.

   The deduction is the same one the Python solver ran over all 210 stages:
   unit rules, the pair rule over two clues, then an exact per-component
   satisfiability fallback. Every conclusion is entailed by the numbers the
   player can see, so a hint never guesses. */
(function (global) {
  'use strict';

  var DATA = global.MG_STAGES || { stages: [], daily: [], worlds: [] };

  function stageList(daily) { return daily ? DATA.daily : DATA.stages; }

  function get(id, daily) {
    var list = stageList(daily);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  var nbCache = {};
  function neighbours(size) {
    if (nbCache[size]) return nbCache[size];
    var out = [];
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var ns = [];
        for (var dr = -1; dr <= 1; dr++) {
          for (var dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            var rr = r + dr, cc = c + dc;
            if (rr >= 0 && rr < size && cc >= 0 && cc < size) ns.push(rr * size + cc);
          }
        }
        out.push(ns);
      }
    }
    nbCache[size] = out;
    return out;
  }

  var boardCache = {};
  function board(stage) {
    if (boardCache[stage.id + (stage.daily ? 'd' : 'c')]) return boardCache[stage.id + (stage.daily ? 'd' : 'c')];
    var size = stage.size, n = size * size, nb = neighbours(size);
    var sol = typeof stage.sol === 'string' ? stage.sol.split('').map(Number) : stage.sol.slice();
    var dbl = {};
    (stage.dbl || []).forEach(function (i) { dbl[i] = true; });
    var w = [];
    for (var i = 0; i < n; i++) w.push(dbl[i] ? 2 : 1);
    var num = [];
    for (var k = 0; k < n; k++) {
      if (sol[k]) { num.push(-1); continue; }
      var s = 0;
      for (var j = 0; j < nb[k].length; j++) if (sol[nb[k][j]]) s += w[nb[k][j]];
      num.push(s);
    }
    var b = { size: size, n: n, nb: nb, sol: sol, dbl: dbl, w: w, num: num, total: stage.mines };
    boardCache[stage.id + (stage.daily ? 'd' : 'c')] = b;
    return b;
  }

  /* ---------- exact local search (mirrors solver_core._dfs_sat) ---------- */
  function sat(vals, cons, cap) {
    var clist = [];
    var byCell = {};
    var i, j;
    for (i = 0; i < cons.length; i++) {
      var cells = cons[i][0], rem = cons[i][1];
      var part = 0, rest = 0;
      for (j = 0; j < cells.length; j++) {
        var c = cells[j][0], w = cells[j][1];
        rest += w;
        if (vals[c] !== undefined) { part += w * vals[c]; rest -= w; }
      }
      clist.push({ cells: cells, rem: rem, part: part, rest: rest });
      for (j = 0; j < cells.length; j++) {
        (byCell[cells[j][0]] = byCell[cells[j][0]] || []).push(i);
      }
    }
    var free = [];
    for (var key in byCell) if (vals[key] === undefined) free.push(Number(key));
    var nodes = 0;

    function check(list) {
      for (var k = 0; k < list.length; k++) {
        var e = clist[list[k]];
        if (e.part > e.rem || e.part + e.rest < e.rem) return false;
      }
      return true;
    }
    function weightOf(entry, c) {
      for (var k = 0; k < entry.cells.length; k++) if (entry.cells[k][0] === c) return entry.cells[k][1];
      return 0;
    }
    function place(c, v) {
      var touched = byCell[c] || [];
      for (var k = 0; k < touched.length; k++) {
        var e = clist[touched[k]], w = weightOf(e, c);
        e.part += w * v; e.rest -= w;
      }
      return touched;
    }
    function rec(pos) {
      nodes++;
      if (nodes > cap) throw { budget: true };
      if (pos === free.length) {
        for (var k = 0; k < clist.length; k++) if (clist[k].part !== clist[k].rem) return false;
        return true;
      }
      var c = free[pos];
      for (var v = 1; v >= 0; v--) {
        var touched = place(c, v);
        var ok = check(touched) && rec(pos + 1);
        for (var k2 = 0; k2 < touched.length; k2++) {
          var e2 = clist[touched[k2]], w2 = weightOf(e2, c);
          e2.part -= w2 * v; e2.rest += w2;
        }
        if (ok) return true;
      }
      return false;
    }
    for (var q = 0; q < clist.length; q++) {
      if (clist[q].part > clist[q].rem || clist[q].part + clist[q].rest < clist[q].rem) return false;
    }
    return rec(0);
  }

  function componentForced(cells, cons, weights, cap) {
    var forced = {};
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i], w = weights[c], one, zero;
      var fix1 = cons.concat([[[[c, w]], w]]);
      var fix0 = cons.concat([[[[c, w]], 0]]);
      try { one = sat({}, fix1, cap); } catch (e) { return {}; }
      if (!one) { forced[c] = 0; continue; }
      try { zero = sat({}, fix0, cap); } catch (e) { return {}; }
      if (!zero) forced[c] = 1;
    }
    return forced;
  }

  /* ---------- deduction over what the player can see ---------- */

  /* Clue constraints for every opened number, with already-proven mines
     subtracted from its remaining requirement. */
  function constraints(b, openedOf, mine) {
    var cons = [], j;
    for (var i = 0; i < b.n; i++) {
      if (!openedOf[i] || b.sol[i]) continue;
      var cells = [], known = 0;
      for (j = 0; j < b.nb[i].length; j++) {
        var t = b.nb[i][j];
        if (openedOf[t]) continue;
        if (mine[t]) { known += b.w[t]; continue; }
        cells.push([t, b.w[t]]);
      }
      if (!cells.length) continue;
      cons.push([cells, b.num[i] - known]);
    }
    return cons;
  }

  function pairRules(cons, out) {
    for (var a = 0; a < cons.length; a++) {
      var ma = {}, sa = {};
      cons[a][0].forEach(function (p) { ma[p[0]] = p[1]; sa[p[0]] = true; });
      for (var b2 = a + 1; b2 < cons.length; b2++) {
        var mb = {}, sb = {};
        cons[b2][0].forEach(function (p) { mb[p[0]] = p[1]; sb[p[0]] = true; });
        var xSet = [], ySet = [], wx = 0, wy = 0, k;
        for (k in sa) if (!sb[k]) { xSet.push(Number(k)); wx += ma[k]; }
        for (k in sb) if (!sa[k]) { ySet.push(Number(k)); wy += mb[k]; }
        if (!xSet.length && !ySet.length) continue;
        var diff = cons[a][1] - cons[b2][1];
        if (xSet.length && diff === wx) {
          xSet.forEach(function (c) { out.push({ cell: c, value: 1, why: 'pair' }); });
          ySet.forEach(function (c) { out.push({ cell: c, value: 0, why: 'pair' }); });
        } else if (ySet.length && diff === -wy) {
          ySet.forEach(function (c) { out.push({ cell: c, value: 1, why: 'pair' }); });
          xSet.forEach(function (c) { out.push({ cell: c, value: 0, why: 'pair' }); });
        }
      }
    }
  }

  /* Everything the numbers prove, run to closure. Nothing here uses flags or
     guesses, so every entry holds in every layout consistent with the board. */
  function deduce(stage, openedOf) {
    var b = board(stage);
    var mine = {}, safe = {}, seen = {};
    var out = [];
    function add(cell, value, why) {
      if (openedOf[cell] || mine[cell] || safe[cell]) return false;
      if (value === 1) mine[cell] = true; else safe[cell] = true;
      out.push({ cell: cell, value: value, why: why });
      return true;
    }
    for (var round = 0; round < 400; round++) {
      var progress = false, i;
      var cons = constraints(b, openedOf, mine);
      var unknown = [], remTotal = b.total;
      for (i = 0; i < b.n; i++) {
        if (openedOf[i]) continue;
        if (mine[i]) { remTotal -= b.w[i]; continue; }
        unknown.push(i);
      }
      if (unknown.length) {
        if (remTotal <= 0) unknown.forEach(function (c) { if (add(c, 0, 'global')) progress = true; });
        else if (remTotal >= unknown.reduce(function (s, c) { return s + b.w[c]; }, 0)) {
          unknown.forEach(function (c) { if (add(c, 1, 'global')) progress = true; });
        }
      }
      cons = constraints(b, openedOf, mine);
      for (i = 0; i < cons.length; i++) {
        var wsum = cons[i][0].reduce(function (s, p) { return s + p[1]; }, 0);
        if (cons[i][1] <= 0) cons[i][0].forEach(function (p) { if (add(p[0], 0, 'unit')) progress = true; });
        else if (cons[i][1] >= wsum) cons[i][0].forEach(function (p) { if (add(p[0], 1, 'unit')) progress = true; });
      }
      if (!progress) {
        var pair = [];
        cons = constraints(b, openedOf, mine);
        pairRules(cons, pair);
        pair.forEach(function (d) { if (add(d.cell, d.value, 'pair')) progress = true; });
      }
      if (!progress && cons.length) {
        var parent = {};
        function find(x) { while (parent[x] !== undefined && parent[x] !== x) x = parent[x]; return x; }
        cons.forEach(function (cs) {
          var first = cs[0][0][0];
          if (parent[first] === undefined) parent[first] = first;
          cs[0].forEach(function (p) {
            if (parent[p[0]] === undefined) parent[p[0]] = p[0];
            var ra = find(first), rb = find(p[0]);
            if (ra !== rb) parent[ra] = rb;
          });
        });
        var groups = {};
        for (var key in parent) {
          var root = find(Number(key));
          (groups[root] = groups[root] || []).push(Number(key));
        }
        for (var g in groups) {
          var set = {}, cells = groups[g];
          cells.forEach(function (c) { set[c] = true; });
          var sub = cons.filter(function (cs) { return cs[0].every(function (p) { return set[p[0]]; }); });
          var got = componentForced(cells, sub, b.w, 1800);
          for (var cell in got) if (add(Number(cell), got[cell], 'exact')) progress = true;
          if (progress) break;
        }
      }
      if (!progress) break;
    }
    return out;
  }

  /* one provable cell for the hint button: a safe tile if there is one */
  function firstHint(stage, openedOf, flags) {
    var got = deduce(stage, openedOf);
    if (flags) {
      got = got.filter(function (d) { return !(flags[d.cell] > 0); });
      if (!got.length) got = deduce(stage, openedOf);
    }
    if (!got.length) return null;
    if (typeof stage._hintIdx !== 'number') stage._hintIdx = 0;
    var safes = got.filter(function (d) { return d.value === 0; });
    var pool = safes.length ? safes : got;
    var pick = pool[stage._hintIdx % pool.length];
    stage._hintIdx++;
    return pick;
  }

  function solved(stage, openedOf, flags) {
    var b = board(stage);
    for (var i = 0; i < b.n; i++) {
      if (b.sol[i]) {
        if (!flags || (flags[i] || 0) < (b.dbl[i] ? 2 : 1)) return false;
      } else if (!openedOf[i]) return false;
    }
    return true;
  }

  function safeOpenCount(stage) {
    var b = board(stage);
    var c = 0;
    for (var i = 0; i < b.n; i++) if (!b.sol[i]) c++;
    return c;
  }

  global.Rules = {
    data: DATA,
    get: get,
    list: stageList,
    board: board,
    neighbours: neighbours,
    deduce: deduce,
    hint: firstHint,
    solved: solved,
    safeOpenCount: safeOpenCount,
    worlds: function () { return DATA.worlds || []; }
  };
})(window);
