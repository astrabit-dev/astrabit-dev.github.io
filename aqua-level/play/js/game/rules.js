/* Aqua Level — rules engine (JavaScript side).

   The one place that knows what a board means: the board, the hint booster,
   the water preview and the QA harness all ask this file.  It is a
   statement-for-statement mirror of solver/solver_core.py, so the 210-stage
   parity check compares two independent builds of the same published logic.

   Board data (window.AQ_STAGES, built by tools/build_data.py):
     size    grid side
     map     one tank letter per cell, row-major (colour / thick borders)
     comps   compartments - the physics units (a valved tank has two)
     valves  [cell, cell] seams drawn as a valve
     rc, cc  row and column water clues
     sol     '0'/'1' per cell - the answer
     given   '0'/'1'/'.' per cell - locked from the start

   Physics inside one compartment: a row is water or dry as a whole, and a wet
   row always sits below (never above) a dry row of the same compartment.
   Level L means the highest L rows of the compartment are water.
*/
(function (global) {
  'use strict';

  var DATA = global.AQ_STAGES || { stages: [], daily: [], worlds: [] };
  var cache = {};

  function Has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function list(daily) { return daily ? DATA.daily : DATA.stages; }

  function get(id, daily) {
    var arr = list(daily);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  function key(stage) { return (stage.daily ? 'd' : 'c') + stage.id + '|' + stage.map; }

  function parse(stage) {
    var k = key(stage);
    if (cache[k]) return cache[k];
    var size = stage.size, n = size * size;
    var comps = stage.comps.map(function (c) { return c.slice().sort(function (a, b) { return a - b; }); });
    var compOf = new Array(n), ci, i;
    for (i = 0; i < n; i++) compOf[i] = -1;
    for (ci = 0; ci < comps.length; ci++) for (i = 0; i < comps[ci].length; i++) compOf[comps[ci][i]] = ci;
    var rowsOf = [], rowCells = [];
    for (ci = 0; ci < comps.length; ci++) {
      var seen = {}, rows = [], rc = {};
      for (i = 0; i < comps[ci].length; i++) {
        var cell = comps[ci][i], r = Math.floor(cell / size);
        if (!seen[r]) { seen[r] = true; rows.push(r); }
        if (!rc[r]) rc[r] = [];
        rc[r].push(cell);
      }
      rows.sort(function (a, b) { return a - b; });
      rowsOf.push(rows);
      rowCells.push(rc);
    }
    var p = {
      size: size, n: n, map: stage.map, comps: comps, compOf: compOf,
      rowsOf: rowsOf, rowCells: rowCells,
      h: rowsOf.map(function (r) { return r.length; }),
      rc: stage.rc.slice(), cc: stage.cc.slice(),
      sol: stage.sol || '', given: stage.given || new Array(n + 1).join('.'), key: k
    };
    cache[k] = p;
    return p;
  }

  function levelCells(p, ci, L) {
    var rows = p.rowsOf[ci], h = rows.length, out = [];
    if (L <= 0) return out;
    for (var i = h - L; i < h; i++) {
      var cells = p.rowCells[ci][rows[i]];
      for (var j = 0; j < cells.length; j++) out.push(cells[j]);
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function bounds(p, preset) {
    var C = p.comps.length, lo = new Array(C), hi = new Array(C), ci;
    for (ci = 0; ci < C; ci++) { lo[ci] = 0; hi[ci] = p.h[ci]; }
    var groups = [p.given];
    if (preset) groups.push(preset);
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      if (!group) continue;
      for (var k in group) {
        if (!Has(group, k)) continue;
        var want = group[k];
        if (want === '1') want = 1;
        if (want === '0') want = 0;
        if (want !== 0 && want !== 1) continue;
        var cell = parseInt(k, 10);
        ci = p.compOf[cell];
        if (ci < 0) continue;
        var rows = p.rowsOf[ci], r = Math.floor(cell / p.size);
        var idx = rows.indexOf(r);
        if (idx < 0) continue;
        var h = rows.length;
        if (want === 1) { if (h - idx > lo[ci]) lo[ci] = h - idx; }
        else { if (h - idx - 1 < hi[ci]) hi[ci] = h - idx - 1; }
      }
    }
    return { lo: lo, hi: hi, bad: lo.some(function (v, i) { return v > hi[i]; }) };
  }

  /* per-compartment contribution of every level, and the suffix maxima the
     search prunes with - built once per board */
  function searchData(p, lo, hi) {
    var size = p.size, C = p.comps.length, ci, r, c, L;
    var cand = [];
    for (ci = 0; ci < C; ci++) {
      var per = [], rows = p.rowsOf[ci], h = rows.length;
      for (L = 0; L <= h; L++) {
        var rp = [], cp = [], colcount = {};
        for (var i = h - L; i < h; i++) {
          var cells = p.rowCells[ci][rows[i]];
          rp.push([rows[i], cells.length]);
          for (var j = 0; j < cells.length; j++) {
            var col = cells[j] % size;
            colcount[col] = (colcount[col] || 0) + 1;
          }
        }
        for (c in colcount) if (Has(colcount, c)) cp.push([parseInt(c, 10), colcount[c]]);
        per.push([rp, cp]);
      }
      cand.push(per);
    }
    var sufRow = [], sufCol = [];
    for (var q = 0; q < C + 1; q++) {
      sufRow.push(new Array(size));
      sufCol.push(new Array(size));
      for (i = 0; i < size; i++) { sufRow[q][i] = 0; sufCol[q][i] = 0; }
    }
    for (ci = C - 1; ci >= 0; ci--) {
      var bestR = new Array(size), bestC = new Array(size);
      for (i = 0; i < size; i++) { bestR[i] = 0; bestC[i] = 0; }
      for (L = lo[ci]; L <= hi[ci]; L++) {
        var d = cand[ci][L], rr, cc2;
        for (rr = 0; rr < d[0].length; rr++) if (d[0][rr][1] > bestR[d[0][rr][0]]) bestR[d[0][rr][0]] = d[0][rr][1];
        for (cc2 = 0; cc2 < d[1].length; cc2++) if (d[1][cc2][1] > bestC[d[1][cc2][0]]) bestC[d[1][cc2][0]] = d[1][cc2][1];
      }
      for (i = 0; i < size; i++) {
        sufRow[ci][i] = bestR[i] + sufRow[ci + 1][i];
        sufCol[ci][i] = bestC[i] + sufCol[ci + 1][i];
      }
    }
    return { cand: cand, sufRow: sufRow, sufCol: sufCol };
  }

  var BUDGET = 400000;

  function countBounded(p, lo, hi, sd, limit) {
    var size = p.size, C = p.comps.length, rc = p.rc, cc = p.cc;
    for (var q = 0; q < C; q++) if (lo[q] > hi[q]) return { list: [], budget: false };
    var rowc = new Array(size), colc = new Array(size), levels = new Array(C), i;
    for (i = 0; i < size; i++) { rowc[i] = 0; colc[i] = 0; }
    var found = [], nodes = 0, blew = false;

    function dfs(ci) {
      if (found.length >= limit) return;
      nodes++;
      if (nodes > BUDGET) { blew = true; throw 'budget'; }
      if (ci === C) {
        var okEnd = true;
        for (var r = 0; r < size; r++) if (rowc[r] !== rc[r]) okEnd = false;
        for (var c = 0; c < size; c++) if (colc[c] !== cc[c]) okEnd = false;
        if (okEnd) found.push(levels.slice());
        return;
      }
      var nxtR = sd.sufRow[ci + 1], nxtC = sd.sufCol[ci + 1];
      for (var L = lo[ci]; L <= hi[ci]; L++) {
        var d = sd.cand[ci][L], rp = d[0], cp = d[1], k;
        for (k = 0; k < rp.length; k++) rowc[rp[k][0]] += rp[k][1];
        for (k = 0; k < cp.length; k++) colc[cp[k][0]] += cp[k][1];
        var ok = true;
        for (var r2 = 0; r2 < size; r2++) {
          var v = rowc[r2];
          if (v > rc[r2] || v + nxtR[r2] < rc[r2]) { ok = false; break; }
        }
        if (ok) {
          for (var c2 = 0; c2 < size; c2++) {
            var w = colc[c2];
            if (w > cc[c2] || w + nxtC[c2] < cc[c2]) { ok = false; break; }
          }
        }
        if (ok) { levels[ci] = L; dfs(ci + 1); }
        for (k = 0; k < rp.length; k++) rowc[rp[k][0]] -= rp[k][1];
        for (k = 0; k < cp.length; k++) colc[cp[k][0]] -= cp[k][1];
        if (found.length >= limit || blew) return;
      }
    }
    try { dfs(0); } catch (e) { if (e !== 'budget') throw e; }
    return { list: found, budget: blew };
  }

  function countSolutions(stage, preset, limit) {
    var p = parse(stage);
    limit = limit || 2;
    var b = bounds(p, preset);
    if (b.bad) return [];
    var sd = searchData(p, b.lo, b.hi);
    return countBounded(p, b.lo, b.hi, sd, limit).list;
  }

  /* Deduction: assume each level of an open compartment, keep the survivors.
     One survivor is a forced level, so every cell it decides is true of the
     unique answer - the player never has to guess. */
  function propagate(stage, preset) {
    var p = parse(stage);
    var b = bounds(p, preset);
    var C = p.comps.length, ci;
    if (b.bad) return { ok: false, trace: [], levels: new Array(C), solved: false, lo: b.lo, hi: b.hi };
    var lo = b.lo, hi = b.hi, trace = [];
    for (ci = 0; ci < C; ci++) if (lo[ci] === hi[ci]) { /* already pinned by a locked cell */ }
    while (true) {
      var changed = false;
      for (ci = 0; ci < C; ci++) {
        if (lo[ci] === hi[ci]) continue;
        var alive = [];
        for (var L = lo[ci]; L <= hi[ci]; L++) {
          var tlo = lo.slice(), thi = hi.slice();
          tlo[ci] = L; thi[ci] = L;
          var sd = searchData(p, tlo, thi);
          var res = countBounded(p, tlo, thi, sd, 1);
          if (res.budget) return { ok: false, trace: trace, levels: new Array(C), solved: false, lo: lo, hi: hi, budget: true };
          if (res.list.length) alive.push(L);
        }
        if (!alive.length) return { ok: false, trace: trace, levels: new Array(C), solved: false, lo: lo, hi: hi };
        if (alive.length === 1) {
          lo[ci] = alive[0]; hi[ci] = alive[0];
          trace.push(ci + ':' + alive[0]);
          changed = true;
        }
      }
      if (!changed) break;
    }
    var levels = new Array(C), solvedAll = true;
    for (ci = 0; ci < C; ci++) {
      levels[ci] = lo[ci] === hi[ci] ? lo[ci] : null;
      if (levels[ci] === null) solvedAll = false;
    }
    return { ok: true, trace: trace, levels: levels, solved: solvedAll, lo: lo, hi: hi };
  }

  /* Does this water map satisfy physics and every clue?  Cells that are not
     water count as empty, so matching totals plus sound physics is enough. */
  function solved(stage, water) {
    var p = parse(stage), size = p.size, i, r, c;
    var rowc = new Array(size), colc = new Array(size);
    for (i = 0; i < size; i++) { rowc[i] = 0; colc[i] = 0; }
    for (i = 0; i < p.n; i++) {
      if (!water[i]) continue;
      r = Math.floor(i / size); c = i % size;
      rowc[r]++; colc[c]++;
    }
    for (r = 0; r < size; r++) if (rowc[r] !== p.rc[r]) return false;
    for (c = 0; c < size; c++) if (colc[c] !== p.cc[c]) return false;
    for (var ci = 0; ci < p.comps.length; ci++) {
      var rows = p.rowsOf[ci], h = rows.length, wet = [];
      for (var idx = 0; idx < h; idx++) {
        var cells = p.rowCells[ci][rows[idx]], n = 0;
        for (i = 0; i < cells.length; i++) if (water[cells[i]]) n++;
        if (n === 0) continue;
        if (n !== cells.length) return false;
        wet.push(idx);
      }
      if (wet.length) {
        for (var t = 0; t < wet.length; t++) if (wet[t] !== h - wet.length + t) return false;
      }
    }
    return true;
  }

  /* Live audit for the toolbar: what is wrong right now, if anything. */
  function check(stage, water, mark) {
    var p = parse(stage), size = p.size, i, r, c;
    water = water || {}; mark = mark || {};
    var rowc = new Array(size), colc = new Array(size);
    for (i = 0; i < size; i++) { rowc[i] = 0; colc[i] = 0; }
    for (i = 0; i < p.n; i++) {
      if (!water[i]) continue;
      r = Math.floor(i / size); c = i % size;
      rowc[r]++; colc[c]++;
    }
    var res = { rowCount: rowc, colCount: colc, rowOver: [], colOver: [],
                rowDone: [], colDone: [], floating: [], clash: [], partial: [] };
    for (r = 0; r < size; r++) {
      if (rowc[r] > p.rc[r]) res.rowOver.push(r);
      if (rowc[r] === p.rc[r]) res.rowDone.push(r);
    }
    for (c = 0; c < size; c++) {
      if (colc[c] > p.cc[c]) res.colOver.push(c);
      if (colc[c] === p.cc[c]) res.colDone.push(c);
    }
    for (var ci = 0; ci < p.comps.length; ci++) {
      var rows = p.rowsOf[ci], h = rows.length, wet = [];
      for (var idx = 0; idx < h; idx++) {
        var cells = p.rowCells[ci][rows[idx]], n = 0;
        for (i = 0; i < cells.length; i++) {
          if (water[cells[i]]) n++;
          if (water[cells[i]] && mark[cells[i]]) res.clash.push(cells[i]);
        }
        if (n === 0) { wet.push(0); continue; }
        if (n !== cells.length) { res.partial.push(ci); wet.push(1); continue; }
        wet.push(1);
      }
      var seenDry = false, floats = false;
      for (var t = h - 1; t >= 0; t--) {
        if (wet[t]) { if (seenDry) floats = true; }
        else seenDry = true;
      }
      if (floats) res.floating.push(ci);
    }
    return res;
  }

  function hint(stage, preset, want) {
    var p = parse(stage);
    var r = propagate(stage, preset);
    if (!r.ok) return null;
    var best = null;
    for (var ci = 0; ci < p.comps.length; ci++) {
      var L = r.levels[ci];
      if (L === null || L === undefined) continue;
      var vals = {}, cells = p.comps[ci], i;
      for (i = 0; i < cells.length; i++) vals[cells[i]] = 0;
      var wet = levelCells(p, ci, L);
      for (i = 0; i < wet.length; i++) vals[wet[i]] = 1;
      for (i = 0; i < cells.length; i++) {
        var cell = cells[i], have = null;
        if (preset && Has(preset, cell)) {
          have = preset[cell] === '1' ? 1 : (preset[cell] === '0' ? 0 : null);
        }
        if (have !== null) continue;
        var cand = { cell: cell, value: vals[cell] };
        if (want === undefined || want === null || vals[cell] === want) return cand;
        if (!best) best = cand;
      }
    }
    return best;
  }

  /* One click per wet row of every compartment clears the board. */
  function solutionClicks(stage) {
    var p = parse(stage), out = [];
    for (var ci = 0; ci < p.comps.length; ci++) {
      var rows = p.rowsOf[ci], h = rows.length;
      var wetRows = {};
      for (var i = 0; i < p.comps[ci].length; i++) {
        var cell = p.comps[ci][i];
        if (p.sol.charAt(cell) === '1') wetRows[Math.floor(cell / p.size)] = true;
      }
      for (i = 0; i < h; i++) {
        var row = rows[i];
        if (!wetRows[row]) continue;
        var cells = p.rowCells[ci][row], pick = -1;
        for (var j = 0; j < cells.length; j++) {
          if (p.given.charAt(cells[j]) === '.') { pick = cells[j]; break; }
        }
        if (pick >= 0) out.push(pick);
      }
    }
    return out;
  }

  function solutionWater(stage) {
    var p = parse(stage), out = {};
    for (var i = 0; i < p.n; i++) if (p.sol.charAt(i) === '1') out[i] = 1;
    return out;
  }

  function waterTotal(stage) {
    var p = parse(stage), n = 0;
    for (var i = 0; i < p.rc.length; i++) n += p.rc[i];
    return n;
  }

  global.Rules = {
    data: DATA,
    list: list,
    get: get,
    parse: parse,
    worlds: function () { return DATA.worlds || []; },
    levelCells: levelCells,
    bounds: bounds,
    countSolutions: countSolutions,
    propagate: propagate,
    solved: solved,
    check: check,
    hint: hint,
    solutionClicks: solutionClicks,
    solutionWater: solutionWater,
    waterTotal: waterTotal,
    traceOf: function (stage) { return propagate(stage).trace; },
    dailyIndex: function () {
      var d = new Date();
      var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      return day % (DATA.daily.length || 30);
    }
  };
})(window);
