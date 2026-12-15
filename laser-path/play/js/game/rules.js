/* Laser Path — rules engine (JavaScript side).

   The one place that knows what a board means: the board, the hint booster,
   the beam preview and the QA harness all ask this file.  It is a
   statement-for-statement mirror of solver/solver_core.py, so the 210-stage
   parity check compares two independent builds of the same published logic.

   map, one character per cell, row-major:
     '.' floor      '#' rock        'G' exit gate
     '<' '>' '^' 'v' emitter        '*' crystal
     '/' fixed mirror               '\\' fixed mirror       '?' slot (player)

   A beam leaves the emitter, reflects off every mirror, is stopped by a rock,
   an emitter or the grid edge, ends at the gate, and lights crystals it
   crosses.  '/' turns N->E E->N S->W W->S, '\\' turns N->W W->N S->E E->S.

   Solved: every crystal lit, every slot crossed, the gate reached.
*/
(function (global) {
  'use strict';

  var DATA = global.LP_STAGES || { stages: [], daily: [], worlds: [] };
  var DIRS = { N: [-1, 0], S: [1, 0], E: [0, 1], W: [0, -1] };
  var SLASH = { N: 'E', E: 'N', S: 'W', W: 'S' };
  var BACK = { N: 'W', W: 'N', S: 'E', E: 'S' };
  var EMIT = { '<': 'W', '>': 'E', '^': 'N', 'v': 'S' };
  var VALUES = ['/', '\\'];
  var cache = {};

  function list(daily) { return daily ? DATA.daily : DATA.stages; }

  function get(id, daily) {
    var arr = list(daily);
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }

  function key(stage) { return (stage.daily ? 'd' : 'c') + stage.id + '|' + stage.map.length + '|' + stage.map; }

  function parse(stage) {
    var k = key(stage);
    if (cache[k]) return cache[k];
    var size = stage.size, n = size * size, map = stage.map;
    var p = {
      size: size, n: n, map: map, sol: stage.sol || '', key: k,
      slots: [], emitters: [], crystals: [], gates: [], rocks: []
    };
    for (var i = 0; i < n; i++) {
      var c = map.charAt(i);
      if (c === '?') p.slots.push(i);
      else if (c === '*') p.crystals.push(i);
      else if (c === 'G') p.gates.push(i);
      else if (c === '#') p.rocks.push(i);
      else if (EMIT[c]) p.emitters.push({ cell: i, dir: EMIT[c] });
    }
    cache[k] = p;
    return p;
  }

  function mirrorAt(p, state, i) {
    var c = p.map.charAt(i);
    if (c === '?') return state[i] || null;
    if (c === '/' || c === '\\') return c;
    return null;
  }

  /* Walk every beam to its end.  A slot with no orientation yet stops the
     beam: the mirror could send it either way, so nothing past it is known. */
  function trace(stage, state, collect) {
    var p = parse(stage);
    state = state || {};
    var size = p.size;
    var visited = {}, lit = {}, beams = [];
    var openAt = -1, ok = true;
    for (var e = 0; e < p.emitters.length; e++) {
      var cur = p.emitters[e].cell, d = p.emitters[e].dir;
      var path = [[cur, d]];
      var seen = {};
      var steps = 0;
      while (true) {
        steps++;
        if (steps > p.n * 4) { ok = false; break; }
        var r = Math.floor(cur / size), c = cur % size;
        r += DIRS[d][0];
        c += DIRS[d][1];
        if (r < 0 || r >= size || c < 0 || c >= size) break;
        var cell = r * size + c;
        var sk = cell + ':' + d;
        if (seen[sk]) { ok = false; break; }
        seen[sk] = true;
        var ch = p.map.charAt(cell);
        if (ch === 'G') { visited[cell] = true; path.push([cell, d]); break; }
        if (ch === '#' || EMIT[ch]) { path.push([cell, d]); break; }
        var m = mirrorAt(p, state, cell);
        if (ch === '?' && m === null) {
          if (openAt < 0) openAt = cell;
          // the beam visibly reaches the mirror it cannot pass
          path.push([cell, d]);
          break;
        }
        visited[cell] = true;
        path.push([cell, d]);
        if (ch === '*') { lit[cell] = true; cur = cell; continue; }
        if (m !== null) d = (m === '/') ? SLASH[d] : BACK[d];
        cur = cell;
      }
      if (collect) beams.push(path);
    }
    return { visited: visited, lit: lit, beams: beams, openAt: openAt, ok: ok };
  }

  function has(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }

  function complete(stage, res) {
    if (!res.ok) return false;
    if (res.openAt >= 0) return false;
    var p = parse(stage);
    for (var i = 0; i < p.crystals.length; i++) if (!res.lit[p.crystals[i]]) return false;
    if (!p.gates.length) return false;
    for (var g = 0; g < p.gates.length; g++) if (!res.visited[p.gates[g]]) return false;
    if (!p.slots.length) return false;
    for (var s = 0; s < p.slots.length; s++) if (!res.visited[p.slots[s]]) return false;
    return true;
  }

  function solved(stage, state) { return complete(stage, trace(stage, state)); }

  /* Depth-first search in beam order: the beam is walked until it stops at an
     undecided slot, which is the only place the search can branch. */
  function countSolutions(stage, preset, limit) {
    limit = limit || 2;
    var p = parse(stage);
    var state = {};
    if (preset) for (var k in preset) if (has(preset, k)) state[k] = preset[k];
    var found = [];
    function dfs() {
      if (found.length >= limit) return;
      var res = trace(stage, state);
      if (res.openAt < 0) {
        if (complete(stage, res)) {
          var copy = {};
          for (var kk in state) if (has(state, kk)) copy[kk] = state[kk];
          found.push(copy);
        }
        return;
      }
      var i = res.openAt;
      for (var v = 0; v < VALUES.length; v++) {
        state[i] = VALUES[v];
        dfs();
        delete state[i];
        if (found.length >= limit) return;
      }
    }
    dfs();
    return found;
  }

  /* Deduction engine: for every undecided slot try both mirrors; if only one
     of them can still reach a solution the other is refuted and the survivor
     is written.  Every refutation is a complete search, so each written value
     is true of the unique answer and the player never has to guess. */
  function propagate(stage, preset) {
    var p = parse(stage);
    var state = {};
    if (preset) for (var k in preset) if (has(preset, k)) state[k] = preset[k];
    var log = [];
    var changed = true;
    while (changed) {
      changed = false;
      for (var s = 0; s < p.slots.length; s++) {
        var i = p.slots[s];
        if (has(state, i)) continue;
        var alive = [];
        for (var v = 0; v < VALUES.length; v++) {
          var trial = {};
          for (var kk in state) if (has(state, kk)) trial[kk] = state[kk];
          trial[i] = VALUES[v];
          if (countSolutions(stage, trial, 1).length) alive.push(VALUES[v]);
        }
        if (!alive.length) return { ok: false, state: state, trace: log, solved: false };
        if (alive.length === 1) {
          state[i] = alive[0];
          log.push(i + ':' + alive[0]);
          changed = true;
        }
      }
    }
    return { ok: true, state: state, trace: log, solved: Object.keys(state).length === p.slots.length };
  }

  function hint(stage, state) {
    var p = parse(stage);
    var r = propagate(stage, state);
    if (!r.ok) return null;
    for (var s = 0; s < p.slots.length; s++) {
      var i = p.slots[s];
      if (!has(state, i) && has(r.state, i)) return { cell: i, value: r.state[i] };
    }
    return null;
  }

  function solutionCells(stage) {
    var p = parse(stage), out = [];
    for (var s = 0; s < p.slots.length; s++) {
      var i = p.slots[s];
      out.push([i, stage.sol.charAt(i) === '1' ? 1 : 0]);
    }
    return out;
  }

  function traceOf(stage) { return propagate(stage).trace; }

  global.Rules = {
    data: DATA,
    list: list,
    get: get,
    parse: parse,
    worlds: function () { return DATA.worlds || []; },
    trace: trace,
    complete: complete,
    solved: solved,
    countSolutions: countSolutions,
    propagate: propagate,
    hint: hint,
    solutionCells: solutionCells,
    traceOf: traceOf,
    dirs: DIRS,
    slash: SLASH,
    back: BACK,
    emit: EMIT,
    dailyIndex: function () {
      var d = new Date();
      var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
      return day % (DATA.daily.length || 30);
    }
  };
})(window);
