/* Crown Grid — crown logic rules. Mirrors solver/rules.py exactly. */
(function (global) {
  'use strict';

  const NEIGH = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

  function inside(stage, x, y) {
    return x >= 0 && y >= 0 && x < stage.size && y < stage.size;
  }

  function regionOf(stage, x, y) { return stage.regions[y][x]; }

  function stoneSet(stage) {
    const s = {};
    (stage.stones || []).forEach((c) => { s[c.x + ',' + c.y] = true; });
    return s;
  }

  function lockedCrowns(stage) {
    return (stage.locked || []).map((c) => [c.x, c.y]);
  }

  function crownsOf(marks) {
    const out = [];
    Object.keys(marks).forEach((k) => {
      if (marks[k] === 2) {
        const p = k.split(',').map(Number);
        out.push([p[0], p[1]]);
      }
    });
    return out;
  }

  function isSolved(stage, crowns) {
    const n = stage.size;
    const set = {};
    crowns.forEach((c) => { set[c[0] + ',' + c[1]] = true; });
    const keys = Object.keys(set);
    if (keys.length !== n) return false;
    const stones = stoneSet(stage);
    const rows = {}, cols = {}, regs = {};
    for (let i = 0; i < keys.length; i++) {
      const p = keys[i].split(',').map(Number);
      const x = p[0], y = p[1];
      if (!inside(stage, x, y) || stones[x + ',' + y]) return false;
      const r = regionOf(stage, x, y);
      if (rows[y] || cols[x] || regs[r]) return false;
      rows[y] = true; cols[x] = true; regs[r] = true;
    }
    if (Object.keys(rows).length !== n || Object.keys(cols).length !== n) return false;
    for (let i = 0; i < keys.length; i++) {
      const p = keys[i].split(',').map(Number);
      for (let d = 0; d < NEIGH.length; d++) {
        if (set[(p[0] + NEIGH[d][0]) + ',' + (p[1] + NEIGH[d][1])]) return false;
      }
    }
    return true;
  }

  function conflicts(stage, crowns) {
    const bad = {};
    const rows = {}, cols = {}, regs = {};
    const set = {};
    crowns.forEach((c) => { set[c[0] + ',' + c[1]] = c; });
    crowns.forEach((c) => {
      const key = c[0] + ',' + c[1];
      const r = regionOf(stage, c[0], c[1]);
      [['r' + c[1], rows], ['c' + c[0], cols], ['g' + r, regs]].forEach((pair) => {
        const k = pair[0], table = pair[1];
        if (table[k]) { bad[key] = true; bad[table[k]] = true; } else table[k] = key;
      });
    });
    crowns.forEach((c) => {
      for (let d = 0; d < NEIGH.length; d++) {
        const nk = (c[0] + NEIGH[d][0]) + ',' + (c[1] + NEIGH[d][1]);
        if (set[nk]) { bad[c[0] + ',' + c[1]] = true; bad[nk] = true; }
      }
    });
    return bad;
  }

  function countSolutions(stage, limit) {
    limit = limit || 2;
    const n = stage.size;
    const stones = stoneSet(stage);
    const locked = lockedCrowns(stage);
    const lockedByRow = {};
    const usedCols = {}, usedRegs = {};
    locked.forEach((c) => {
      lockedByRow[c[1]] = c[0];
      usedCols[c[0]] = true;
      usedRegs[regionOf(stage, c[0], c[1])] = true;
    });
    const found = [];

    function rec(row, placed, cols, regs) {
      if (found.length >= limit) return;
      if (row === n) {
        if (isSolved(stage, placed)) found.push(placed.slice());
        return;
      }
      if (lockedByRow[row] !== undefined) { rec(row + 1, placed, cols, regs); return; }
      for (let col = 0; col < n; col++) {
        if (stones[col + ',' + row] || cols[col]) continue;
        const reg = regionOf(stage, col, row);
        if (regs[reg]) continue;
        let bad = false;
        for (let i = 0; i < placed.length; i++) {
          if (Math.abs(placed[i][0] - col) <= 1 && Math.abs(placed[i][1] - row) <= 1) { bad = true; break; }
        }
        if (bad) continue;
        placed.push([col, row]);
        cols[col] = true; regs[reg] = true;
        rec(row + 1, placed, cols, regs);
        placed.pop();
        delete cols[col]; delete regs[reg];
        if (found.length >= limit) return;
      }
    }
    rec(0, locked.slice(), Object.assign({}, usedCols), Object.assign({}, usedRegs));
    return { count: found.length, solutions: found };
  }

  function solve(stage) {
    const r = countSolutions(stage, 1);
    return r.solutions.length ? r.solutions[0] : null;
  }

  function linesComplete(stage, marks) {
    const n = stage.size;
    const rows = {}, cols = {}, regs = {};
    crownsOf(marks).forEach((c) => {
      rows[c[1]] = (rows[c[1]] || 0) + 1;
      cols[c[0]] = (cols[c[0]] || 0) + 1;
      const r = regionOf(stage, c[0], c[1]);
      regs[r] = (regs[r] || 0) + 1;
    });
    return { rows: rows, cols: cols, regions: regs, n: n };
  }

  global.Rules = {
    NEIGH, inside, regionOf, stoneSet, lockedCrowns, crownsOf,
    isSolved, conflicts, countSolutions, solve, linesComplete
  };
})(window);
