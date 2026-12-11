/* Arrow Dash — board rules. Mirrors solver/rules.py exactly. */
(function (global) {
  'use strict';

  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const LETTERS = { up: 0, right: 1, down: 2, left: 3 };

  function cellKey(x, y) { return x + ',' + y; }

  function gridOf(blocks) {
    const g = Object.create(null);
    for (let i = 0; i < blocks.length; i++) g[cellKey(blocks[i].x, blocks[i].y)] = blocks[i];
    return g;
  }

  function pathCells(b, cols, rows) {
    const d = DIRS[b.d];
    let x = b.x + d[0];
    let y = b.y + d[1];
    const out = [];
    while (x >= 0 && x < cols && y >= 0 && y < rows) {
      out.push(cellKey(x, y));
      x += d[0];
      y += d[1];
    }
    return out;
  }

  function pathClear(b, grid, cols, rows) {
    const cells = pathCells(b, cols, rows);
    for (let i = 0; i < cells.length; i++) if (grid[cells[i]]) return false;
    return true;
  }

  function isLocked(b, open) { return b.k === 'L' && !open[b.lc]; }

  function tappable(b, open) {
    if (b.k === 'i') return false;
    if (isLocked(b, open)) return false;
    return true;
  }

  function legalMoves(blocks, open, cols, rows) {
    const grid = gridOf(blocks);
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (!tappable(b, open)) continue;
      if (pathClear(b, grid, cols, rows)) out.push({ id: b.i, kind: 'escape' });
      else if (b.k === 'r' && (b.rot || 0) > 0) out.push({ id: b.i, kind: 'rotate' });
    }
    return out;
  }

  function neighborCells(b) {
    return [[b.x + 1, b.y], [b.x - 1, b.y], [b.x, b.y + 1], [b.x, b.y - 1]];
  }

  /** Apply a tap. Returns { ok, kind, events, removed, thawed, opened } or { ok:false, reason }. */
  function apply(blocks, open, cols, rows, id, force) {
    let idx = -1;
    for (let i = 0; i < blocks.length; i++) if (blocks[i].i === id) { idx = i; break; }
    if (idx < 0) return { ok: false, reason: 'missing' };
    const b = blocks[idx];
    const grid = gridOf(blocks);

    if (!force) {
      if (b.k === 'i') return { ok: false, reason: 'frozen' };
      if (isLocked(b, open)) return { ok: false, reason: 'locked' };
    }
    const clear = force ? false : pathClear(b, grid, cols, rows);
    if (!clear && !force) {
      if (b.k === 'r' && (b.rot || 0) > 0) {
        b.d = (b.d + 1) % 4;
        b.rot -= 1;
        return { ok: true, kind: 'rotate', id: id };
      }
      return { ok: false, reason: 'blocked' };
    }

    // fly out
    blocks.splice(idx, 1);
    const events = [];
    if (b.k === 'K') {
      open[b.c] = true;
      events.push({ type: 'unlock', color: b.c });
    }
    if (!force) {
      for (let i = 0; i < blocks.length; i++) {
        const n = blocks[i];
        if (n.k === 'i' && Math.abs(n.x - b.x) + Math.abs(n.y - b.y) === 1) {
          n.k = 'n';
          events.push({ type: 'thaw', id: n.i, x: n.x, y: n.y });
        }
      }
    }
    return { ok: true, kind: 'escape', block: b, events: events };
  }

  function cloneBlocks(blocks) {
    return blocks.map((b) => Object.assign({}, b));
  }

  function alive(blocks) { return blocks.length > 0; }

  function bombDead(blocks) {
    for (let i = 0; i < blocks.length; i++) {
      if (blocks[i].k === 'B' && blocks[i].n <= 0) return true;
    }
    return false;
  }

  function tickBombs(blocks) {
    for (let i = 0; i < blocks.length; i++) if (blocks[i].k === 'B') blocks[i].n -= 1;
    return blocks;
  }

  global.Rules = {
    DIRS, LETTERS, cellKey, gridOf, pathCells, pathClear, tappable, isLocked,
    legalMoves, neighborCells, apply, cloneBlocks, alive, bombDead, tickBombs
  };
})(window);
