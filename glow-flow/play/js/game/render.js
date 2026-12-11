/* Glow Flow — canvas renderer. */
(function (global) {
  'use strict';

  const THEMES = {
    neon: {
      bg: '#060a1a', panel: '#0d142e', grid: '#1a2350', gridEdge: '#2b3b7a',
      obstacle: '#131a35', bridge: '#2b3f8f', portal: '#8be9ff',
      dots: ['#41e8ff', '#ff5fa2', '#ffd166', '#7cff6b', '#b78bff', '#ff8f4d', '#4dd2ff', '#ff6bd6'],
      pathGlow: 16, text: '#e8f1ff'
    },
    sunset: {
      bg: '#180a12', panel: '#2a1020', grid: '#3d1a2e', gridEdge: '#6b2d4a',
      obstacle: '#2a1220', bridge: '#7a3550', portal: '#ffb36b',
      dots: ['#ff8a5c', '#ff5d8f', '#ffd166', '#ff9f6b', '#d96bff', '#ff6b6b', '#ffc46b', '#ff7ae0'],
      pathGlow: 18, text: '#ffe9f0'
    },
    ice: {
      bg: '#04121c', panel: '#0a1f2e', grid: '#143247', gridEdge: '#215670',
      obstacle: '#0a1c28', bridge: '#1f5170', portal: '#9fe8ff',
      dots: ['#7bdcff', '#a8ffea', '#cfe8ff', '#63b8ff', '#9db4ff', '#7ef0d0', '#b3f0ff', '#d0c4ff'],
      pathGlow: 16, text: '#e6f7ff'
    },
    gold: {
      bg: '#0f0b02', panel: '#1d1604', grid: '#3a2c07', gridEdge: '#6b5510',
      obstacle: '#1a1405', bridge: '#6b5510', portal: '#ffe08a',
      dots: ['#ffd166', '#ffe9a8', '#ffb347', '#fff3c4', '#ffcf70', '#f0b429', '#ffe38a', '#ffdf5e'],
      pathGlow: 18, text: '#fff6dc'
    }
  };

  const Render = {
    theme: 'neon',
    layout: { cell: 40, ox: 0, oy: 0, cols: 5, rows: 5 },
    particles: [],
    pulse: 0,

    themeDef: function () { return THEMES[this.theme] || THEMES.neon; },
    dotColour: function (c) {
      const list = this.themeDef().dots;
      return list[c % list.length];
    },

    resize: function (canvas, puz) {
      const rect = canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const pad = 12;
      const w = Math.max(200, rect.width - pad);
      const h = Math.max(200, rect.height - pad);
      const cell = Math.floor(Math.min(w / puz.cols, h / puz.rows));
      const bw = cell * puz.cols, bh = cell * puz.rows;
      canvas.width = Math.floor(bw * dpr);
      canvas.height = Math.floor(bh * dpr);
      canvas.style.width = bw + 'px';
      canvas.style.height = bh + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.layout = { cell: cell, ox: 0, oy: 0, cols: puz.cols, rows: puz.rows };
      return ctx;
    },

    cellAt: function (px, py, puz) {
      const L = this.layout;
      const x = Math.floor(px / L.cell), y = Math.floor(py / L.cell);
      if (x < 0 || y < 0 || x >= puz.cols || y >= puz.rows) return -1;
      return y * puz.cols + x;
    },

    center: function (i, puz) {
      const L = this.layout;
      return {
        x: (i % puz.cols) * L.cell + L.cell / 2,
        y: Math.floor(i / puz.cols) * L.cell + L.cell / 2
      };
    },

    roundRect: function (ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },

    burst: function (i, puz, colour, n) {
      const c = this.center(i, puz);
      for (let k = 0; k < (n || 8); k++) {
        const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 2.2;
        this.particles.push({
          x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 1, colour: colour
        });
      }
    },

    tick: function (dt) {
      this.pulse += dt;
      const p = this.particles;
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        q.x += q.vx * dt * 60;
        q.y += q.vy * dt * 60;
        q.vy += 0.04;
        q.life -= dt * 1.4;
        if (q.life <= 0) p.splice(i, 1);
      }
    },

    draw: function (ctx, puz, state, paths, opts) {
      const th = this.themeDef();
      const L = this.layout;
      const cell = L.cell;
      const o = opts || {};
      ctx.clearRect(0, 0, cell * puz.cols, cell * puz.rows);

      // board cells
      for (let i = 0; i < puz.n; i++) {
        const x = (i % puz.cols) * cell, y = Math.floor(i / puz.cols) * cell;
        const inset = 1.5, r = cell * 0.22;
        if (puz.blocked[i]) {
          ctx.fillStyle = th.obstacle;
          this.roundRect(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, r);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.05)';
          ctx.lineWidth = 1;
          ctx.stroke();
          continue;
        }
        ctx.fillStyle = th.panel;
        this.roundRect(ctx, x + inset, y + inset, cell - inset * 2, cell - inset * 2, r);
        ctx.fill();
        ctx.strokeStyle = th.grid;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (puz.bridge[i]) {
          ctx.strokeStyle = th.gridEdge;
          ctx.lineWidth = Math.max(2, cell * 0.06);
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(x + cell * 0.16, y + cell / 2 + k * cell * 0.12);
            ctx.lineTo(x + cell * 0.84, y + cell / 2 + k * cell * 0.12);
            ctx.stroke();
          }
        }
      }

      // portals
      for (let i = 0; i < puz.n; i++) {
        if (puz.portal[i] < 0) continue;
        const c = this.center(i, puz);
        const t = (this.pulse * 1.6) % 1;
        ctx.save();
        ctx.strokeStyle = th.portal;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = Math.max(1.5, cell * 0.05);
        ctx.beginPath();
        ctx.arc(c.x, c.y, cell * (0.18 + t * 0.16), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(c.x, c.y, cell * 0.28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // paths
      const colours = Object.keys(paths);
      for (let ci = 0; ci < colours.length; ci++) {
        const colour = +colours[ci];
        const cells = paths[colours[ci]];
        if (!cells || cells.length < 2) continue;
        const col = this.dotColour(colour);
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = col;
        ctx.shadowBlur = th.pathGlow;
        ctx.lineWidth = Math.max(3, cell * 0.30);
        ctx.beginPath();
        let prev = null;
        for (let k = 0; k < cells.length; k++) {
          const p = cells[k];
          const pt = this.center(p, puz);
          const jump = (k > 0 && puz.portal[cells[k - 1]] >= 0 && puz.portal[cells[k - 1]] === p);
          if (k === 0) ctx.moveTo(pt.x, pt.y);
          else if (jump) {
            if (prev) {
              // stub into the portal and out of its mate
              const mid = { x: (prev.x + pt.x) / 2, y: (prev.y + pt.y) / 2 };
              ctx.lineTo(mid.x, mid.y);
              ctx.moveTo(mid.x, mid.y);
            }
            ctx.moveTo(pt.x, pt.y);
          } else ctx.lineTo(pt.x, pt.y);
          prev = pt;
        }
        ctx.stroke();
        ctx.restore();
      }

      // preview overlay
      if (o.preview && puz.solution) {
        ctx.save();
        ctx.globalAlpha = 0.30;
        ctx.setLineDash([cell * 0.22, cell * 0.22]);
        ctx.lineWidth = Math.max(2, cell * 0.12);
        puz.solution.forEach(function (entry) {
          const col = this.dotColour(entry.c);
          ctx.strokeStyle = col;
          ctx.shadowColor = col;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          let started = false;
          for (let k = 0; k < entry.p.length; k++) {
            const p = entry.p[k];
            const i2 = p[1] * puz.cols + p[0];
            const pt = this.center(i2, puz);
            if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.stroke();
        }, this);
        ctx.restore();
      }

      // dots
      for (let ci = 0; ci < puz.pairs.length; ci++) {
        const pair = puz.pairs[ci];
        const col = this.dotColour(pair.c);
        [pair.a, pair.b].forEach(function (i) {
          const c = this.center(i, puz);
          const done = global.Rules.pairDone(puz, paths, pair);
          const rad = cell * (done ? 0.20 : 0.23);
          ctx.save();
          ctx.shadowColor = col;
          ctx.shadowBlur = done ? 22 : 12;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(6,10,26,0.85)';
          ctx.beginPath();
          ctx.arc(c.x, c.y, rad * 0.52, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(c.x, c.y, rad * 0.30, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }, this);
      }

      // particles
      const ps = this.particles;
      for (let i = 0; i < ps.length; i++) {
        const q = ps[i];
        ctx.save();
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.colour;
        ctx.beginPath();
        ctx.arc(q.x, q.y, Math.max(1, cell * 0.06 * q.life), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  };

  global.Render = Render;
  global.THEMES = THEMES;
})(window);
