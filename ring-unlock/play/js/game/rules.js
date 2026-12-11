/* Ring Unlock puzzle rules + optimal-move solver (shared by the board and hints). */
(function (global) {
  'use strict';

  const Rules = (function () {
    function key(state) { return state.join(','); }

    function solved(level, state) {
      for (let i = 0; i < level.rings; i++) {
        if (((state[i] % level.notches) + level.notches) % level.notches !== 0) return false;
      }
      return true;
    }

    function isLocked(level, r) { return level.locked.indexOf(r) >= 0; }

    /* One tap: the ring spins its own way and drags every coupled ring. */
    function apply(level, state, ring) {
      const n = level.notches;
      const out = state.slice();
      out[ring] = (out[ring] + level.dir[ring] + n) % n;
      level.links.forEach((l) => {
        if (l[0] === ring) out[l[1]] = (out[l[1]] + l[2] + n) % n;
      });
      return out;
    }

    function openFlags(level, state) {
      return state.map((v) => ((v % level.notches) + level.notches) % level.notches === 0);
    }

    function openCount(level, state) {
      return openFlags(level, state).filter(Boolean).length;
    }

    /* Breadth-first optimum. Moves are one-way, so the search runs forward from
       the live position; the first tap of a shortest path is the hint. */
    function search(level, start, limit) {
      const n = level.notches;
      const seen = {};
      const queue = [start.slice()];
      const paths = [null];
      seen[key(start)] = 0;
      let head = 0;
      let steps = 0;
      const cap = limit || 260000;
      const tappers = [];
      for (let r = 0; r < level.rings; r++) if (!isLocked(level, r)) tappers.push(r);
      while (head < queue.length && steps < cap) {
        const cur = queue[head];
        const firstTap = paths[head];
        head += 1;
        for (let i = 0; i < tappers.length; i++) {
          const r = tappers[i];
          const nxt = apply(level, cur, r);
          const k = key(nxt);
          if (seen[k] !== undefined) continue;
          seen[k] = seen[key(cur)] + 1;
          steps += 1;
          const tap = firstTap === null ? r : firstTap;
          if (solved(level, nxt)) {
            return { distance: seen[k], first: tap, visits: steps };
          }
          queue.push(nxt);
          paths.push(tap);
        }
      }
      return { distance: -1, first: -1, visits: steps };
    }

    function distance(level, state) {
      if (solved(level, state)) return 0;
      return search(level, state).distance;
    }

    function hint(level, state) {
      if (solved(level, state)) return -1;
      return search(level, state).first;
    }

    function stepAngle(level) { return (Math.PI * 2) / level.notches; }

    function fromStage(stage) {
      return {
        id: stage.id,
        world: stage.world,
        rings: stage.rings,
        notches: stage.notches,
        off: stage.off.slice(),
        dir: stage.dir.slice(),
        links: (stage.links || []).map((l) => l.slice()),
        locked: (stage.locked || []).slice(),
        latches: stage.latches.map((x) => x.slice()),
        par: stage.par,
        limit: stage.limit,
        daily: stage.id >= 9000
      };
    }

    return { key, solved, isLocked, apply, openFlags, openCount, search, distance, hint, stepAngle, fromStage };
  })();

  global.Rules = Rules;
})(window);
