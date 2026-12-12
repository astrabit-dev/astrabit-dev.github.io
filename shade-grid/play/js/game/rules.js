/* Shade Grid — rules engine.

   The single place that knows what a board means.  Everything else (the
   board, the hint buttons, the check booster, the QA harness) asks this file.
   It is a statement-for-statement mirror of solver/solver_core.py:

     state[i] = -1 unknown, 0 kept (white), 1 shaded

   1. a digit may be kept at most once per row and per column — every other
      copy of it must be shaded,
   2. two shaded cells may not share an edge,
   3. every kept cell must reach every other kept cell through kept cells.

   The deduction engine runs the same four rules in the same order as the
   Python one, including the proof-by-contradiction pass, so the 210/210
   parity check compares two implementations of the same published logic.
*/
(function (global) {
  'use strict';

  var DATA = global.SG_STAGES || { stages: [], daily: [], worlds: [] };
  var UNKNOWN = -1, KEEP = 0, SHADE = 1;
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
      size: size, n: n, map: map, val: [], row: [], col: [], adj: [],
      lines: [], groups: [], key: k
    };
    for (var i = 0; i < n; i++) {
      p.val[i] = parseInt(map.charAt(i), 10);
      p.row[i] = Math.floor(i / size);
      p.col[i] = i % size;
    }
    for (var j = 0; j < n; j++) {
      var out = [], r = p.row[j], c = p.col[j];
      for (var d = 0; d < DIRS.length; d++) {
        var rr = r + DIRS[d][0], cc = c + DIRS[d][1];
        if (rr >= 0 && rr < size && cc >= 0 && cc < size) out.push(rr * size + cc);
      }
      p.adj[j] = out;
    }
    for (var r2 = 0; r2 < size; r2++) {
      var line = [];
      for (var c2 = 0; c2 < size; c2++) line.push(r2 * size + c2);
      p.lines.push(line);
    }
    for (var c3 = 0; c3 < size; c3++) {
      var col = [];
      for (var r3 = 0; r3 < size; r3++) col.push(r3 * size + c3);
      p.lines.push(col);
    }
    for (var li = 0; li < p.lines.length; li++) p.groups.push(lineGroups(p, p.lines[li]));
    cache[k] = p;
    return p;
  }

  function lineGroups(p, line) {
    var order = [], groups = {};
    for (var i = 0; i < line.length; i++) {
      var cb = line[i], v = p.val[cb];
      if (!groups[v]) { groups[v] = []; order.push(v); }
      groups[v].push(cb);
    }
    return order.map(function (v) { return { v: v, cells: groups[v] }; });
  }

  function components(p, cells) {
    var left = {}, count = 0;
    cells.forEach(function (i) { left[i] = true; count++; });
    var out = [];
    while (count > 0) {
      var start = null;
      for (var i = 0; i < p.n; i++) if (left[i]) { start = i; break; }
      if (start === null) break;
      var comp = [start];
      delete left[start]; count--;
      var stack = [start];
      while (stack.length) {
        var cur = stack.pop();
        var ad = p.adj[cur];
        for (var t = 0; t < ad.length; t++) {
          var w = ad[t];
          if (left[w]) { delete left[w]; count--; comp.push(w); stack.push(w); }
        }
      }
      out.push(comp);
    }
    return out;
  }

  function connected(p, cells) {
    if (!cells.length) return true;
    return components(p, cells).length === 1;
  }

  /* ---------- rule checks on a finished board ---------- */
  function shadeConflicts(p, shades) {
    var s = {}, bad = [];
    shades.forEach(function (i) { s[i] = true; });
    shades.forEach(function (i) {
      p.adj[i].forEach(function (j) { if (s[j] && j > i) bad.push([i, j]); });
    });
    return bad;
  }

  function duplicateKeeps(p, keeps) {
    var ks = {}, bad = [];
    keeps.forEach(function (i) { ks[i] = true; });
    for (var li = 0; li < p.lines.length; li++) {
      var groups = p.groups[li];
      for (var g = 0; g < groups.length; g++) {
        var here = groups[g].cells.filter(function (c) { return ks[c]; });
        if (here.length > 1) bad.push({ line: li, value: groups[g].v, cells: here });
      }
    }
    return bad;
  }

  function solved(p, keeps, shades) {
    if (keeps.length + shades.length !== p.n) return false;
    var both = 0;
    keeps.forEach(function (i) { if (shades.indexOf(i) >= 0) both++; });
    if (both) return false;
    if (shadeConflicts(p, shades).length) return false;
    if (duplicateKeeps(p, keeps).length) return false;
    return connected(p, keeps);
  }

  /* ---------- deduction engine (mirror of Python propagate) ---------- */
  function rules(p, state, rec) {
    var progress = false;
    function put(i, v) { state[i] = v; if (rec) rec.push(i + ':' + v); }
    var i, j, g, li;
    /* R1 — two shaded cells may not touch */
    for (i = 0; i < p.n; i++) {
      if (state[i] !== SHADE) continue;
      var ad = p.adj[i];
      for (j = 0; j < ad.length; j++) {
        if (state[ad[j]] === UNKNOWN) { put(ad[j], KEEP); progress = true; }
        else if (state[ad[j]] === SHADE) return { ok: false, progress: progress };
      }
    }
    /* R2 — a digit kept once in a line shades every other copy */
    for (li = 0; li < p.lines.length; li++) {
      var groups = p.groups[li];
      for (g = 0; g < groups.length; g++) {
        var cells = groups[g].cells, kept = [];
        for (i = 0; i < cells.length; i++) if (state[cells[i]] === KEEP) kept.push(cells[i]);
        if (kept.length > 1) return { ok: false, progress: progress };
        if (kept.length === 1) {
          for (i = 0; i < cells.length; i++) {
            if (cells[i] !== kept[0] && state[cells[i]] === UNKNOWN) { put(cells[i], SHADE); progress = true; }
          }
        }
      }
    }
    /* R3 — x ? x along a line: the cell between can never be shaded */
    for (li = 0; li < p.lines.length; li++) {
      var line = p.lines[li];
      for (var q = 0; q + 2 < line.length; q++) {
        if (p.val[line[q]] !== p.val[line[q + 2]]) continue;
        var m = line[q + 1];
        if (state[m] === SHADE) return { ok: false, progress: progress };
        if (state[m] === UNKNOWN) { put(m, KEEP); progress = true; }
      }
    }
    /* R4 — the kept cells must stay one piece */
    var open = [];
    for (i = 0; i < p.n; i++) if (state[i] !== SHADE) open.push(i);
    var comps = components(p, open);
    if (comps.length > 1) {
      var withKeep = comps.filter(function (c) {
        return c.some(function (x) { return state[x] === KEEP; });
      });
      if (withKeep.length > 1) return { ok: false, progress: progress };
      if (withKeep.length === 1) {
        for (var ci = 0; ci < comps.length; ci++) {
          var comp = comps[ci];
          if (comp === withKeep[0] || comp.length > 1) continue;
          if (state[comp[0]] === UNKNOWN) { put(comp[0], SHADE); progress = true; }
        }
      }
    }
    /* a cell that splits the open grid between two groups of kept cells
       can never be shaded */
    for (var v = 0; v < p.n; v++) {
      if (state[v] !== UNKNOWN) continue;
      var rest = open.filter(function (x) { return x !== v; });
      var groups2 = components(p, rest);
      var keepGroups = 0;
      for (var gi = 0; gi < groups2.length; gi++) {
        for (var k2 = 0; k2 < groups2[gi].length; k2++) {
          if (state[groups2[gi][k2]] === KEEP) { keepGroups++; break; }
        }
      }
      if (keepGroups >= 2) { put(v, KEEP); progress = true; }
    }
    return { ok: true, progress: progress };
  }

  function propagate(p, shades, keeps, trace, lookahead) {
    shades = shades || [];
    keeps = keeps || [];
    if (lookahead === undefined) lookahead = true;
    var state = new Array(p.n).fill(UNKNOWN);
    function setv(i, v) { state[i] = v; if (trace) trace.push(i + ':' + v); }
    var i;
    for (i = 0; i < shades.length; i++) if (state[shades[i]] === UNKNOWN) setv(shades[i], SHADE);
    for (i = 0; i < keeps.length; i++) if (state[keeps[i]] === UNKNOWN) setv(keeps[i], KEEP);

    for (var round = 0; round < 400; round++) {
      var res = rules(p, state, trace);
      if (!res.ok) return { state: state, ok: false };
      if (res.progress) continue;
      if (!lookahead) break;
      var moved = false;
      for (i = 0; i < p.n && !moved; i++) {
        if (state[i] !== UNKNOWN) continue;
        var killed = null;
        var tries = [SHADE, KEEP];
        for (var t = 0; t < tries.length; t++) {
          var trial = state.slice();
          trial[i] = tries[t];
          var r2 = rules(p, trial, null);
          if (!r2.ok) { killed = 1 - tries[t]; break; }
        }
        if (killed !== null) { setv(i, killed); moved = true; }
      }
      if (!moved) break;
    }
    return { state: state, ok: true };
  }

  function logicSolved(stage, shades, keeps) {
    var p = parse(stage);
    var r = propagate(p, shades || [], keeps || []);
    if (!r.ok) return false;
    for (var i = 0; i < p.n; i++) if (r.state[i] === UNKNOWN) return false;
    return true;
  }

  function hint(stage, shades, keeps) {
    var p = parse(stage);
    var r = propagate(p, shades, keeps);
    if (!r.ok) return null;
    var i;
    var sh = {}, kp = {};
    (shades || []).forEach(function (x) { sh[x] = true; });
    (keeps || []).forEach(function (x) { kp[x] = true; });
    for (i = 0; i < p.n; i++) if (r.state[i] === SHADE && !sh[i]) return { cell: i, value: SHADE };
    for (i = 0; i < p.n; i++) if (r.state[i] === KEEP && !kp[i]) return { cell: i, value: KEEP };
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

  global.Rules = {
    data: DATA,
    list: list,
    get: get,
    worlds: function () { return DATA.worlds || []; },
    parse: parse,
    components: components,
    connected: connected,
    shadeConflicts: shadeConflicts,
    duplicateKeeps: duplicateKeeps,
    solved: solved,
    propagate: propagate,
    logicSolved: logicSolved,
    hint: hint,
    traceOf: traceOf,
    solution: solution,
    UNKNOWN: UNKNOWN,
    KEEP: KEEP,
    SHADE: SHADE,
    dailyIndex: function () {
      var d = new Date();
      var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      return day % (DATA.daily.length || 30);
    }
  };
})(window);
