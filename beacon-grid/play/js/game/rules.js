/* Beacon Grid — rules engine.

   The single place that knows what a board means.  Everything else (the
   board, the hint button, the booster that auto-marks, the QA harness) asks
   this file.  It is a line-for-line mirror of solver/solver_core.py:

     .  corridor      #  blank pillar     0-4  numbered pillar     G  glass

   1. a beacon lights its cell and both directions of each of the four lines
      until a pillar stops it (glass lets light through),
   2. no two beacons may see each other,
   3. a numbered pillar has exactly that many adjacent beacons,
   4. every non-pillar cell must be lit.

   The deduction engine runs the same four rules in the same order as the
   Python one, so the 210/210 parity check compares two implementations of
   the same published logic, not two guesses.
*/
(function (global) {
  'use strict';

  var DATA = global.BG_STAGES || { stages: [], daily: [], worlds: [] };
  var DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var cache = {};

  function list(daily) { return daily ? DATA.daily : DATA.stages; }

  function get(id, daily) {
    var arr = list(daily);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  function key(stage) { return (stage.daily ? 'd' : 'c') + stage.id; }

  function parse(stage) {
    var k = key(stage);
    if (cache[k]) return cache[k];
    var size = stage.size, n = size * size, map = stage.map;
    var p = {
      size: size, n: n, map: map,
      wall: [], glass: [], clue: {}, placeable: [], fixed: [],
      row: [], col: [], lighters: {}, segments: [], key: k
    };
    for (var i = 0; i < n; i++) {
      var ch = map.charAt(i);
      p.wall[i] = false;
      p.glass[i] = false;
      p.row[i] = Math.floor(i / size);
      p.col[i] = i % size;
      if (ch === '#') p.wall[i] = true;
      else if (ch === 'G') p.glass[i] = true;
      else if (ch >= '0' && ch <= '9') { p.wall[i] = true; p.clue[i] = parseInt(ch, 10); }
      else p.placeable.push(i);
    }
    (stage.fixed || []).forEach(function (f) { if (p.placeable.indexOf(f) >= 0) p.fixed.push(f); });
    p.placeable.forEach(function (c) {
      rayCells(p, c).forEach(function (t) {
        if (!p.wall[t]) (p.lighters[t] = p.lighters[t] || []).push(c);
      });
    });
    for (var i2 = 0; i2 < n; i2++) if (!p.wall[i2] && !p.lighters[i2]) p.lighters[i2] = [];
    p.segments = buildSegments(p);
    cache[k] = p;
    return p;
  }

  function rayCells(p, i) {
    var out = [i], r = p.row[i], c = p.col[i], size = p.size;
    for (var d = 0; d < DIRS.length; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1];
      var rr = r + dr, cc = c + dc;
      while (rr >= 0 && rr < size && cc >= 0 && cc < size) {
        var j = rr * size + cc;
        if (p.wall[j]) break;
        out.push(j);
        rr += dr; cc += dc;
      }
    }
    return out;
  }

  function adjacent(p, i) {
    var out = [], r = p.row[i], c = p.col[i], size = p.size;
    for (var d = 0; d < DIRS.length; d++) {
      var rr = r + DIRS[d][0], cc = c + DIRS[d][1];
      if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
    }
    return out;
  }

  function buildSegments(p) {
    var segs = [], size = p.size;
    for (var horizontal = 1; horizontal >= 0; horizontal--) {
      for (var line = 0; line < size; line++) {
        var cur = [];
        for (var k = 0; k < size; k++) {
          var i = horizontal ? line * size + k : k * size + line;
          if (p.wall[i]) { if (cur.length) segs.push(cur); cur = []; }
          else cur.push(i);
        }
        if (cur.length) segs.push(cur);
      }
    }
    return segs;
  }

  /* ---------- rule checks ---------- */
  function litMap(p, bulbs) {
    var lit = new Array(p.n).fill(false);
    var hray = new Array(p.n).fill(false), vray = new Array(p.n).fill(false);
    var set = {};
    bulbs.forEach(function (b) { set[b] = true; });
    bulbs.forEach(function (b) {
      var cells = rayCells(p, b);
      cells.forEach(function (t) { lit[t] = true; });
      for (var d = 0; d < 4; d++) {
        var dr = DIRS[d][0], dc = DIRS[d][1], rr = p.row[b] + dr, cc = p.col[b] + dc;
        while (rr >= 0 && rr < p.size && cc >= 0 && cc < p.size) {
          var j = rr * p.size + cc;
          if (p.wall[j]) break;
          if (dr === 0) hray[j] = true; else vray[j] = true;
          rr += dr; cc += dc;
        }
      }
    });
    return { lit: lit, hray: hray, vray: vray, set: set };
  }

  function conflicts(p, bulbs) {
    var set = {};
    bulbs.forEach(function (b) { set[b] = true; });
    var out = [];
    p.segments.forEach(function (seg) {
      var here = seg.filter(function (i) { return set[i]; });
      for (var a = 0; a < here.length; a++) {
        for (var b = a + 1; b < here.length; b++) out.push([here[a], here[b]]);
      }
    });
    return out;
  }

  function clueErrors(p, bulbs) {
    var set = {};
    bulbs.forEach(function (b) { set[b] = true; });
    var out = [];
    Object.keys(p.clue).forEach(function (w) {
      var got = adjacent(p, Number(w)).filter(function (j) { return set[j]; }).length;
      if (got !== p.clue[w]) out.push({ wall: Number(w), need: p.clue[w], got: got });
    });
    return out;
  }

  function unlit(p, bulbs) {
    var l = litMap(p, bulbs).lit;
    var out = [];
    for (var i = 0; i < p.n; i++) if (!p.wall[i] && !l[i]) out.push(i);
    return out;
  }

  function solved(p, bulbs) {
    var L = litMap(p, bulbs);
    for (var k = 0; k < bulbs.length; k++) if (p.placeable.indexOf(bulbs[k]) < 0) return false;
    if (conflicts(p, bulbs).length) return false;
    if (clueErrors(p, bulbs).length) return false;
    var dark = unlit(p, bulbs);
    if (dark.length) return false;
    for (var f = 0; f < p.fixed.length; f++) if (!L.set[p.fixed[f]]) return false;
    return true;
  }

  /* ---------- deduction engine (mirror of Python propagate) ---------- */
  function propagate(p, bulbs, empties, trace) {
    bulbs = bulbs || [];
    empties = empties || [];
    var state = new Array(p.n).fill(null);
    function setv(i, v) {
      state[i] = v;
      if (trace) trace.push(i + ':' + v);
    }
    p.fixed.forEach(function (f) { setv(f, 1); });
    bulbs.forEach(function (i) { if (!p.wall[i]) setv(i, 1); });
    empties.forEach(function (i) { if (!p.wall[i] && state[i] === null) setv(i, 0); });

    for (var round = 0; round < 400; round++) {
      var progress = false;
      /* A — a beacon's rays forbid every other beacon on them */
      for (var i = 0; i < p.n; i++) {
        if (state[i] !== 1) continue;
        var cells = rayCells(p, i);
        for (var k = 0; k < cells.length; k++) {
          var t = cells[k];
          if (t !== i && state[t] === null) { setv(t, 0); progress = true; }
        }
      }
      /* B — numbered pillars */
      var w;
      for (w = 0; w < p.n; w++) {
        if (p.clue[w] === undefined) continue;
        var need = p.clue[w], adj = adjacent(p, w);
        var got = 0, unknown = [];
        for (var a = 0; a < adj.length; a++) {
          if (state[adj[a]] === 1) got++;
          else if (state[adj[a]] === null) unknown.push(adj[a]);
        }
        if (got > need) return { state: state, ok: false };
        if (got === need && unknown.length) {
          for (var u = 0; u < unknown.length; u++) setv(unknown[u], 0);
          progress = true;
        } else if (got + unknown.length === need && unknown.length) {
          for (var u2 = 0; u2 < unknown.length; u2++) setv(unknown[u2], 1);
          progress = true;
        }
      }
      /* C — every unlit cell needs at least one possible light source */
      var lit = new Array(p.n).fill(false);
      for (var b = 0; b < p.n; b++) {
        if (state[b] !== 1) continue;
        var rc = rayCells(p, b);
        for (var q = 0; q < rc.length; q++) lit[rc[q]] = true;
      }
      for (var c = 0; c < p.n; c++) {
        if (p.wall[c] || lit[c]) continue;
        var src = p.lighters[c] || [], open = [], hasBulb = false;
        for (var s = 0; s < src.length; s++) {
          if (state[src[s]] === 1) hasBulb = true;
          else if (state[src[s]] === null) open.push(src[s]);
        }
        if (hasBulb) continue;
        if (!open.length) return { state: state, ok: false };
        if (open.length === 1) { setv(open[0], 1); progress = true; }
      }
      if (!progress) break;
    }
    return { state: state, ok: true };
  }

  function logicSolved(stage, bulbs) {
    var p = parse(stage);
    var r = propagate(p, bulbs || [], []);
    if (!r.ok) return false;
    for (var i = 0; i < p.n; i++) if (p.placeable.indexOf(i) >= 0 && r.state[i] === null) return false;
    return true;
  }

  function hint(stage, bulbs, empties) {
    var p = parse(stage);
    var r = propagate(p, bulbs, empties);
    if (!r.ok) return null;
    var i;
    for (i = 0; i < p.n; i++) {
      if (r.state[i] === 1 && bulbs.indexOf(i) < 0) return { cell: i, value: 1 };
    }
    for (i = 0; i < p.n; i++) {
      if (r.state[i] === 0 && empties.indexOf(i) < 0) return { cell: i, value: 0 };
    }
    return null;
  }

  function traceOf(stage) {
    var p = parse(stage);
    var tr = [];
    propagate(p, [], [], tr);
    return tr;
  }

  function solution(stage) {
    var out = [];
    for (var i = 0; i < stage.sol.length; i++) if (stage.sol.charAt(i) === '1') out.push(i);
    return out;
  }

  function litTotal(p) {
    var c = 0;
    for (var i = 0; i < p.n; i++) if (!p.wall[i]) c++;
    return c;
  }

  global.Rules = {
    data: DATA,
    list: list,
    get: get,
    worlds: function () { return DATA.worlds || []; },
    parse: parse,
    rayCells: rayCells,
    adjacent: adjacent,
    litMap: litMap,
    conflicts: conflicts,
    clueErrors: clueErrors,
    unlit: unlit,
    solved: solved,
    propagate: propagate,
    logicSolved: logicSolved,
    hint: hint,
    traceOf: traceOf,
    solution: solution,
    litTotal: litTotal,
    dailyIndex: function () {
      var d = new Date();
      var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      return day % (DATA.daily.length || 30);
    }
  };
})(window);
