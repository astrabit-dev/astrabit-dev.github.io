/* Crown Grid — canvas renderer: colour regions, stone seals, crowns, X marks, juice. */
(function (global) {
  'use strict';

  const Render = {
    canvas: null,
    ctx: null,
    stage: null,
    marks: null,
    theme: null,
    t0: 0,
    sparks: [],
    pulses: [],
    flashes: [],
    hover: null,
    feverUntil: 0,
    shake: 0,

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.t0 = performance.now();
      const loop = (now) => { this.paint(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      return this;
    },

    configure(stage, marks, theme) {
      this.stage = stage;
      this.marks = marks;
      this.theme = theme || this.theme;
      this.sparks = [];
      this.pulses = [];
      this.flashes = [];
    },

    metrics() {
      const s = this.stage ? this.stage.size : 5;
      const w = this.canvas.width / (this.canvas.dpr || 1);
      const h = this.canvas.height / (this.canvas.dpr || 1);
      const pad = 6;
      const cell = Math.floor((Math.min(w, h) - pad * 2) / s);
      const ox = (w - cell * s) / 2;
      const oy = (h - cell * s) / 2;
      return { cell, ox, oy, s, w, h };
    },

    cellAt(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const m = this.metrics();
      const x = (clientX - r.left) - m.ox;
      const y = (clientY - r.top) - m.oy;
      const cx = Math.floor(x / m.cell);
      const cy = Math.floor(y / m.cell);
      if (cx < 0 || cy < 0 || cx >= m.s || cy >= m.s) return null;
      return { x: cx, y: cy };
    },

    resize() {
      const wrap = this.canvas.parentElement;
      const dpr = Math.min(2.5, global.devicePixelRatio || 1);
      const size = Math.min(wrap.clientWidth, Math.max(240, wrap.clientHeight));
      this.canvas.width = Math.floor(size * dpr);
      this.canvas.height = Math.floor(size * dpr);
      this.canvas.style.width = size + 'px';
      this.canvas.style.height = size + 'px';
      this.canvas.dpr = dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },

    pulse(x, y, color) {
      this.pulses.push({ x, y, color: color || '#ffd166', t0: performance.now() });
    },

    flash(kind, index) {
      this.flashes.push({ kind, index, t0: performance.now() });
    },

    burst(cx, cy, color, n) {
      for (let i = 0; i < (n || 18); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 0.5 + Math.random() * 2.2;
        this.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 1, color: color || this.theme.accent
        });
      }
    },

    fever(ms) {
      this.feverUntil = Math.max(this.feverUntil, performance.now() + (ms || 4000));
    },

    roundRect(x, y, w, h, r) {
      const ctx = this.ctx;
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },

    regionColor(reg) {
      const pal = (this.theme && this.theme.palette) || ['#20305c'];
      return pal[reg % pal.length];
    },

    paint(now) {
      const ctx = this.ctx;
      if (!ctx || !this.stage) return;
      const m = this.metrics();
      const th = this.theme || {};
      const t = (now - this.t0) / 1000;
      const fever = now < this.feverUntil;
      ctx.clearRect(0, 0, m.w, m.h);

      // plate
      ctx.save();
      ctx.shadowColor = fever ? '#ffd166' : (th.accent || '#ffd166');
      ctx.shadowBlur = fever ? 30 : 16;
      ctx.fillStyle = 'rgba(10,9,28,0.78)';
      this.roundRect(m.ox - 6, m.oy - 6, m.cell * m.s + 12, m.cell * m.s + 12, 20);
      ctx.fill();
      ctx.restore();

      const stage = this.stage;
      const stones = Rules.stoneSet(stage);
      const bad = Rules.conflicts(stage, Rules.crownsOf(this.marks || {}));

      // cells
      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          const px = m.ox + x * m.cell;
          const py = m.oy + y * m.cell;
          const reg = stage.regions[y][x];
          ctx.save();
          ctx.fillStyle = this.regionColor(reg);
          ctx.globalAlpha = (x + y) % 2 ? 0.92 : 0.78;
          this.roundRect(px + 1.5, py + 1.5, m.cell - 3, m.cell - 3, Math.max(4, m.cell * 0.11));
          ctx.fill();
          ctx.restore();
        }
      }

      // region borders
      ctx.save();
      ctx.strokeStyle = 'rgba(8,10,26,0.55)';
      ctx.lineWidth = Math.max(1.5, m.cell * 0.05);
      ctx.lineCap = 'round';
      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          const reg = stage.regions[y][x];
          const px = m.ox + x * m.cell;
          const py = m.oy + y * m.cell;
          if (y === 0 || stage.regions[y - 1][x] !== reg) {
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + m.cell, py); ctx.stroke();
          }
          if (x === 0 || stage.regions[y][x - 1] !== reg) {
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + m.cell); ctx.stroke();
          }
        }
      }
      ctx.restore();

      // completion flashes
      this.flashes = this.flashes.filter((f) => now - f.t0 < 700);
      this.flashes.forEach((f) => {
        const k = (now - f.t0) / 700;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.34 * (1 - k));
        ctx.fillStyle = '#ffe9a8';
        if (f.kind === 'row') ctx.fillRect(m.ox, m.oy + f.index * m.cell, m.cell * m.s, m.cell);
        else if (f.kind === 'col') ctx.fillRect(m.ox + f.index * m.cell, m.oy, m.cell, m.cell * m.s);
        else {
          for (let y = 0; y < m.s; y++) {
            for (let x = 0; x < m.s; x++) {
              if (stage.regions[y][x] === f.index) {
                ctx.fillRect(m.ox + x * m.cell, m.oy + y * m.cell, m.cell, m.cell);
              }
            }
          }
        }
        ctx.restore();
      });

      // stones
      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          if (!stones[x + ',' + y]) continue;
          const px = m.ox + (x + 0.5) * m.cell;
          const py = m.oy + (y + 0.5) * m.cell;
          const r = m.cell * 0.31;
          ctx.save();
          ctx.fillStyle = 'rgba(120,128,150,0.9)';
          ctx.beginPath();
          ctx.moveTo(px - r, py + r * 0.7);
          ctx.lineTo(px - r * 0.8, py - r * 0.5);
          ctx.lineTo(px - r * 0.1, py - r);
          ctx.lineTo(px + r * 0.85, py - r * 0.4);
          ctx.lineTo(px + r, py + r * 0.75);
          ctx.lineTo(px, py + r);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(210,218,240,0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(40,44,60,0.65)';
          ctx.beginPath();
          ctx.moveTo(px - r * 0.5, py - r * 0.4);
          ctx.lineTo(px + r * 0.1, py + r * 0.1);
          ctx.lineTo(px - r * 0.2, py + r * 0.7);
          ctx.stroke();
          ctx.restore();
        }
      }

      // marks
      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          const v = (this.marks || {})[x + ',' + y] || 0;
          const px = m.ox + (x + 0.5) * m.cell;
          const py = m.oy + (y + 0.5) * m.cell;
          if (v === 1) {
            const r = m.cell * 0.2;
            ctx.save();
            ctx.strokeStyle = 'rgba(220,232,255,0.55)';
            ctx.lineWidth = Math.max(1.6, m.cell * 0.055);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r);
            ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r);
            ctx.stroke();
            ctx.restore();
          } else if (v === 2) {
            const locked = (stage.locked || []).some((c) => c.x === x && c.y === y);
            const danger = !!bad[x + ',' + y];
            this.drawCrown(ctx, px, py, m.cell * 0.34, locked, danger, t);
          }
        }
      }

      // placement ripples
      this.pulses = this.pulses.filter((p) => now - p.t0 < 650);
      this.pulses.forEach((p) => {
        const k = (now - p.t0) / 650;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.8 * (1 - k));
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(m.ox + (p.x + 0.5) * m.cell, m.oy + (p.y + 0.5) * m.cell,
          m.cell * (0.2 + k * 0.6), 0, 7);
        ctx.stroke();
        ctx.restore();
      });

      // sparks
      this.sparks.forEach((sp) => {
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.03; sp.life -= 0.022;
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.3, 0, 7); ctx.fill();
        ctx.restore();
      });
      this.sparks = this.sparks.filter((s) => s.life > 0);

      // fever glow on the frame
      if (fever) {
        ctx.save();
        ctx.globalAlpha = 0.3 + 0.18 * Math.sin(t * 8);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 3;
        this.roundRect(m.ox - 4, m.oy - 4, m.cell * m.s + 8, m.cell * m.s + 8, 18);
        ctx.stroke();
        ctx.restore();
      }
    },

    drawCrown(ctx, px, py, r, locked, danger, t) {
      const th = this.theme || {};
      ctx.save();
      const grad = ctx.createLinearGradient(px - r, py - r, px + r, py + r);
      if (danger) {
        grad.addColorStop(0, '#ffb2b2');
        grad.addColorStop(1, '#ff4d5e');
      } else if (locked) {
        grad.addColorStop(0, '#dfe7ff');
        grad.addColorStop(1, '#8fa4d8');
      } else {
        grad.addColorStop(0, '#fff3bf');
        grad.addColorStop(0.5, '#ffd166');
        grad.addColorStop(1, '#e0a000');
      }
      ctx.shadowColor = danger ? '#ff4d5e' : (th.accent2 || '#ffd166');
      ctx.shadowBlur = locked ? 8 : 16;
      ctx.fillStyle = grad;
      const w = r * 1.9;
      const h = r * 1.5;
      ctx.beginPath();
      ctx.moveTo(px - w / 2, py + h / 2);
      ctx.lineTo(px - w / 2, py - h * 0.12);
      ctx.lineTo(px - w * 0.22, py + h * 0.1);
      ctx.lineTo(px, py - h * 0.55);
      ctx.lineTo(px + w * 0.22, py + h * 0.1);
      ctx.lineTo(px + w / 2, py - h * 0.12);
      ctx.lineTo(px + w / 2, py + h / 2);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(60,40,0,0.45)';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.stroke();
      // jewels on the points
      ctx.fillStyle = danger ? '#fff' : 'rgba(255,255,255,0.9)';
      [[-w / 2, py - h * 0.12], [0, py - h * 0.55], [w / 2, py - h * 0.12]].forEach((p) => {
        ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1.4, r * 0.11), 0, 7); ctx.fill();
      });
      // base band
      ctx.fillStyle = 'rgba(60,40,0,0.35)';
      ctx.fillRect(px - w / 2, py + h * 0.34, w, h * 0.16);
      if (locked) {
        ctx.strokeStyle = 'rgba(190,200,230,0.85)';
        ctx.lineWidth = Math.max(1.2, r * 0.1);
        ctx.beginPath();
        ctx.arc(px, py + h * 0.02, r * 0.75, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  global.Render = Render;
})(window);
