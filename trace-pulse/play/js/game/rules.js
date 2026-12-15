/* Trace Pulse — board rules.
 *
 * Same rules as solver/engine.py:
 *   start tile    the line begins here and never lifts
 *   normal tile   charged on the first pass (one pass total)
 *   2x tile       charged on the second pass (two passes total)
 *   waypoint      must be stepped on in numeric order
 *   arrow         crossed straight through in the arrow direction
 *   portal        stepping in teleports the line to the mate, then it goes on
 *
 * Directions: 0 = up, 1 = right, 2 = down, 3 = left.
 */
(function (global) {
  'use strict';

  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

  function parse(stage) {
    var cols = stage.cols, rows = stage.rows, n = cols * rows;
    var puz = {
      cols: cols, rows: rows, n: n,
      start: stage.start[1] * cols + stage.start[0],
      blocked: new Uint8Array(n),
      need: new Uint8Array(n),
      arrow: new Int8Array(n),
      waypoint: new Uint8Array(n),
      portal: new Int16Array(n),
      sol: stage.sol || [],
      par: stage.par || (stage.sol ? stage.sol.length - 1 : 0),
      double: [], arrows: [], waypoints: [], portals: []
    };
    for (var i = 0; i < n; i++) { puz.need[i] = 1; puz.arrow[i] = -1; puz.portal[i] = -1; }
    (stage.blocked || []).forEach(function (b) { puz.blocked[b[1] * cols + b[0]] = 1; });
    (stage.doubles || []).forEach(function (b) {
      var i = b[1] * cols + b[0];
      puz.need[i] = 2;
      puz.double.push(i);
    });
    (stage.arrows || []).forEach(function (a) {
      var i = a[1] * cols + a[0];
      puz.arrow[i] = a[2];
      puz.arrows.push({ i: i, d: a[2] });
    });
    (stage.waypoints || []).forEach(function (w) {
      var i = w[1] * cols + w[0];
      puz.waypoint[i] = w[2];
      puz.waypoints.push({ i: i, n: w[2] });
    });
    (stage.portals || []).forEach(function (pair) {
      var a = pair[0][1] * cols + pair[0][0], b = pair[1][1] * cols + pair[1][0];
      puz.portal[a] = b;
      puz.portal[b] = a;
      puz.portals.push([a, b]);
    });
    puz.active = [];
    puz.total = 0;
    for (var j = 0; j < n; j++) {
      if (!puz.blocked[j]) { puz.active.push(j); puz.total += puz.need[j]; }
    }
    return puz;
  }

  function fresh(puz) {
    var counts = new Uint8Array(puz.n);
    counts[puz.start] = 1;
    var st = {
      counts: counts,
      filled: 1,
      progress: puz.waypoint[puz.start] === 1 ? 1 : 0,
      jumped: false,
      path: [puz.start],
      wrong: 0
    };
    if (puz.waypoint[puz.start] && puz.waypoint[puz.start] !== 1) st.progress = -99;
    return st;
  }

  function dirOf(cols, a, b) {
    var ax = a % cols, ay = (a / cols) | 0, bx = b % cols, by = (b / cols) | 0;
    for (var d = 0; d < 4; d++) if (ax + DX[d] === bx && ay + DY[d] === by) return d;
    return -1;
  }

  function neighbor(cols, rows, i, d) {
    var x = (i % cols) + DX[d], y = ((i / cols) | 0) + DY[d];
    if (x < 0 || y < 0 || x >= cols || y >= rows) return -1;
    return y * cols + x;
  }

  /* Legal next tiles from the current head. */
  function moves(puz, st) {
    var c = st.path[st.path.length - 1];
    var out = [];
    if (puz.portal[c] >= 0 && !st.jumped) {
      var m = puz.portal[c];
      if (st.counts[m] < puz.need[m]) out.push(m);
      return out;
    }
    var dirs = puz.arrow[c] >= 0 ? [puz.arrow[c]] : [0, 1, 2, 3];
    for (var k = 0; k < dirs.length; k++) {
      var d = dirs[k];
      var b = neighbor(puz.cols, puz.rows, c, d);
      if (b < 0 || puz.blocked[b] || st.counts[b] >= puz.need[b]) continue;
      if (puz.arrow[b] >= 0 && puz.arrow[b] !== d) continue;
      if (puz.waypoint[b] && puz.waypoint[b] !== st.progress + 1) continue;
      out.push(b);
    }
    return out;
  }

  /* Push one tile. A portal pull-through is appended automatically.
     Returns null on success or a reason string. */
  function push(puz, st, b) {
    var path = st.path, a = path[path.length - 1];
    if (b === a) return 'same';
    if (path.indexOf(b) >= 0 && st.counts[b] >= puz.need[b]) return 'back';
    if (puz.blocked[b]) return 'blocked';
    if (st.counts[b] >= puz.need[b]) return 'full';
    var isJump = false;
    if (puz.portal[a] >= 0 && !st.jumped) {
      if (b !== puz.portal[a]) return 'portal';
      isJump = true;
    } else {
      var d = dirOf(puz.cols, a, b);
      if (d < 0) return 'far';
      if (puz.arrow[a] >= 0 && puz.arrow[a] !== d) return 'arrowOut';
      if (puz.arrow[b] >= 0 && puz.arrow[b] !== d) return 'arrowIn';
    }
    if (puz.waypoint[b] && puz.waypoint[b] !== st.progress + 1) return 'order';
    st.counts[b]++;
    st.filled++;
    if (puz.waypoint[b]) st.progress = puz.waypoint[b];
    path.push(b);
    st.jumped = isJump;
    if (!isJump && puz.portal[b] >= 0) {
      var m = puz.portal[b];
      if (st.counts[m] < puz.need[m]) {
        st.counts[m]++;
        st.filled++;
        path.push(m);
        st.jumped = true;
      }
    }
    return null;
  }

  /* Replay a recorded cell list; returns null or a reason string. */
  function replay(puz, path) {
    if (!path || !path.length) return 'empty';
    if (path[0] !== puz.start) return 'start';
    var counts = new Uint8Array(puz.n);
    counts[puz.start] = 1;
    var progress = puz.waypoint[puz.start] === 1 ? 1 : 0;
    if (puz.waypoint[puz.start] && puz.waypoint[puz.start] !== 1) return 'order@0';
    var jumped = false;
    for (var k = 1; k < path.length; k++) {
      var a = path[k - 1], b = path[k];
      if (puz.blocked[b]) return 'blocked@' + k;
      if (counts[b] >= puz.need[b]) return 'full@' + k;
      if (puz.portal[a] >= 0 && !jumped) {
        if (b !== puz.portal[a]) return 'portal@' + k;
        jumped = true;
      } else {
        var d = dirOf(puz.cols, a, b);
        if (d < 0) return 'far@' + k;
        if (puz.arrow[a] >= 0 && puz.arrow[a] !== d) return 'arrowOut@' + k;
        if (puz.arrow[b] >= 0 && puz.arrow[b] !== d) return 'arrowIn@' + k;
        jumped = false;
      }
      if (puz.waypoint[b] && puz.waypoint[b] !== progress + 1) return 'order@' + k;
      if (puz.waypoint[b]) progress = puz.waypoint[b];
      counts[b]++;
    }
    for (var j = 0; j < puz.active.length; j++) {
      var i = puz.active[j];
      if (counts[i] !== puz.need[i]) return 'unfilled:' + i;
    }
    return null;
  }

  function won(puz, st) {
    return st.filled === puz.total;
  }

  /* Independent solver (Warnsdorff DFS with a reachability prune). */
  function solve(puz, budget, tries) {
    var limit = budget || 400000;
    var rounds = tries || 1;
    var seed = 987654321;
    function rnd() {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    }
    var st = fresh(puz);
    var found = null;
    var nodes = 0;

    function deg(i) {
      if (puz.portal[i] >= 0) return 1;
      var n = 0;
      for (var d = 0; d < 4; d++) {
        var b = neighbor(puz.cols, puz.rows, i, d);
        if (b >= 0 && !puz.blocked[b] && st.counts[b] < puz.need[b]) {
          if (puz.arrow[b] < 0 || puz.arrow[b] === d) n++;
        }
      }
      return n;
    }

    function dfs() {
      if (found) return true;
      if (++nodes > limit) return false;
      if (st.filled === puz.total) { found = st.path.slice(); return true; }
      var list = moves(puz, st);
      var keyed = list.map(function (c) { return { c: c, k: deg(c) + rnd() * 0.6 }; });
      keyed.sort(function (a, b) { return a.k - b.k; });
      list = keyed.map(function (o) { return o.c; });
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        var head = st.path[st.path.length - 1];
        var saveFilled = st.filled, saveProgress = st.progress, saveJumped = st.jumped;
        var isJump = puz.portal[head] >= 0 && !st.jumped;
        st.counts[b]++;
        st.filled++;
        st.jumped = isJump;
        if (puz.waypoint[b]) st.progress = puz.waypoint[b];
        st.path.push(b);
        var ok = true;
        if (ok && dfs()) return true;
        st.path.pop();
        st.counts[b]--;
        st.filled = saveFilled;
        st.progress = saveProgress;
        st.jumped = saveJumped;
        if (nodes > limit) return false;
      }
      return false;
    }
    for (var attempt = 0; attempt < rounds && !found; attempt++) {
      st = fresh(puz);
      nodes = 0;
      dfs();
    }
    Rules._stats = { nodes: nodes, attempt: attempt };
    return found;
  }

  global.Rules = {
    DX: DX, DY: DY, parse: parse, fresh: fresh, moves: moves, push: push,
    replay: replay, won: won, solve: solve, dirOf: dirOf, neighbor: neighbor
  };
})(window);
