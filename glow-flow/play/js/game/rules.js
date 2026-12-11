/* Glow Flow — board rules.
 *
 * Mirrors the reference engine used by solver/rules.py:
 *   . normal cell  -> one colour, 1-2 edges
 *   # obstacle     -> nothing may enter
 *   B bridge       -> one straight pass per axis (two colours may cross)
 *   P portal       -> enter and continue out of the paired portal; one edge
 * A solved board fills every non-blocked cell and joins each colour's dots.
 */
(function (global) {
  'use strict';

  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const OPP = [2, 3, 0, 1];

  function idx(cols, x, y) { return y * cols + x; }
  function dirOf(cols, p, q) {
    const px = p % cols, py = (p / cols) | 0;
    const qx = q % cols, qy = (q / cols) | 0;
    for (let d = 0; d < 4; d++) {
      if (px + DIRS[d][0] === qx && py + DIRS[d][1] === qy) return d;
    }
    return -1;
  }
  function step(cols, rows, i, d) {
    const x = (i % cols) + DIRS[d][0], y = ((i / cols) | 0) + DIRS[d][1];
    if (x < 0 || y < 0 || x >= cols || y >= rows) return -1;
    return y * cols + x;
  }

  function parse(stage) {
    const cols = stage.cols, rows = stage.rows, n = cols * rows;
    const puz = {
      id: stage.id, w: stage.w, cols, rows, n,
      blocked: new Uint8Array(n),
      bridge: new Uint8Array(n),
      portal: new Int16Array(n).fill(-1),
      pairs: [], dots: {},
      validCount: 0,
      par: stage.par || n,
      solution: stage.sol || null
    };
    (stage.blocked || []).forEach(function (b) { puz.blocked[b[1] * cols + b[0]] = 1; });
    (stage.bridges || []).forEach(function (b) { puz.bridge[b[1] * cols + b[0]] = 1; });
    (stage.portals || []).forEach(function (pair) {
      const a = pair[0][1] * cols + pair[0][0], b = pair[1][1] * cols + pair[1][0];
      puz.portal[a] = b; puz.portal[b] = a;
    });
    (stage.pairs || []).forEach(function (p) {
      const a = p.a[1] * cols + p.a[0], b = p.b[1] * cols + p.b[0];
      puz.pairs.push({ c: p.c, a: a, b: b });
      puz.dots[a] = p.c; puz.dots[b] = p.c;
    });
    for (let i = 0; i < n; i++) if (!puz.blocked[i]) puz.validCount++;
    return puz;
  }

  function emptyState(puz) {
    return {
      own: new Int8Array(puz.n).fill(-1),
      dirs: new Uint8Array(puz.n),
      hown: new Int8Array(puz.n).fill(-1),
      vown: new Int8Array(puz.n).fill(-1),
      covered: 0
    };
  }

  function claim(st, puz, i, d, colour) {
    if (puz.blocked[i]) return false;
    const bit = 1 << d;
    if (puz.bridge[i]) {
      const slot = (d === 1 || d === 3) ? st.hown : st.vown;
      if (slot[i] !== -1 && slot[i] !== colour) return false;
      if (slot[i] === -1) {
        const empty = st.hown[i] === -1 && st.vown[i] === -1;
        slot[i] = colour;
        if (empty) st.covered++;
      }
      st.dirs[i] |= bit;
      return true;
    }
    if (st.own[i] !== -1 && st.own[i] !== colour) return false;
    if (st.own[i] === -1) {
      st.own[i] = colour;
      st.covered++;
    }
    st.dirs[i] |= bit;
    return true;
  }

  function rebuild(puz, paths) {
    const st = emptyState(puz);
    Object.keys(paths).forEach(function (key) {
      const c = +key, cells = paths[key];
      if (!cells || cells.length < 2) return;
      for (let k = 0; k < cells.length - 1; k++) {
        const p = cells[k], q = cells[k + 1];
        if (puz.portal[p] >= 0 && puz.portal[p] === q) continue;
        const d = dirOf(puz.cols, p, q);
        if (d < 0) break;
        if (!claim(st, puz, p, d, c)) break;
        if (!claim(st, puz, q, OPP[d], c)) break;
      }
    });
    return st;
  }

  function pairDone(puz, paths, pair) {
    const cells = paths[pair.c];
    if (!cells || cells.length < 2) return false;
    const a = cells[0], b = cells[cells.length - 1];
    return (a === pair.a && b === pair.b) || (a === pair.b && b === pair.a);
  }

  function doneCount(puz, paths) {
    let n = 0;
    puz.pairs.forEach(function (p) { if (pairDone(puz, paths, p)) n++; });
    return n;
  }

  function solved(puz, paths) {
    const st = rebuild(puz, paths);
    return st.covered === puz.validCount && doneCount(puz, paths) === puz.pairs.length;
  }

  /* Can the head of `colour` move onto `cell`? Bridge and portal cells are
     handled by the caller because they consume two cells at once. */
  function canLand(puz, st, cell, colour) {
    if (cell < 0 || puz.blocked[cell]) return false;
    if (puz.portal[cell] >= 0) return false;
    if (puz.bridge[cell]) return false;
    if (st.own[cell] !== -1 && st.own[cell] !== colour) return false;
    const dot = puz.dots[cell];
    if (dot !== undefined && dot !== colour) return false;
    return true;
  }

  function axisFree(st, cell, d, colour) {
    const slot = (d === 1 || d === 3) ? st.hown : st.vown;
    return slot[cell] === -1 || slot[cell] === colour;
  }

  global.Rules = {
    DIRS, OPP, idx, dirOf, step, parse, emptyState, rebuild,
    pairDone, doneCount, solved, canLand, axisFree
  };
})(window);
