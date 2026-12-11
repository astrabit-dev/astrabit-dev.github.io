/* Pulse Bridge — Hashi board rules.
 *
 * Mirrors solver/rules.py one for one so the Python and JS engines can be
 * compared 210/210:
 *   island      bridges at it must add up to its number (1..8)
 *   strait      a single-line channel island may only take single bridges
 *   anchor      locked bridges are pre-built and cannot change
 *   network     every island must be joined into one connected graph
 *   reef        reef water blocks the line of sight between two islands
 *
 * A link exists only between the nearest two islands in a row or column whose
 * water is clear, so crossing bridges can never be drawn.
 */
(function (global) {
  'use strict';

  function key(a, b) { return a < b ? a + ':' + b : b + ':' + a; }

  function parse(stage) {
    var b = {
      cols: stage.cols, rows: stage.rows,
      islands: stage.islands.map(function (a) { return { x: a[0], y: a[1], num: a[2] }; }),
      reef: (stage.reef || []).map(function (a) { return [a[0], a[1]]; }),
      strait: (stage.strait || []).slice(),
      edges: [], inc: [], maxcap: [], locked: {}, edgeOf: {},
      sol: stage.sol || [], par: stage.par || 0
    };
    b.n = b.islands.length;
    var reef = {}, at = {};
    b.reef.forEach(function (c) { reef[c[0] + ',' + c[1]] = 1; });
    b.islands.forEach(function (c, i) { at[c.x + ',' + c.y] = i; });
    var dirs = [[1, 0], [0, 1]];
    for (var i = 0; i < b.n; i++) {
      for (var d = 0; d < 2; d++) {
        var dx = dirs[d][0], dy = dirs[d][1];
        var cx = b.islands[i].x + dx, cy = b.islands[i].y + dy, blocked = false;
        while (cx >= 0 && cy >= 0 && cx < b.cols && cy < b.rows) {
          var k = cx + ',' + cy;
          if (Object.prototype.hasOwnProperty.call(at, k)) {
            if (!blocked) {
              var a = i, bb = at[k], e = b.edges.length;
              b.edges.push([a, bb]);
              b.edgeOf[key(a, bb)] = e;
            }
            break;
          }
          if (reef[k]) blocked = true;
          cx += dx; cy += dy;
        }
      }
    }
    b.inc = [];
    for (var j = 0; j < b.n; j++) b.inc.push([]);
    for (var e2 = 0; e2 < b.edges.length; e2++) {
      var pa = b.edges[e2][0], pb = b.edges[e2][1];
      b.inc[pa].push(e2);
      b.inc[pb].push(e2);
      b.maxcap.push((b.strait.indexOf(pa) >= 0 || b.strait.indexOf(pb) >= 0) ? 1 : 2);
    }
    (stage.locked || []).forEach(function (l) {
      var e3 = b.edgeOf[key(l[0], l[1])];
      if (e3 === undefined) throw new Error('locked bridge is not a link');
      b.locked[e3] = l[2];
    });
    return b;
  }

  function edgeOf(b, a, c) {
    var e = b.edgeOf[key(a, c)];
    return e === undefined ? -1 : e;
  }

  function fresh(b) {
    var v = new Int8Array(b.edges.length);
    Object.keys(b.locked).forEach(function (k) { v[parseInt(k, 10)] = b.locked[k]; });
    return v;
  }

  function degree(b, v, i) {
    var s = 0;
    for (var k = 0; k < b.inc[i].length; k++) s += v[b.inc[i][k]];
    return s;
  }

  /* Can the player toggle this link to `value` without breaking an island sum? */
  function canSet(b, v, e, value) {
    if (value === v[e]) return false;
    if (value > b.maxcap[e]) return false;
    if (b.locked[e] !== undefined) return false;
    var a = b.edges[e][0], c = b.edges[e][1];
    var da = degree(b, v, a) - v[e] + value;
    var dc = degree(b, v, c) - v[e] + value;
    if (da > b.islands[a].num || dc > b.islands[c].num) return false;
    if (value > 0 && (b.maxcap[e] < value)) return false;
    return true;
  }

  function connected(b, v) {
    var parent = [], i;
    for (i = 0; i < b.n; i++) parent.push(i);
    function find(a) {
      while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; }
      return a;
    }
    for (var e = 0; e < b.edges.length; e++) {
      if (v[e] > 0) {
        var ra = find(b.edges[e][0]), rb = find(b.edges[e][1]);
        if (ra !== rb) parent[rb] = ra;
      }
    }
    var root = find(0);
    for (i = 1; i < b.n; i++) if (find(i) !== root) return false;
    return true;
  }

  function solved(b, v) {
    for (var i = 0; i < b.n; i++) if (degree(b, v, i) !== b.islands[i].num) return false;
    return connected(b, v);
  }

  function replay(b, sol) {
    var v = new Int8Array(b.edges.length);
    var seen = {};
    for (var k = 0; k < sol.length; k++) {
      var a = sol[k][0], c = sol[k][1], cnt = sol[k][2];
      var e = edgeOf(b, a, c);
      if (e < 0) return 'link';
      if (seen[e]) return 'twice';
      seen[e] = 1;
      if (cnt < 0 || cnt > b.maxcap[e]) return 'cap';
      v[e] = cnt;
    }
    for (var lk in b.locked) {
      if (!Object.prototype.hasOwnProperty.call(b.locked, lk)) continue;
      if (v[parseInt(lk, 10)] !== b.locked[lk]) return 'locked';
    }
    for (var i = 0; i < b.n; i++) if (degree(b, v, i) !== b.islands[i].num) return 'sum';
    return connected(b, v) ? null : 'disconnected';
  }

  /* Independent counting solver, same propagation as solver/rules.py. */
  function solve(b, limit, nodeLimit) {
    var cap = limit || 2;
    var nodes = 0;
    var maxNodes = nodeLimit || 600000;
    var found = [];

    function propagate(v) {
      var changed = true;
      while (changed) {
        changed = false;
        for (var i = 0; i < b.n; i++) {
          var rem = b.islands[i].num, und = [], maxsum = 0;
          for (var k = 0; k < b.inc[i].length; k++) {
            var e = b.inc[i][k];
            if (v[e] >= 0) rem -= v[e];
            else { und.push(e); maxsum += b.maxcap[e]; }
          }
          if (rem < 0) return false;
          if (!und.length) { if (rem !== 0) return false; continue; }
          if (rem > maxsum) return false;
          if (rem === 0) { for (var a = 0; a < und.length; a++) v[und[a]] = 0; changed = true; }
          else if (rem === maxsum) { for (var c = 0; c < und.length; c++) v[und[c]] = b.maxcap[und[c]]; changed = true; }
          else if (rem > 2 * und.length) return false;
        }
      }
      return true;
    }

    function search(v) {
      if (found.length >= cap) return;
      if (++nodes > maxNodes) throw new Error('budget');
      if (!propagate(v)) return;
      var best = -1, bestKey = null;
      for (var i = 0; i < b.n; i++) {
        var und = [], rem = b.islands[i].num;
        for (var k = 0; k < b.inc[i].length; k++) {
          var e = b.inc[i][k];
          if (v[e] >= 0) rem -= v[e]; else und.push(e);
        }
        if (!und.length) continue;
        for (var u = 0; u < und.length; u++) {
          var kk = rem * 100 + und.length;
          if (bestKey === null || kk < bestKey) { bestKey = kk; best = und[u]; }
        }
      }
      if (best < 0) {
        if (solved(b, v)) found.push(Array.prototype.slice.call(v));
        return;
      }
      var order = [1, 2, 0];
      for (var o = 0; o < order.length; o++) {
        if (order[o] > b.maxcap[best]) continue;
        var nv = Int8Array.from(v);
        nv[best] = order[o];
        search(nv);
        if (found.length >= cap) return;
      }
    }

    var start = new Int8Array(b.edges.length);
    start.fill(-1);
    for (var lk in b.locked) {
      if (Object.prototype.hasOwnProperty.call(b.locked, lk)) start[parseInt(lk, 10)] = b.locked[lk];
    }
    try { search(start); } catch (e) { /* budget */ }
    return found;
  }

  global.Rules = {
    parse: parse, fresh: fresh, edgeOf: edgeOf, degree: degree, canSet: canSet,
    connected: connected, solved: solved, replay: replay, solve: solve, key: key
  };
})(window);
