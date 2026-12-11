/* Coral Tide — board state, input and boosters. */
(function (global) {
  'use strict';

  var U = 0, O = 1, I = 2;

  var G = {
    stage: null,
    kind: 'campaign',
    values: [],
    history: [],
    moves: 0,
    done: false,
    boostersUsed: false,
    bad: {},
    hintCell: null,
    dragValue: null,
    dragging: false,
    startedAt: 0
  };

  function idx(x, y) { return y * G.stage.size + x; }

  function clueAt(i) {
    var n = G.stage.size, x = i % n, y = Math.floor(i / n);
    var cl = G.stage.clues || [];
    for (var k = 0; k < cl.length; k++) if (cl[k].x === x && cl[k].y === y) return cl[k];
    return null;
  }

  function isClue(i) { return !!clueAt(i); }

  function isLocked(i) {
    var n = G.stage.size, x = i % n, y = Math.floor(i / n);
    var rf = G.stage.reefs || [];
    for (var k = 0; k < rf.length; k++) if (rf[k].x === x && rf[k].y === y) return true;
    return false;
  }

  function open(stage, kind) {
    G.stage = stage;
    G.kind = kind || stage.kind || 'campaign';
    G.values = new Array(stage.size * stage.size);
    for (var i = 0; i < G.values.length; i++) G.values[i] = U;
    (stage.clues || []).forEach(function (c) { G.values[idx(c.x, c.y)] = I; });
    (stage.reefs || []).forEach(function (r) { G.values[idx(r.x, r.y)] = r.v; });
    G.history = [];
    G.moves = 0;
    G.done = false;
    G.boostersUsed = false;
    G.bad = {};
    G.hintCell = null;
    G.startedAt = Date.now();
    if (global.Render) Render.setHighlight(null);
    return G;
  }

  function snapshot() {
    G.history.push(G.values.slice());
    if (G.history.length > 400) G.history.shift();
  }

  function setValue(i, v, quiet) {
    if (!G.stage) return false;
    if (isClue(i) || isLocked(i)) return false;
    if (G.values[i] === v) return false;
    if (!quiet) snapshot();
    G.values[i] = v;
    G.moves++;
    G.bad = {};
    if (global.Render) Render.draw();
    checkWin();
    return true;
  }

  function cycle(i) {
    var v = G.values[i];
    var next = v === U ? O : (v === O ? I : U);
    return setValue(i, next);
  }

  function undo() {
    if (!G.history.length) return false;
    G.values = G.history.pop();
    G.bad = {};
    G.done = false;
    if (global.Render) Render.draw();
    return true;
  }

  function clearBoard() {
    snapshot();
    for (var i = 0; i < G.values.length; i++) {
      if (isClue(i)) { G.values[i] = I; continue; }
      if (isLocked(i)) continue;
      G.values[i] = U;
    }
    G.bad = {};
    G.done = false;
    if (global.Render) Render.draw();
  }

  function islandComps() {
    var n = G.stage.size, land = [];
    for (var i = 0; i < G.values.length; i++) if (G.values[i] === I) land.push([i % n, Math.floor(i / n)]);
    return Rules.components(land);
  }

  function clueForComponent(comp) {
    var cl = G.stage.clues || [];
    var hits = [];
    for (var k = 0; k < cl.length; k++) {
      for (var c = 0; c < comp.length; c++) {
        if (comp[c][0] === cl[k].x && comp[c][1] === cl[k].y) { hits.push(cl[k]); break; }
      }
    }
    return hits;
  }

  function islandRims() {
    if (!G.stage) return [];
    var n = G.stage.size, cell = 1, out = [];
    var done = (global.Render && Render.metrics) ? Render.metrics().cell : 40;
    var pad = (global.Render && Render.metrics) ? Render.metrics().pad : 0;
    var comps = islandComps();
    for (var c = 0; c < comps.length; c++) {
      var comp = comps[c];
      var set = {};
      comp.forEach(function (p) { set[p[0] + ',' + p[1]] = 1; });
      var edges = [];
      for (var q = 0; q < comp.length; q++) {
        var x = comp[q][0], y = comp[q][1];
        var px = pad + x * done, py = pad + y * done;
        if (!set[x + ',' + (y - 1)]) edges.push([px + 2, py + 1.5, px + done - 2, py + 1.5]);
        if (!set[x + ',' + (y + 1)]) edges.push([px + 2, py + done - 1.5, px + done - 2, py + done - 1.5]);
        if (!set[(x - 1) + ',' + y]) edges.push([px + 1.5, py + 2, px + 1.5, py + done - 2]);
        if (!set[(x + 1) + ',' + y]) edges.push([px + done - 1.5, py + 2, px + done - 1.5, py + done - 2]);
      }
      var clues = clueForComponent(comp);
      var complete = clues.length === 1 && comp.length === clues[0].n;
      out.push({ done: complete, edges: edges, size: comp.length });
    }
    return out;
  }

  function poolCells() {
    if (!G.stage) return [];
    var n = G.stage.size, out = [];
    for (var y = 0; y < n - 1; y++) {
      for (var x = 0; x < n - 1; x++) {
        if (G.values[y * n + x] === O && G.values[y * n + x + 1] === O &&
            G.values[(y + 1) * n + x] === O && G.values[(y + 1) * n + x + 1] === O) {
          out.push({ x: x, y: y });
        }
      }
    }
    return out;
  }

  function clueDone(clue) {
    var n = G.stage.size;
    var land = {};
    var stack = [[clue.x, clue.y]];
    if (G.values[idx(clue.x, clue.y)] !== I) return false;
    var count = 0;
    var seen = {};
    while (stack.length) {
      var cur = stack.pop();
      var k = cur[0] + ',' + cur[1];
      if (seen[k]) continue;
      seen[k] = 1;
      count++;
      for (var d = 0; d < 4; d++) {
        var nx = cur[0] + Rules.DIRS[d][0], ny = cur[1] + Rules.DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        if (G.values[ny * n + nx] === I) stack.push([nx, ny]);
      }
    }
    return count === clue.n;
  }

  function counts() {
    var total = G.values.length;
    var islandTarget = 0;
    (G.stage.clues || []).forEach(function (c) { islandTarget += c.n; });
    var land = 0, water = 0;
    for (var i = 0; i < total; i++) {
      if (G.values[i] === I) land++;
      else if (G.values[i] === O) water++;
    }
    return {
      islandLeft: Math.max(0, islandTarget - land),
      oceanLeft: Math.max(0, (total - islandTarget) - water),
      islandTarget: islandTarget,
      oceanTarget: total - islandTarget
    };
  }

  function checkErrors() {
    var flags = Rules.solFlags(G.stage);
    var bad = {};
    var n = 0;
    for (var i = 0; i < G.values.length; i++) {
      if (G.values[i] !== U && G.values[i] !== flags[i]) { bad[i] = 1; n++; }
    }
    G.bad = bad;
    if (global.Render) Render.draw();
    return n;
  }

  function useHint() {
    var flags = Rules.solFlags(G.stage);
    var candidates = [];
    for (var i = 0; i < G.values.length; i++) {
      if (G.values[i] !== flags[i] && !isClue(i) && !isLocked(i)) candidates.push(i);
    }
    if (!candidates.length) return null;
    var pick = candidates[Math.floor(Math.random() * candidates.length)];
    setValue(pick, flags[pick]);
    G.hintCell = pick;
    G.boostersUsed = true;
    if (global.Render) Render.setHighlight(pick);
    return pick;
  }

  function useRim() {
    var changed = 0;
    var n = G.stage.size;
    var comps = islandComps();
    for (var c = 0; c < comps.length; c++) {
      var comp = comps[c];
      var clues = clueForComponent(comp);
      if (clues.length !== 1 || comp.length !== clues[0].n) continue;
      for (var q = 0; q < comp.length; q++) {
        var x = comp[q][0], y = comp[q][1];
        for (var d = 0; d < 4; d++) {
          var nx = x + Rules.DIRS[d][0], ny = y + Rules.DIRS[d][1];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          var j = ny * n + nx;
          if (G.values[j] === U && !isLocked(j) && !isClue(j)) {
            G.values[j] = O;
            changed++;
          }
        }
      }
    }
    if (changed) {
      G.moves++;
      G.boostersUsed = true;
      G.bad = {};
      if (global.Render) Render.draw();
      checkWin();
    }
    return changed;
  }

  function checkWin() {
    if (G.done) return false;
    for (var i = 0; i < G.values.length; i++) if (G.values[i] === U) return false;
    if (!Rules.isSolved(G.stage, G.values)) return false;
    G.done = true;
    if (global.App && App.onSolved) App.onSolved();
    return true;
  }

  function cellFromEvent(ev) {
    if (!G.stage) return -1;
    var rect = Render.canvas.getBoundingClientRect();
    var mx = (ev.clientX - rect.left) - Render.metrics().pad;
    var my = (ev.clientY - rect.top) - Render.metrics().pad;
    var c = Render.metrics().cell;
    var x = Math.floor(mx / c), y = Math.floor(my / c);
    if (x < 0 || y < 0 || x >= G.stage.size || y >= G.stage.size) return -1;
    return y * G.stage.size + x;
  }

  function attach(canvas) {
    canvas.addEventListener('pointerdown', function (ev) {
      if (!G.stage || G.done) return;
      var i = cellFromEvent(ev);
      if (i < 0) return;
      G.dragging = true;
      var cur = G.values[i];
      G.dragValue = cur === U ? O : (cur === O ? I : U);
      ev.preventDefault();
      if (cur !== G.dragValue) cycle(i);
      canvas.setPointerCapture && canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (!G.dragging || !G.stage || G.done) return;
      var i = cellFromEvent(ev);
      if (i < 0) return;
      if (G.values[i] === G.dragValue) return;
      if (isClue(i) || isLocked(i)) return;
      G.values[i] = G.dragValue;
      G.moves++;
      G.bad = {};
      Render.draw();
      checkWin();
    });
    function endDrag() { G.dragging = false; }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', endDrag);
  }

  global.Game = {
    open: open, setValue: setValue, cycle: cycle, undo: undo, clearBoard: clearBoard,
    counts: counts, checkErrors: checkErrors, useHint: useHint, useRim: useRim,
    attach: attach, islandRims: islandRims, poolCells: poolCells, clueDone: clueDone,
    isClue: isClue, isLocked: isLocked, clueAt: clueAt,
    get stage() { return G.stage; },
    get kind() { return G.kind; },
    get values() { return G.values; },
    get moves() { return G.moves; },
    get done() { return G.done; },
    get boostersUsed() { return G.boostersUsed; },
    get bad() { return G.bad; },
    get hintCell() { return G.hintCell; },
    idx: idx,
    setMoves: function (n) { G.moves = n; }
  };
})(this);
