/* Board rules — a 1:1 mirror of solver/model.py. */
(function (global) {
  'use strict';

  const DIRS = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };
  const DIR_LIST = ['U', 'D', 'L', 'R'];

  function parse(stage) {
    const blocks = stage.blocks.map((b, i) => {
      const cells = b.cells.map((rc) => ({ r: rc[0], c: rc[1] }));
      const r0 = Math.min.apply(null, cells.map((x) => x.r));
      const c0 = Math.min.apply(null, cells.map((x) => x.c));
      const shape = cells.map((x) => ({ dr: x.r - r0, dc: x.c - c0 }));
      const height = Math.max.apply(null, shape.map((s) => s.dr)) + 1;
      const width = Math.max.apply(null, shape.map((s) => s.dc)) + 1;
      return {
        i, color: b.color, dirs: b.dirs.slice(),
        ice: b.ice || 0,
        link: (b.link === null || b.link === undefined) ? -1 : b.link,
        r0, c0, shape, height, width
      };
    });
    const gateMap = {};
    stage.gates.forEach((g) => {
      for (let k = 0; k < g.length; k++) {
        const key = g.side + ':' + (g.pos + k);
        if (!gateMap[key]) gateMap[key] = {};
        gateMap[key][g.color] = true;
      }
    });
    return {
      id: stage.id, w: stage.w, h: stage.h,
      walls: stage.walls.map((rc) => rc[0] + ':' + rc[1]),
      wallSet: new Set(stage.walls.map((rc) => rc[0] + ':' + rc[1])),
      gates: stage.gates, gateMap, blocks, colors: stage.colors,
      opt: stage.opt, stars3: stage.stars3, stars2: stage.stars2, stars1: stage.stars1,
      difficulty: stage.difficulty, chain: stage.chain
    };
  }

  function initialState(level) {
    return {
      alive: level.blocks.map(() => true),
      pos: level.blocks.map((b) => ({ r: b.r0, c: b.c0 })),
      ice: level.blocks.map((b) => b.ice || 0)
    };
  }

  function cloneState(st) {
    return {
      alive: st.alive.slice(),
      pos: st.pos.map((p) => ({ r: p.r, c: p.c })),
      ice: st.ice.slice()
    };
  }

  function cellAllowedOut(level, r, c, color) {
    if (r < 0) return !!(level.gateMap['top:' + c] && level.gateMap['top:' + c][color]);
    if (r >= level.h) return !!(level.gateMap['bottom:' + c] && level.gateMap['bottom:' + c][color]);
    if (c < 0) return !!(level.gateMap['left:' + r] && level.gateMap['left:' + r][color]);
    if (c >= level.w) return !!(level.gateMap['right:' + r] && level.gateMap['right:' + r][color]);
    return false;
  }

  function buildOccupancy(level, st, skip) {
    const occ = new Set();
    for (let i = 0; i < level.blocks.length; i++) {
      if (!st.alive[i] || i === skip) continue;
      const b = level.blocks[i];
      const p = st.pos[i];
      for (let s = 0; s < b.shape.length; s++) {
        occ.add((p.r + b.shape[s].dr) + ':' + (p.c + b.shape[s].dc));
      }
    }
    return occ;
  }

  /**
   * Slide block `bi` in direction `d`.
   * returns {kind:'none'|'move'|'exit', k, r, c, reason}
   */
  function slide(level, st, bi, d) {
    const b = level.blocks[bi];
    if (!st.alive[bi]) return { kind: 'none', reason: 'gone' };
    if (b.dirs.indexOf(d) < 0) return { kind: 'none', reason: 'dir' };
    if (st.ice[bi] > 0) return { kind: 'none', reason: 'ice' };
    if (b.link >= 0 && st.alive[b.link]) return { kind: 'none', reason: 'link' };

    const dir = DIRS[d];
    const r0 = st.pos[bi].r;
    const c0 = st.pos[bi].c;
    const color = b.color;
    const occ = buildOccupancy(level, st, bi);
    const w = level.w, h = level.h;

    let stepsOut = 0;
    let reached = false;
    while (stepsOut <= w + h) {
      let allOut = true;
      for (let s = 0; s < b.shape.length; s++) {
        const r = r0 + b.shape[s].dr + dir[0] * stepsOut;
        const c = c0 + b.shape[s].dc + dir[1] * stepsOut;
        if (r >= 0 && r < h && c >= 0 && c < w) { allOut = false; break; }
        if (!cellAllowedOut(level, r, c, color)) { allOut = false; break; }
      }
      if (allOut) { reached = true; break; }
      stepsOut++;
    }
    if (!reached) return { kind: 'none', reason: 'blocked' };

    let k = 0;
    while (k < stepsOut) {
      const nr = r0 + dir[0] * (k + 1);
      const nc = c0 + dir[1] * (k + 1);
      let blocked = false;
      for (let s = 0; s < b.shape.length; s++) {
        const r = nr + b.shape[s].dr;
        const c = nc + b.shape[s].dc;
        if (r >= 0 && r < h && c >= 0 && c < w) {
          if (level.wallSet.has(r + ':' + c) || occ.has(r + ':' + c)) { blocked = true; break; }
        } else if (!cellAllowedOut(level, r, c, color)) {
          blocked = true; break;
        }
      }
      if (blocked) break;
      k++;
    }
    if (k === 0) return { kind: 'none', reason: 'blocked' };
    if (k === stepsOut) return { kind: 'exit', k, r: r0, c: c0 };
    return { kind: 'move', k, r: r0 + dir[0] * k, c: c0 + dir[1] * k };
  }

  function apply(level, st, bi, d) {
    const s = slide(level, st, bi, d);
    if (s.kind === 'none') return { state: st, result: s };
    if (s.kind === 'move') {
      const next = cloneState(st);
      next.pos[bi] = { r: s.r, c: s.c };
      return { state: next, result: s };
    }
    const next = cloneState(st);
    next.alive[bi] = false;
    for (let j = 0; j < next.ice.length; j++) {
      if (next.ice[j] > 0 && next.alive[j]) next.ice[j] = Math.max(0, next.ice[j] - 1);
    }
    return { state: next, result: s };
  }

  function clearable(level, st) {
    const out = [];
    for (let i = 0; i < level.blocks.length; i++) {
      if (!st.alive[i]) continue;
      for (let d = 0; d < level.blocks[i].dirs.length; d++) {
        const dir = level.blocks[i].dirs[d];
        const s = slide(level, st, i, dir);
        if (s.kind === 'exit') { out.push(i); break; }
      }
    }
    return out;
  }

  function remaining(st) {
    let n = 0;
    for (let i = 0; i < st.alive.length; i++) if (st.alive[i]) n++;
    return n;
  }

  function blockAt(level, st, r, c) {
    for (let i = 0; i < level.blocks.length; i++) {
      if (!st.alive[i]) continue;
      const b = level.blocks[i], p = st.pos[i];
      for (let s = 0; s < b.shape.length; s++) {
        if (p.r + b.shape[s].dr === r && p.c + b.shape[s].dc === c) return i;
      }
    }
    return -1;
  }

  global.Rules = {
    DIRS, DIR_LIST, parse, initialState, cloneState, slide, apply,
    clearable, remaining, blockAt, buildOccupancy, cellAllowedOut
  };
})(window);
