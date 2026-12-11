/* Quadra — Shikaku area-division rules. Mirrors solver/rules.py exactly. */
(function (global) {
  'use strict';

  function key(x, y) { return x + ',' + y; }

  function rockSet(stage) {
    const s = {};
    (stage.rocks || []).forEach((r) => { s[key(r.x, r.y)] = true; });
    return s;
  }

  function cellsOf(rect) {
    const out = [];
    for (let dy = 0; dy < rect.h; dy++) {
      for (let dx = 0; dx < rect.w; dx++) out.push([rect.x + dx, rect.y + dy]);
    }
    return out;
  }

  function area(rect) { return rect.w * rect.h; }

  function rectGems(stage, rect) {
    const out = [];
    for (let i = 0; i < stage.gems.length; i++) {
      const g = stage.gems[i];
      if (g.x >= rect.x && g.x < rect.x + rect.w && g.y >= rect.y && g.y < rect.y + rect.h) out.push(i);
    }
    return out;
  }

  function makeCovered(stage) {
    const n = stage.size;
    const cov = [];
    for (let y = 0; y < n; y++) { cov.push([]); for (let x = 0; x < n; x++) cov[y].push(false); }
    return cov;
  }

  /** A rectangle is legal when it stays on the board, never touches a rock,
   *  holds exactly one unused gem, matches its number, and respects `sq`. */
  function validRect(stage, rect, covered, used) {
    const n = stage.size;
    if (!rect || rect.w <= 0 || rect.h <= 0) return false;
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > n || rect.y + rect.h > n) return false;
    const rocks = rockSet(stage);
    const cells = cellsOf(rect);
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (rocks[key(c[0], c[1])]) return false;
      if (covered && covered[c[1]][c[0]]) return false;
    }
    const gs = rectGems(stage, rect);
    if (gs.length !== 1) return false;
    if (used && used[gs[0]]) return false;
    const g = stage.gems[gs[0]];
    if (area(rect) !== g.n) return false;
    if (g.sq && rect.w !== rect.h) return false;
    return true;
  }

  function conflicts(stage, rects) {
    const n = stage.size;
    const bad = {};
    const owner = makeCovered(stage);
    const rocks = rockSet(stage);
    rects.forEach((rect, i) => {
      if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > n || rect.y + rect.h > n) { bad[i] = true; return; }
      cellsOf(rect).forEach((c) => {
        if (rocks[key(c[0], c[1])]) { bad[i] = true; return; }
        const o = owner[c[1]][c[0]];
        if (o && o.index >= 0) { bad[i] = true; bad[o.index] = true; }
        else owner[c[1]][c[0]] = { index: i };
      });
    });
    return bad;
  }

  function isSolved(stage, rects) {
    const n = stage.size;
    const rocks = rockSet(stage);
    const owner = makeCovered(stage);
    const used = {};
    let usedCount = 0;
    for (let i = 0; i < rects.length; i++) {
      const rect = rects[i];
      if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > n || rect.y + rect.h > n) return false;
      const gs = rectGems(stage, rect);
      if (gs.length !== 1) return false;
      const gi = gs[0];
      if (used[gi]) return false;
      used[gi] = true; usedCount++;
      const g = stage.gems[gi];
      if (area(rect) !== g.n) return false;
      if (g.sq && rect.w !== rect.h) return false;
      const cells = cellsOf(rect);
      for (let k = 0; k < cells.length; k++) {
        const x = cells[k][0], y = cells[k][1];
        if (rocks[key(x, y)] || owner[y][x]) return false;
        owner[y][x] = true;
      }
    }
    if (usedCount !== stage.gems.length) return false;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!rocks[key(x, y)] && !owner[y][x]) return false;
      }
    }
    return true;
  }

  function countSolutions(stage, limit) {
    limit = limit || 2;
    const n = stage.size;
    const rocks = rockSet(stage);
    const covered = makeCovered(stage);
    const used = {};
    const anchors = (stage.anchors || []).map((a) => ({ x: a.x, y: a.y, w: a.w, h: a.h }));
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      cellsOf(a).forEach((c) => {
        if (c[0] < 0 || c[1] < 0 || c[0] >= n || c[1] >= n) return;
        covered[c[1]][c[0]] = true;
      });
      const gs = rectGems(stage, a);
      if (gs.length === 1) used[gs[0]] = true;
    }
    const gems = stage.gems;
    const found = [];
    const placed = [];
    let usedCount = Object.keys(used).length;

    function firstFree() {
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          if (!covered[y][x] && !rocks[key(x, y)]) return [x, y];
        }
      }
      return null;
    }

    function rec() {
      if (found.length >= limit) return;
      const cell = firstFree();
      if (!cell) {
        if (usedCount === gems.length) found.push(placed.slice());
        return;
      }
      const x = cell[0], y = cell[1];
      for (let gi = 0; gi < gems.length; gi++) {
        if (used[gi]) continue;
        const g = gems[gi];
        const total = g.n;
        for (let w = 1; w <= total; w++) {
          if (total % w) continue;
          const h = total / w;
          if (g.sq && w !== h) continue;
          const rx0 = Math.max(0, x - w + 1), rx1 = Math.min(x, g.x, n - w);
          for (let rx = rx0; rx <= rx1; rx++) {
            if (!(rx <= g.x && g.x < rx + w)) continue;
            const ry0 = Math.max(0, y - h + 1), ry1 = Math.min(y, g.y, n - h);
            for (let ry = ry0; ry <= ry1; ry++) {
              if (!(ry <= g.y && g.y < ry + h)) continue;
              const rect = { x: rx, y: ry, w: w, h: h };
              if (!validRect(stage, rect, covered, used)) continue;
              const cells = cellsOf(rect);
              cells.forEach((c) => { covered[c[1]][c[0]] = true; });
              used[gi] = true; usedCount++;
              placed.push(rect);
              rec();
              placed.pop();
              used[gi] = false; usedCount--;
              cells.forEach((c) => { covered[c[1]][c[0]] = false; });
              if (found.length >= limit) return;
            }
          }
        }
      }
    }
    rec();
    return { count: found.length, solutions: found };
  }

  function solve(stage) {
    const r = countSolutions(stage, 1);
    return r.solutions.length ? r.solutions[0] : null;
  }

  function coverage(stage, rects) {
    const n = stage.size;
    const rocks = rockSet(stage);
    const seen = {};
    rects.forEach((rect) => cellsOf(rect).forEach((c) => { seen[key(c[0], c[1])] = true; }));
    let covered = 0, free = 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (rocks[key(x, y)]) continue;
        if (seen[key(x, y)]) covered++; else free++;
      }
    }
    return { covered: covered, free: free, total: covered + free };
  }

  /** Cells that no legal rectangle could ever cover with the gems left. */
  function stuck(stage, rects) {
    const n = stage.size;
    const rocks = rockSet(stage);
    const covered = makeCovered(stage);
    const used = {};
    rects.forEach((rect) => {
      cellsOf(rect).forEach((c) => {
        if (c[0] >= 0 && c[1] >= 0 && c[0] < n && c[1] < n) covered[c[1]][c[0]] = true;
      });
      const gs = rectGems(stage, rect);
      if (gs.length === 1) used[gs[0]] = true;
    });
    const out = {};
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (covered[y][x] || rocks[key(x, y)]) continue;
        let any = false;
        for (let gi = 0; gi < stage.gems.length && !any; gi++) {
          if (used[gi]) continue;
          const g = stage.gems[gi];
          for (let w = 1; w <= g.n && !any; w++) {
            if (g.n % w) continue;
            const h = g.n / w;
            if (g.sq && w !== h) continue;
            for (let rx = Math.max(0, x - w + 1); rx <= Math.min(x, g.x, n - w) && !any; rx++) {
              for (let ry = Math.max(0, y - h + 1); ry <= Math.min(y, g.y, n - h) && !any; ry++) {
                if (validRect(stage, { x: rx, y: ry, w: w, h: h }, covered, used)) any = true;
              }
            }
          }
        }
        if (!any) out[key(x, y)] = true;
      }
    }
    return out;
  }

  global.Rules = {
    key, rockSet, cellsOf, area, rectGems, makeCovered, validRect,
    conflicts, isSolved, countSolutions, solve, coverage, stuck
  };
})(window);
