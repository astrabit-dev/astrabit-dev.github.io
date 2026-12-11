/* Pure puzzle rules + an A* hint solver. Shared by the game, the QA harness
   and the hint booster, so what the player can do and what the hint suggests
   can never disagree. */
(function (global) {
  'use strict';

  const Rules = {};

  Rules.topRun = function (flask) {
    if (!flask.length) return { color: -1, count: 0 };
    const c = flask[flask.length - 1];
    let k = 1;
    while (k < flask.length && flask[flask.length - 1 - k] === c) k++;
    return { color: c, count: k };
  };

  Rules.isComplete = function (flask, cap) {
    if (flask.length !== cap) return false;
    for (let i = 1; i < flask.length; i++) if (flask[i] !== flask[0]) return false;
    return true;
  };

  Rules.isSolved = function (board, cap) {
    for (let i = 0; i < board.length; i++) {
      const f = board[i];
      if (!f.length) continue;
      if (!Rules.isComplete(f, cap)) return false;
    }
    return true;
  };

  Rules.lockedIndex = function (board, stage, cap) {
    if (!stage || !stage.lock) return -1;
    const colour = stage.lock.color;
    for (let i = 0; i < board.length; i++) {
      if (Rules.isComplete(board[i], cap) && board[i][0] === colour) return -1;
    }
    return stage.lock.flask;
  };

  Rules.sealed = function (ice, idx) { return !!(ice && ice.indexOf(idx) >= 0); };

  /** Why a pour is refused (for feedback), or null when it is legal. */
  Rules.check = function (board, cap, stage, ice, s, d) {
    if (s === d) return 'same';
    const src = board[s];
    const dst = board[d];
    if (!src || !src.length) return 'empty';
    if (Rules.sealed(ice, s) || Rules.sealed(ice, d)) return 'ice';
    const locked = Rules.lockedIndex(board, stage, cap);
    if (s === locked || d === locked) return 'lock';
    const run = Rules.topRun(src);
    if (dst.length === 0) return run.count > cap ? 'space' : null;
    if (dst.length >= cap) return 'full';
    if (dst[dst.length - 1] !== run.color) return 'colour';
    return null;
  };

  Rules.amount = function (board, cap, s, d) {
    const src = board[s];
    const dst = board[d];
    const run = Rules.topRun(src);
    if (!dst.length) return run.count;
    return Math.min(run.count, cap - dst.length);
  };

  Rules.apply = function (board, s, d, cap) {
    const run = Rules.topRun(board[s]);
    const amount = Rules.amount(board, cap || 4, s, d);
    board[d] = board[d].concat(new Array(amount).fill(run.color));
    board[s] = board[s].slice(0, board[s].length - amount);
    return { color: run.color, amount: amount };
  };

  Rules.clone = function (board) { return board.map((f) => f.slice()); };

  Rules.key = function (board) { return board.map((f) => f.join('.')).join('|'); };

  Rules.moves = function (board, cap, stage, ice) {
    const out = [];
    const locked = Rules.lockedIndex(board, stage, cap);
    for (let s = 0; s < board.length; s++) {
      if (!board[s].length || s === locked || Rules.sealed(ice, s)) continue;
      const run = Rules.topRun(board[s]);
      const seen = {};
      for (let d = 0; d < board.length; d++) {
        if (d === s || d === locked || Rules.sealed(ice, d)) continue;
        const dst = board[d];
        if (dst.length >= cap) continue;
        if (dst.length && dst[dst.length - 1] !== run.color) continue;
        const sig = dst.length ? dst.join('.') : '#';
        if (seen[sig]) continue;
        seen[sig] = 1;
        out.push([s, d]);
      }
    }
    return out;
  };

  function runsOf(flask) {
    if (!flask.length) return 0;
    let n = 1;
    for (let i = 1; i < flask.length; i++) if (flask[i] !== flask[i - 1]) n++;
    return n;
  }

  function heuristic(board, colours) {
    let total = 0;
    for (let i = 0; i < board.length; i++) total += runsOf(board[i]);
    const h = total - colours;
    return h > 0 ? h : 0;
  }

  function coloursOf(board) {
    const set = {};
    for (let i = 0; i < board.length; i++) {
      for (let j = 0; j < board[i].length; j++) set[board[i][j]] = 1;
    }
    return Object.keys(set).length;
  }

  /** Optimal move list from the current position, or null within the budget. */
  Rules.solve = function (board, cap, stage, ice, opts) {
    const nodeCap = (opts && opts.nodes) || 60000;
    const msCap = (opts && opts.ms) || 1200;
    const colours = coloursOf(board);
    const startBoard = Rules.clone(board);
    const startIce = (ice || []).slice();
    const t0 = Date.now();

    const startKey = Rules.key(startBoard) + '#' + (startIce.length ? '1' : '0');
    if (Rules.isSolved(startBoard, cap)) return [];

    // open set as a binary heap keyed by f
    const heap = [];
    function push(item) {
      heap.push(item);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= heap[i].f) break;
        const t = heap[p]; heap[p] = heap[i]; heap[i] = t;
        i = p;
      }
    }
    function pop() {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < heap.length && heap[l].f < heap[m].f) m = l;
          if (r < heap.length && heap[r].f < heap[m].f) m = r;
          if (m === i) break;
          const t = heap[m]; heap[m] = heap[i]; heap[i] = t;
          i = m;
        }
      }
      return top;
    }

    const best = {};
    best[startKey] = 0;
    push({ f: heuristic(startBoard, colours), g: 0, board: startBoard, ice: startIce, parent: null, move: null });

    let nodes = 0;
    const seen = {};       // key -> node, for path reconstruction
    seen[startKey] = { parent: null, move: null };

    while (heap.length) {
      const node = pop();
      nodes++;
      if (nodes > nodeCap) return null;
      if ((nodes & 255) === 0 && Date.now() - t0 > msCap) return null;

      const k = Rules.key(node.board) + '#' + (node.ice.length ? '1' : '0');
      if (best[k] !== undefined && best[k] < node.g) continue;

      if (Rules.isSolved(node.board, cap)) {
        const path = [];
        let cur = k;
        while (seen[cur] && seen[cur].move) {
          path.push(seen[cur].move);
          cur = seen[cur].parent;
        }
        return path.reverse();
      }

      const nextIce = node.ice.length ? [] : node.ice;   // one pour cracks every cap
      const mv = Rules.moves(node.board, cap, stage, node.ice);
      for (let i = 0; i < mv.length; i++) {
        const s = mv[i][0], d = mv[i][1];
        const nb = Rules.clone(node.board);
        nb.__cap = cap;
        Rules.apply(nb, s, d);
        const nk = Rules.key(nb) + '#' + (nextIce.length ? '1' : '0');
        const ng = node.g + 1;
        if (best[nk] !== undefined && best[nk] <= ng) continue;
        best[nk] = ng;
        seen[nk] = { parent: k, move: [s, d] };
        push({ f: ng + heuristic(nb, colours), g: ng, board: nb, ice: nextIce });
      }
    }
    return null;
  };

  /** A single recommended move, or null. */
  Rules.hint = function (board, cap, stage, ice) {
    const path = Rules.solve(board, cap, stage, ice, { nodes: 60000, ms: 1200 });
    if (!path || !path.length) return null;
    return { src: path[0][0], dst: path[0][1], remaining: path.length };
  };

  global.Rules = Rules;
})(window);
