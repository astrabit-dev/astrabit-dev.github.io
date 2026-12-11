/* Ray Bounce — beam rules. Mirrors solver/rules.py exactly. */
(function (global) {
  'use strict';

  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const DIR_NAME = ['N', 'E', 'S', 'W'];

  function other(base) { return base === '/' ? '\\' : '/'; }
  function reflect(base, d) { return base === '/' ? (d ^ 1) : (3 - d); }
  function splitDirs(d) { return (d === 1 || d === 3) ? [0, 2] : [1, 3]; }

  function Board(stage) {
    this.stage = stage;
    this.n = stage.size;
    this.emitters = stage.emitters || [];
    this.targets = {};
    (stage.targets || []).forEach((t) => { this.targets[t.x + ',' + t.y] = t.color || 'w'; });
    this.pieces = {};
    (stage.pieces || []).forEach((p) => { this.pieces[p.x + ',' + p.y] = p; });
    this.sockets = {};
    (stage.sockets || []).forEach((s) => { this.sockets[s.x + ',' + s.y] = s; });
    const groups = {};
    (stage.pieces || []).forEach((p) => {
      if (p.t === 'portal') {
        const g = p.group || 0;
        (groups[g] = groups[g] || []).push([p.x, p.y]);
      }
    });
    this.portals = {};
    Object.keys(groups).forEach((g) => {
      const c = groups[g];
      if (c.length === 2) {
        this.portals[c[0].join(',')] = c[1];
        this.portals[c[1].join(',')] = c[0];
      }
    });
    this.targetCount = (stage.targets || []).length;
  }

  Board.prototype.inside = function (x, y) {
    return x >= 0 && y >= 0 && x < this.n && y < this.n;
  };

  Board.prototype.trace = function () {
    const segs = [];
    const lit = {};
    const seen = {};
    const queue = [];
    this.emitters.forEach((e) => {
      const nx = e.x + DX[e.dir], ny = e.y + DY[e.dir];
      if (this.inside(nx, ny)) queue.push([e.x, e.y, nx, ny, e.dir, e.color || 'w', 0]);
    });
    let steps = 0;
    while (queue.length) {
      let [x0, y0, x, y, d, color, depth] = queue.shift();
      steps++;
      if (steps > 20000 || depth > 400) continue;
      while (this.inside(x, y)) {
        const key = x + ',' + y + ',' + d + ',' + color;
        if (seen[key]) break;
        seen[key] = true;
        segs.push([x0, y0, x, y, color]);
        const p = this.pieces[x + ',' + y];
        const tkey = x + ',' + y;
        if (this.targets[tkey] !== undefined) {
          if (this.targets[tkey] === 'w' || this.targets[tkey] === color) lit[tkey] = true;
        }
        if (p) {
          if (p.t === 'wall') break;
          if (p.t === 'mirror') {
            let base = p.base || '/';
            if ((p.rot || 0) === 1) base = other(base);
            d = reflect(base, d);
          } else if (p.t === 'splitter') {
            splitDirs(d).forEach((nd) => {
              const nx = x + DX[nd], ny = y + DY[nd];
              if (this.inside(nx, ny)) queue.push([x, y, nx, ny, nd, color, depth + 1]);
            });
            break;
          } else if (p.t === 'filter') {
            if (p.color !== 'w' && p.color !== color) break;
          } else if (p.t === 'portal') {
            const partner = this.portals[tkey];
            if (!partner) break;
            const px = partner[0], py = partner[1];
            const nx = px + DX[d], ny = py + DY[d];
            if (!this.inside(nx, ny)) break;
            x0 = px; y0 = py; x = nx; y = ny;
            continue;
          }
        }
        const nx = x + DX[d], ny = y + DY[d];
        if (!this.inside(nx, ny)) break;
        x0 = x; y0 = y; x = nx; y = ny;
      }
    }
    return { segs, lit, seen };
  };

  function applyState(stage, rots, placements) {
    const out = Object.assign({}, stage);
    const pieces = [];
    (stage.pieces || []).forEach((p) => {
      const q = Object.assign({}, p);
      if (q.t === 'mirror' && !q.fixed) {
        const r = rots[q.x + ',' + q.y];
        if (r !== undefined) q.rot = r;
      }
      pieces.push(q);
    });
    Object.keys(placements || {}).forEach((k) => {
      const v = placements[k];
      if (!v) return;
      const xy = k.split(',').map(Number);
      pieces.push({ t: 'mirror', x: xy[0], y: xy[1], base: v.base, fixed: false, rot: v.rot });
    });
    out.pieces = pieces;
    return out;
  }

  function isClear(stage) {
    const b = new Board(stage);
    const t = b.trace();
    return b.targetCount > 0 && Object.keys(t.lit).length === b.targetCount;
  }

  function enumerateSolutions(stage, limit) {
    limit = limit || 2;
    const rots = [];
    (stage.pieces || []).forEach((p) => { if (p.t === 'mirror' && !p.fixed) rots.push(p.x + ',' + p.y); });
    const sockets = (stage.sockets || []).map((s) => s.x + ',' + s.y);
    const tray = (stage.tray || []).slice();
    const sols = [];
    const seen = {};
    const cur = {};

    function recPlace(i, placements, used) {
      if (sols.length >= limit) return;
      if (i === sockets.length) {
        const st = applyState(stage, cur, placements);
        if (isClear(st)) {
          const key = rots.map((k) => k + ':' + cur[k]).join('|') + '#' +
            sockets.map((k) => k + ':' + (placements[k] ? placements[k].base + placements[k].rot : '-')).join('|');
          if (!seen[key]) {
            seen[key] = true;
            const pl = {};
            sockets.forEach((k) => { if (placements[k]) pl[k] = placements[k]; });
            sols.push({ rots: Object.assign({}, cur), placements: pl });
          }
        }
        return;
      }
      placements[sockets[i]] = null;
      recPlace(i + 1, placements, used);
      delete placements[sockets[i]];
      for (let t = 0; t < tray.length; t++) {
        if (used[t]) continue;
        for (let r = 0; r < 2; r++) {
          placements[sockets[i]] = { base: tray[t], rot: r };
          used[t] = true;
          recPlace(i + 1, placements, used);
          used[t] = false;
        }
      }
      delete placements[sockets[i]];
    }

    function recRots(i) {
      if (sols.length >= limit) return;
      if (i === rots.length) { recPlace(0, {}, {}); return; }
      for (let r = 0; r < 2; r++) {
        cur[rots[i]] = r;
        recRots(i + 1);
      }
      delete cur[rots[i]];
    }

    recRots(0);
    return sols;
  }

  function solve(stage) {
    const s = enumerateSolutions(stage, 1);
    return s.length ? s[0] : null;
  }

  function countSolutions(stage, limit) {
    return Math.min(limit || 3, enumerateSolutions(stage, (limit || 3)).length);
  }

  global.Rules = {
    DX, DY, DIR_NAME, other, reflect, splitDirs,
    Board, applyState, isClear, enumerateSolutions, solve, countSolutions
  };
})(window);
