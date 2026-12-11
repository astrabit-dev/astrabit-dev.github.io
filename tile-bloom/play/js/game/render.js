/* Tile Bloom — canvas look: stacked blooms, tray, pollen sparks. */
(function (global) {
  'use strict';

  const THEMES = {
    garden: {
      bg1: '#241238', bg2: '#0d0719', frame: 'rgba(255,175,210,0.18)',
      tray: '#1d0f2e', trayEdge: 'rgba(255,180,215,0.22)', accent: '#ff8fb8', glow: '#ffc2dd'
    },
    sakura: {
      bg1: '#2a0f22', bg2: '#100510', frame: 'rgba(255,170,215,0.20)',
      tray: '#210b1c', trayEdge: 'rgba(255,170,215,0.26)', accent: '#ffa6d2', glow: '#ffd0e8'
    },
    mint: {
      bg1: '#07261f', bg2: '#03110e', frame: 'rgba(120,240,205,0.20)',
      tray: '#06201b', trayEdge: 'rgba(120,240,205,0.26)', accent: '#5ee6b8', glow: '#b5ffe6'
    },
    amber: {
      bg1: '#2b1a06', bg2: '#120a03', frame: 'rgba(255,205,130,0.20)',
      tray: '#241505', trayEdge: 'rgba(255,205,130,0.26)', accent: '#ffc46b', glow: '#ffe6b0'
    },
    ice: {
      bg1: '#08203a', bg2: '#03101f', frame: 'rgba(170,225,255,0.20)',
      tray: '#071a30', trayEdge: 'rgba(170,225,255,0.28)', accent: '#9fe8ff', glow: '#d8f6ff'
    },
    midnight: {
      bg1: '#171034', bg2: '#070511', frame: 'rgba(170,150,255,0.22)',
      tray: '#120c28', trayEdge: 'rgba(170,150,255,0.28)', accent: '#9d8bff', glow: '#cfc2ff'
    }
  };

  const TYPES = [
    { key: 'rose', a: '#ff7ba8', b: '#c2235c' },
    { key: 'gold', a: '#ffd066', b: '#c98b12' },
    { key: 'mint', a: '#6df0c0', b: '#139e74' },
    { key: 'sky', a: '#74c4ff', b: '#1d6fc4' },
    { key: 'violet', a: '#c39bff', b: '#6f3ec9' },
    { key: 'coral', a: '#ff9d73', b: '#c24a20' },
    { key: 'lime', a: '#d3f77a', b: '#84a814' },
    { key: 'berry', a: '#ff7bdf', b: '#ab1f8f' }
  ];

  function rr(ctx, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + k, y);
    ctx.lineTo(x + w - k, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + k);
    ctx.lineTo(x + w, y + h - k);
    ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
    ctx.lineTo(x + k, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - k);
    ctx.lineTo(x, y + k);
    ctx.quadraticCurveTo(x, y, x + k, y);
    ctx.closePath();
  }

  function glyph(ctx, type, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    if (type === 0) {
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        ctx.moveTo(Math.cos(a) * r * 0.52 + r * 0.42, Math.sin(a) * r * 0.52);
        ctx.arc(Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52, r * 0.44, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 1) {
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.8, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
    } else if (type === 2) {
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (type === 3) {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 ? r * 0.46 : r;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (type === 4) {
      ctx.ellipse(0, 0, r * 0.55, r, Math.PI / 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.75);
      ctx.lineTo(0, r * 0.95);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1.2, r * 0.12);
      ctx.stroke();
    } else if (type === 5) {
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.95, r * 0.15, 0, r);
      ctx.quadraticCurveTo(-r * 0.95, r * 0.15, 0, -r);
      ctx.fill();
    } else if (type === 6) {
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2, true);
      ctx.fill();
    } else {
      [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]].forEach((p) => {
        ctx.moveTo(p[0] * r + r * 0.4, p[1] * r);
        ctx.arc(p[0] * r, p[1] * r, r * 0.4, 0, Math.PI * 2);
      });
      ctx.fill();
    }
    ctx.restore();
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(2.5, global.devicePixelRatio || 1);
      this.w = 1;
      this.h = 1;
      this.theme = THEMES.garden;
      this.t = 0;
      this.particles = [];
      this.shake = 0;
      this.pulse = 0;
      this.flash = 0;
      this.flying = [];
      this.hint = -1;
      this.resize();
    }

    setTheme(name) {
      this.theme = THEMES[name] || THEMES.garden;
      this.bg = null;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(1, Math.round(rect.width));
      this.h = Math.max(1, Math.round(rect.height));
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.bg = null;
    }

    /* layout for a given board */
    metrics(board) {
      const trayH = Math.min(96, Math.max(58, this.h * 0.155));
      const areaH = this.h - trayH - 10;
      const padX = Math.max(10, this.w * 0.045);
      const padY = Math.max(6, areaH * 0.05);
      const cell = Math.max(6, Math.min((this.w - padX * 2) / board.w, Math.max(40, areaH - padY * 2) / board.h));
      const ox = (this.w - cell * board.w) / 2;
      const oy = padY + (areaH - padY * 2 - cell * board.h) / 2;
      return { cell, ox, oy, trayH, areaH, ts: cell * 0.88 };
    }

    tilePos(m, t) {
      return [m.ox + (t.c + 0.5) * m.cell - t.l * m.cell * 0.055,
              m.oy + (t.r + 0.5) * m.cell - t.l * m.cell * 0.085];
    }

    hit(board, x, y) {
      const m = this.metrics(board);
      let best = -1;
      let bestLayer = -1;
      for (let i = 0; i < board.n; i++) {
        if (board.has(i)) continue;
        const t = board.tiles[i];
        const [cx, cy] = this.tilePos(m, t);
        const half = m.ts / 2 + 2;
        if (Math.abs(x - cx) <= half && Math.abs(y - cy) <= half && t.l >= bestLayer) {
          best = i;
          bestLayer = t.l;
        }
      }
      return best;
    }

    traySlot(board, idx) {
      const m = this.metrics(board);
      const pad = Math.max(8, this.w * 0.035);
      const gap = 4;
      const bw = Math.max(6, (this.w - pad * 2 - gap * 6) / 7);
      const y = m.areaH + (m.trayH - bw) / 2 + 2;
      return [pad + idx * (bw + gap), y, bw];
    }

    background() {
      if (this.bg) return this.bg;
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(this.w * 0.5, this.h * 0.3, 8, this.w * 0.5, this.h * 0.55,
                                          Math.max(this.w, this.h) * 0.95);
      grad.addColorStop(0, this.theme.bg1);
      grad.addColorStop(1, this.theme.bg2);
      g.fillStyle = grad;
      g.fillRect(0, 0, this.w, this.h);
      // soft bokeh petals
      const rnd = (n) => {
        let s = n;
        return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      };
      const r = rnd(97);
      g.globalAlpha = 0.075;
      g.fillStyle = this.theme.accent;
      for (let i = 0; i < 26; i++) {
        const x = r() * this.w;
        const y = r() * this.h;
        const rad = 4 + r() * 22;
        g.beginPath();
        g.arc(x, y, rad, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      this.bg = c;
      return c;
    }

    burst(x, y, color, count, power) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (power || 90) * (0.3 + Math.random());
        this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
                              life: 1, color, size: 1.6 + Math.random() * 2.6 });
      }
    }

    celebrate() {
      this.flash = 1;
      for (let i = 0; i < 40; i++) {
        this.burst(this.w * (0.2 + Math.random() * 0.6), this.h * (0.2 + Math.random() * 0.5),
                   TYPES[i % TYPES.length].a, 3, 160);
      }
    }

    step(dt) {
      this.t += dt;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.4);
      if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt * 2.2);
      this.particles = this.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        p.life -= dt * 1.5;
        return p.life > 0;
      });
    }

    draw(board, opts) {
      const o = opts || {};
      const ctx = this.ctx;
      const th = this.theme;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake * 7, (Math.random() - 0.5) * this.shake * 7);
      ctx.clearRect(-20, -20, this.w + 40, this.h + 40);
      ctx.drawImage(this.background(), 0, 0, this.w, this.h);
      const m = this.metrics(board);

      // board felt
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      rr(ctx, m.ox - 6, m.oy - 6, m.cell * board.w + 12, m.cell * board.h + 12, 18);
      ctx.fill();
      ctx.strokeStyle = th.frame;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      const fever = o.fever;
      if (fever) {
        const g = ctx.createRadialGradient(this.w / 2, this.h * 0.4, 10, this.w / 2, this.h * 0.4, this.w * 0.9);
        g.addColorStop(0, 'rgba(255,170,90,0.16)');
        g.addColorStop(1, 'rgba(255,120,180,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, this.w, this.h);
      }

      // columns back-to-front, layers bottom-to-top
      const order = [];
      for (let i = 0; i < board.n; i++) if (!board.has(i)) order.push(i);
      order.sort((a, b) => {
        const ta = board.tiles[a];
        const tb = board.tiles[b];
        return (ta.l - tb.l) || (ta.r - tb.r) || (ta.c - tb.c);
      });
      for (const i of order) this.drawTile(ctx, board, m, i, o);

      // tray
      this.drawTray(ctx, board, o);

      // particles
      this.particles.forEach((p) => {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      if (this.flash > 0) {
        ctx.globalAlpha = this.flash * 0.3;
        const g = ctx.createRadialGradient(this.w / 2, this.h / 2, 4, this.w / 2, this.h / 2,
                                           Math.max(this.w, this.h) * 0.8);
        g.addColorStop(0, 'rgba(255,255,255,0.9)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.globalAlpha = 1;
      }
    }

    drawTile(ctx, board, m, i, o) {
      const t = board.tiles[i];
      if (!(m.ts > 4)) return;
      const [x, y] = this.tilePos(m, t);
      const s = m.ts;
      const col = TYPES[t.t % TYPES.length];
      const symbol = (t.m && !o.revealAll && !board.has(i) && board.topOf(t.c, t.r) !== i) ? -1 : t.t;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      const g = ctx.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2);
      g.addColorStop(0, col.a);
      g.addColorStop(1, col.b);
      ctx.fillStyle = g;
      rr(ctx, x - s / 2, y - s / 2, s, s, s * 0.24);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // gloss
      ctx.save();
      rr(ctx, x - s / 2, y - s / 2, s, s, s * 0.24);
      ctx.clip();
      const gg = ctx.createLinearGradient(x, y - s / 2, x, y + s * 0.1);
      gg.addColorStop(0, 'rgba(255,255,255,0.35)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(x - s / 2, y - s / 2, s, s * 0.6);
      ctx.restore();

      if (symbol < 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = `600 ${Math.round(s * 0.5)}px Fredoka, Pretendard, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x, y + s * 0.02);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        glyph(ctx, t.t, x, y, s * 0.3);
      }

      // shield
      if (t.s > 0) {
        const frozen = t.s < 3;
        ctx.fillStyle = frozen ? 'rgba(150,225,255,0.42)' : 'rgba(25,12,30,0.55)';
        rr(ctx, x - s / 2, y - s / 2, s, s, s * 0.24);
        ctx.fill();
        ctx.strokeStyle = frozen ? 'rgba(220,248,255,0.85)' : 'rgba(255,205,120,0.9)';
        ctx.lineWidth = 2;
        if (frozen) {
          ctx.beginPath();
          ctx.moveTo(x - s * 0.3, y - s * 0.34);
          ctx.lineTo(x + s * 0.08, y - s * 0.05);
          ctx.lineTo(x - s * 0.12, y + s * 0.18);
          ctx.lineTo(x + s * 0.3, y + s * 0.34);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(x, y, s * 0.3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x, y - s * 0.42);
          ctx.lineTo(x, y + s * 0.42);
          ctx.moveTo(x - s * 0.42, y);
          ctx.lineTo(x + s * 0.42, y);
          ctx.stroke();
        }
      }

      if (o.hint === i) {
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([5, 4]);
        rr(ctx, x - s / 2 - 4, y - s / 2 - 4, s + 8, s + 8, s * 0.28);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    drawTray(ctx, board, o) {
      if (this.w < 80 || this.h < 80) return;
      const m = this.metrics(board);
      const list = board.trayList();
      for (let i = 0; i < 7; i++) {
        const [x, y, w] = this.traySlot(board, i);
        ctx.save();
        ctx.fillStyle = i < list.length ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.05)';
        rr(ctx, x, y, w, w, w * 0.22);
        ctx.fill();
        ctx.strokeStyle = this.theme.trayEdge;
        ctx.lineWidth = 1;
        ctx.stroke();
        if (i < list.length) {
          const col = TYPES[list[i] % TYPES.length];
          const g = ctx.createLinearGradient(x, y, x + w, y + w);
          g.addColorStop(0, col.a);
          g.addColorStop(1, col.b);
          ctx.fillStyle = g;
          rr(ctx, x + 3, y + 3, w - 6, w - 6, w * 0.2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          glyph(ctx, list[i], x + w / 2, y + w / 2, w * 0.26);
        }
        ctx.restore();
      }
      // tray base line
      ctx.save();
      ctx.strokeStyle = this.theme.frame;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(8, m.areaH + 4);
      ctx.lineTo(this.w - 8, m.areaH + 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  global.TileRender = { Renderer, THEMES, TYPES };
})(window);
