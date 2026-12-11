/* Prism Tangle — canvas look: neon threads, prism nodes, sparks. */
(function (global) {
  'use strict';

  const THEMES = {
    neon: {
      bg1: '#0a0620', bg2: '#050311', slot: 'rgba(126,232,255,0.16)',
      thread: ['#38f0ff', '#8a5bff', '#ff5bd0', '#4dffb8', '#ffd45b', '#5b8dff'],
      node: '#7ef0ff', node2: '#2a1660', ring: 'rgba(190,240,255,0.9)', spark: '#ff5470',
      glow: '#66f0ff'
    },
    gold: {
      bg1: '#1a1104', bg2: '#0a0602', slot: 'rgba(255,214,120,0.16)',
      thread: ['#ffd166', '#ffb020', '#ff8f3c', '#ffe9a8', '#f7c454', '#ffdf80'],
      node: '#ffd98a', node2: '#3a2405', ring: 'rgba(255,235,190,0.95)', spark: '#ff6b3d',
      glow: '#ffcc66'
    },
    aurora: {
      bg1: '#04121a', bg2: '#02080c', slot: 'rgba(120,255,214,0.16)',
      thread: ['#4dffb8', '#38f0ff', '#9d7bff', '#7dff7d', '#b5ffe8', '#5be0ff'],
      node: '#b5ffe8', node2: '#08303a', ring: 'rgba(230,255,250,0.95)', spark: '#ff5bd0',
      glow: '#7dffd4'
    },
    sakura: {
      bg1: '#1a0614', bg2: '#0a030a', slot: 'rgba(255,160,220,0.16)',
      thread: ['#ff7bc0', '#ffa8d8', '#c86bff', '#ff5b8a', '#ffd0e8', '#a06bff'],
      node: '#ffc0e0', node2: '#33102a', ring: 'rgba(255,235,248,0.95)', spark: '#7ef0ff',
      glow: '#ff8fd0'
    },
    ice: {
      bg1: '#061225', bg2: '#02060f', slot: 'rgba(160,220,255,0.18)',
      thread: ['#9fe8ff', '#5bc8ff', '#c0d8ff', '#7effe0', '#e0f4ff', '#6b9dff'],
      node: '#cfeaff', node2: '#0a1c3a', ring: 'rgba(240,250,255,0.95)', spark: '#ff9f5b',
      glow: '#a8dcff'
    }
  };

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(2.5, global.devicePixelRatio || 1);
      this.w = 0;
      this.h = 0;
      this.pad = 34;
      this.t = 0;
      this.theme = THEMES.neon;
      this.particles = [];
      this.flash = 0;
      this.rays = [];
      this.shake = 0;
      this.resize();
    }

    setTheme(name) {
      this.theme = THEMES[name] || THEMES.neon;
      this.bg = null;
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(1, Math.round(rect.width));
      this.h = Math.max(1, Math.round(rect.height));
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.pad = Math.min(this.w, this.h) * 0.11;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.bg = null;
    }

    /* The layout spans 0..1 in both axes; the board box stretches to use the
       screen, but never more than 1.4:1 so the geometry stays readable. */
    box() {
      let sx = Math.max(1, this.w - this.pad * 2);
      let sy = Math.max(1, this.h - this.pad * 2);
      if (sy > sx * 1.4) sy = sx * 1.4;
      if (sx > sy * 1.4) sx = sy * 1.4;
      return [sx, sy, (this.w - sx) / 2, (this.h - sy) / 2];
    }

    toScreen(p) {
      const [sx, sy, ox, oy] = this.box();
      return [ox + p[0] * sx, oy + p[1] * sy];
    }

    fromScreen(x, y) {
      const [sx, sy, ox, oy] = this.box();
      return [(x - ox) / sx, (y - oy) / sy];
    }

    nodeRadius() {
      const size = Math.min(this.w, this.h) - this.pad * 2;
      return Math.max(13, size * 0.062);
    }

    background() {
      if (this.bg) return this.bg;
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.h;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(this.w * 0.5, this.h * 0.42, 10, this.w * 0.5, this.h * 0.5,
                                          Math.max(this.w, this.h) * 0.75);
      grad.addColorStop(0, this.theme.bg1);
      grad.addColorStop(1, this.theme.bg2);
      g.fillStyle = grad;
      g.fillRect(0, 0, this.w, this.h);
      // faint triangular prism lattice
      g.strokeStyle = this.theme.slot;
      g.lineWidth = 0.6;
      g.globalAlpha = 0.5;
      const step = Math.max(40, Math.min(this.w, this.h) / 7);
      for (let x = -this.h; x < this.w + this.h; x += step) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + this.h * 0.55, this.h);
        g.stroke();
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x - this.h * 0.55, this.h);
        g.stroke();
      }
      g.globalAlpha = 1;
      this.bg = c;
      return c;
    }

    burst(p, hue, count) {
      const [x, y] = this.toScreen(p);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 30 + Math.random() * 150;
        this.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1,
          color: hue, size: 1.5 + Math.random() * 2.2
        });
      }
    }

    celebrate() {
      this.flash = 1;
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        this.rays.push({ a, w: 0.02 + Math.random() * 0.05, life: 1, sp: 0.6 + Math.random() });
      }
    }

    step(dt) {
      this.t += dt;
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.6);
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
      this.particles = this.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 220 * dt;
        p.life -= dt * 1.4;
        return p.life > 0;
      });
      this.rays = this.rays.filter((r) => {
        r.life -= dt * 0.9;
        return r.life > 0;
      });
    }

    draw(board, opts) {
      const o = opts || {};
      const ctx = this.ctx;
      const th = this.theme;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.shake > 0) {
        ctx.translate((Math.random() - 0.5) * this.shake * 8, (Math.random() - 0.5) * this.shake * 8);
      }
      ctx.clearRect(-20, -20, this.w + 40, this.h + 40);
      ctx.drawImage(this.background(), 0, 0, this.w, this.h);

      const R = this.nodeRadius();

      // slots
      board.slots.forEach((p) => {
        const [x, y] = this.toScreen(p);
        ctx.beginPath();
        ctx.arc(x, y, R * 1.35, 0, Math.PI * 2);
        ctx.strokeStyle = th.slot;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      });

      const solved = board.crossings() === 0;
      const pulse = solved ? 0.6 + 0.4 * Math.sin(this.t * 4) : 0;

      // twin links
      if (o.showTwins !== false) {
        board.nodes.forEach((meta, n) => {
          if (meta.twin === null || meta.twin < n) return;
          const a = this.toScreen(board.pos(n));
          const b = this.toScreen(board.pos(meta.twin));
          ctx.save();
          ctx.beginPath();
          ctx.setLineDash([2, 6]);
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        });
      }

      // threads
      ctx.lineCap = 'round';
      board.edges.forEach((e, i) => {
        const a = this.toScreen(board.nodeSlot ? board.slots[board.state[e[0]]] : board.pos(e[0]));
        const b = this.toScreen(board.slots[board.state[e[1]]]);
        const col = th.thread[i % th.thread.length];
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = solved ? 0.95 : 0.85;
        ctx.shadowColor = col;
        ctx.shadowBlur = solved ? 16 + pulse * 14 : 10;
        ctx.lineWidth = solved ? 3.4 : 2.6;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        ctx.restore();
        if (o.trail && o.trail.length) {
          // light sweeping along the thread after an untangle
          const k = (this.t * 0.8 + i * 0.17) % 1;
          const x = a[0] + (b[0] - a[0]) * k;
          const y = a[1] + (b[1] - a[1]) * k;
          ctx.save();
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = col;
          ctx.shadowBlur = 18;
          ctx.beginPath();
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });

      // crossing sparks
      const marks = board.crossingPoints();
      marks.forEach((p) => {
        const [x, y] = this.toScreen(p);
        const s = R * 0.42 * (0.8 + 0.2 * Math.sin(this.t * 9 + x));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = th.spark;
        ctx.shadowColor = th.spark;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
        ctx.moveTo(0, -s); ctx.lineTo(0, s);
        ctx.stroke();
        ctx.restore();
      });

      // nodes
      board.nodes.forEach((meta, n) => {
        const p = board.pos(n);
        const [x, y] = this.toScreen(p);
        const dragging = o.drag && o.drag.node === n;
        const selected = o.selected === n;
        const target = o.targetSlot !== undefined && o.targetSlot === board.state[n];
        const r = R * (dragging ? 1.2 : selected ? 1.12 : 1);
        ctx.save();
        if (dragging) {
          ctx.globalAlpha = 0.9;
          this.drawNodeShape(ctx, x, y, r, meta, th, selected, pulse);
        } else {
          this.drawNodeShape(ctx, x, y, r, meta, th, selected, pulse);
        }
        if (meta.pinned) {
          // small lock
          ctx.fillStyle = 'rgba(10,6,20,0.85)';
          ctx.beginPath();
          ctx.arc(x + r * 0.66, y - r * 0.66, r * 0.34, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x + r * 0.66, y - r * 0.66 - r * 0.05, r * 0.16, Math.PI, 0);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.fillRect(x + r * 0.66 - r * 0.15, y - r * 0.66, r * 0.3, r * 0.22);
        }
        if (target) {
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, r + 7, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      });

      // particles
      this.particles.forEach((p) => {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // victory rays
      if (this.rays.length) {
        const cx = this.w / 2;
        const cy = this.h / 2;
        const len = Math.max(this.w, this.h);
        this.rays.forEach((r) => {
          ctx.save();
          ctx.globalAlpha = r.life * 0.35;
          ctx.strokeStyle = th.glow;
          ctx.lineWidth = r.w * 40;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(r.a) * len, cy + Math.sin(r.a) * len);
          ctx.stroke();
          ctx.restore();
        });
      }
      if (this.flash > 0) {
        ctx.globalAlpha = this.flash * 0.35;
        const g = ctx.createRadialGradient(this.w / 2, this.h / 2, 4, this.w / 2, this.h / 2,
                                           Math.max(this.w, this.h) * 0.7);
        g.addColorStop(0, 'rgba(255,255,255,0.9)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, this.w, this.h);
        ctx.globalAlpha = 1;
      }
      if (o.hintMove) {
        const from = this.toScreen(board.pos(o.hintMove.node));
        const to = this.toScreen(board.slots[o.hintMove.slot]);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.quadraticCurveTo((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 40, to[0], to[1]);
        ctx.stroke();
        ctx.restore();
      }
      if (draggingNone(o)) return;
    }

    drawNodeShape(ctx, x, y, r, meta, th, selected, pulse) {
      const twin = meta.twin !== null;
      ctx.save();
      ctx.shadowColor = th.glow;
      ctx.shadowBlur = selected ? 26 : 16 + pulse * 10;
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.2);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, th.node);
      g.addColorStop(1, th.node2);
      ctx.fillStyle = g;
      if (meta.pinned) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * Math.PI) / 3;
          const px = x + Math.cos(a) * r;
          const py = y + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = th.ring;
      ctx.lineWidth = selected ? 2.6 : 1.6;
      ctx.stroke();
      if (twin) {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.52, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function draggingNone(o) {
    return !o.drag && o.selected === undefined;
  }

  global.PrismRender = { Renderer, THEMES };
})(window);
