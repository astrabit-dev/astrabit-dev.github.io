/* Arrow Dash — canvas renderer: neon blocks, launch trails, particles. */
(function (global) {
  'use strict';

  const Render = {
    canvas: null,
    ctx: null,
    w: 0, h: 0, dpr: 1,
    cell: 40, ox: 0, oy: 0,

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      return this;
    },

    reset(game) { this.game = game; this.theme = game ? game.theme : null; },

    resize() {
      if (!this.canvas) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(220, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(2.5, global.devicePixelRatio || 1);
      if (w === this.w && h === this.h && dpr === this.dpr) return;
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },

    layout(game) {
      const padX = Math.max(8, this.w * 0.03);
      const padY = Math.max(8, this.h * 0.03);
      const cell = Math.min((this.w - padX * 2) / game.cols, (this.h - padY * 2) / game.rows);
      this.cell = cell;
      this.ox = (this.w - cell * game.cols) / 2;
      this.oy = (this.h - cell * game.rows) / 2;
    },

    cellAt(game, x, y) {
      return { x: this.ox + x * this.cell, y: this.oy + y * this.cell, s: this.cell };
    },

    pointToCell(game, px, py) {
      const x = Math.floor((px - this.ox) / this.cell);
      const y = Math.floor((py - this.oy) / this.cell);
      if (x < 0 || y < 0 || x >= game.cols || y >= game.rows) return null;
      return { x: x, y: y };
    },

    roundRect(ctx, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    },

    arrow(ctx, cx, cy, s, dir, color, alpha) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dir * Math.PI / 2);
      const h = s * 0.30;          // head size
      const shaft = s * 0.13;
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.34);
      ctx.lineTo(h, -s * 0.06);
      ctx.lineTo(shaft, -s * 0.06);
      ctx.lineTo(shaft, s * 0.32);
      ctx.lineTo(-shaft, s * 0.32);
      ctx.lineTo(-shaft, -s * 0.06);
      ctx.lineTo(-h, -s * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },

    drawBlock(ctx, x, y, s, b, theme, t, opts) {
      opts = opts || {};
      const pad = s * 0.07;
      const size = s - pad * 2;
      let dx = 0, dy = 0;
      const bumpT = opts.bump;
      if (bumpT) {
        const k = Math.min(1, (t - bumpT) / 240);
        const amp = Math.sin(k * Math.PI * 3) * s * 0.09 * (1 - k);
        const d = Rules.DIRS[b.d];
        dx = -d[0] * amp; dy = -d[1] * amp;
      }
      const px = x + pad + dx;
      const py = y + pad + dy;
      const color = theme.colors[b.c % 5];
      const fever = opts.fever;

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = fever ? s * 0.5 : s * 0.22;
      const grad = ctx.createLinearGradient(px, py, px, py + size);
      grad.addColorStop(0, color);
      grad.addColorStop(1, shade(color, -0.42));
      ctx.fillStyle = grad;
      this.roundRect(ctx, px, py, size, size, size * 0.24);
      ctx.fill();
      ctx.restore();

      // inner glass
      const g2 = ctx.createLinearGradient(px, py, px, py + size * 0.6);
      g2.addColorStop(0, 'rgba(255,255,255,0.34)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2;
      this.roundRect(ctx, px + size * 0.06, py + size * 0.05, size * 0.88, size * 0.5, size * 0.2);
      ctx.fill();

      const cx = px + size / 2;
      const cy = py + size / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(6,8,26,0.55)';
      ctx.shadowBlur = size * 0.08;
      this.arrow(ctx, cx, cy + size * 0.01, size * 0.86, b.d, 'rgba(255,255,255,0.94)');
      ctx.restore();

      // gimmick overlays
      if (b.k === 'i') {
        ctx.fillStyle = 'rgba(190,235,255,0.42)';
        this.roundRect(ctx, px, py, size, size, size * 0.24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(235,250,255,0.95)';
        ctx.lineWidth = Math.max(1.4, size * 0.045);
        this.roundRect(ctx, px + size * 0.07, py + size * 0.07, size * 0.86, size * 0.86, size * 0.2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = Math.max(1, size * 0.025);
        ctx.beginPath();
        ctx.moveTo(px + size * 0.24, py + size * 0.72);
        ctx.lineTo(px + size * 0.44, py + size * 0.5);
        ctx.lineTo(px + size * 0.38, py + size * 0.32);
        ctx.stroke();
      }
      if (b.k === 'L') {
        const lc = theme.colors[b.lc % 5];
        ctx.fillStyle = 'rgba(4,6,20,0.55)';
        this.roundRect(ctx, px, py, size, size, size * 0.24);
        ctx.fill();
        const rx = px + size / 2;
        const ry = py + size * 0.55;
        ctx.strokeStyle = lc;
        ctx.lineWidth = Math.max(2, size * 0.065);
        ctx.beginPath();
        ctx.arc(rx, ry - size * 0.1, size * 0.15, Math.PI, 0);
        ctx.stroke();
        ctx.fillStyle = lc;
        this.roundRect(ctx, rx - size * 0.2, ry - size * 0.12, size * 0.4, size * 0.3, size * 0.07);
        ctx.fill();
      }
      if (b.k === 'K') {
        ctx.fillStyle = '#0b0e24';
        ctx.beginPath();
        ctx.arc(px + size * 0.79, py + size * 0.21, size * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.colors[b.c % 5];
        ctx.beginPath();
        ctx.arc(px + size * 0.79, py + size * 0.21, size * 0.085, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(px + size * 0.75, py + size * 0.27, size * 0.035, size * 0.1);
      }
      if (b.k === 'r') {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = Math.max(1.6, size * 0.05);
        ctx.beginPath();
        ctx.arc(px + size * 0.8, py + size * 0.2, size * 0.13, -0.4, Math.PI * 1.3);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(px + size * 0.8 + size * 0.1, py + size * 0.2 - size * 0.07, size * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
      if (b.k === 'B') {
        ctx.fillStyle = '#140820';
        ctx.beginPath();
        ctx.arc(px + size * 0.79, py + size * 0.21, size * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = b.n <= 3 ? '#ff5a6e' : '#ffd166';
        ctx.font = `600 ${Math.floor(size * 0.22)}px Fredoka, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.max(0, b.n)), px + size * 0.79, py + size * 0.215);
      }

      if (opts.hint) {
        const pulse = 0.55 + 0.45 * Math.sin(t / 160);
        ctx.strokeStyle = `rgba(255,240,140,${pulse})`;
        ctx.lineWidth = Math.max(2, size * 0.07);
        this.roundRect(ctx, px - size * 0.03, py - size * 0.03, size * 1.06, size * 1.06, size * 0.27);
        ctx.stroke();
      }
      ctx.restore();
    },

    draw(game, t) {
      if (!this.ctx) return;
      this.resize();
      const ctx = this.ctx;
      const theme = game.theme || this.theme || META.themes[0];
      this.theme = theme;
      this.layout(game);
      const fever = game.fever ? game.fever() : false;

      ctx.clearRect(0, 0, this.w, this.h);

      // backdrop
      const bg = ctx.createRadialGradient(this.w / 2, this.h * 0.35, 10, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.8);
      bg.addColorStop(0, theme.board);
      bg.addColorStop(1, theme.bg);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.w, this.h);

      const shake = game.fx.shake || 0;
      ctx.save();
      if (shake > 0.01) {
        ctx.translate((Math.random() - 0.5) * shake * 7, (Math.random() - 0.5) * shake * 7);
      }

      // grid cells
      for (let y = 0; y < game.rows; y++) {
        for (let x = 0; x < game.cols; x++) {
          const c = this.cellAt(game, x, y);
          ctx.fillStyle = theme.cell;
          ctx.globalAlpha = 0.78;
          this.roundRect(ctx, c.x + c.s * 0.06, c.y + c.s * 0.06, c.s * 0.88, c.s * 0.88, c.s * 0.2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // edge markers: show which borders are open lanes
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      this.roundRect(ctx, this.ox - 4, this.oy - 4, this.cell * game.cols + 8, this.cell * game.rows + 8, 18);
      ctx.stroke();

      // hint ring target
      const hintId = game.hintId;
      for (let i = 0; i < game.blocks.length; i++) {
        const b = game.blocks[i];
        const c = this.cellAt(game, b.x, b.y);
        this.drawBlock(ctx, c.x, c.y, c.s, b, theme, t, {
          bump: game.fx.bumps[b.i], fever: fever, hint: hintId === b.i
        });
      }

      // flying blocks
      for (let i = 0; i < game.fx.flying.length; i++) {
        const f = game.fx.flying[i];
        const k = Math.min(1, (t - f.t) / f.dur);
        const ease = k * k;
        const c = this.cellAt(game, f.x, f.y);
        const dist = (game.cols + game.rows + 2) * this.cell * ease;
        const px = c.x + f.dx * dist;
        const py = c.y + f.dy * dist;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = this.cell * (f.fever ? 0.6 : 0.35);
        this.roundRect(ctx, px + this.cell * 0.1, py + this.cell * 0.1, this.cell * 0.8, this.cell * 0.8, this.cell * 0.2);
        ctx.fill();
        ctx.globalAlpha = (1 - k) * 0.55;
        const fdir = f.dx === 1 ? 1 : f.dx === -1 ? 3 : f.dy === 1 ? 2 : 0;
        this.arrow(ctx, px + this.cell / 2, py + this.cell / 2, this.cell * 0.8, fdir, '#ffffff');
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      // particles
      for (let i = 0; i < game.fx.particles.length; i++) {
        const p = game.fx.particles[i];
        const age = t - p.t;
        const life = 1 - age / p.life;
        const c = this.cellAt(game, p.x, p.y);
        ctx.globalAlpha = Math.max(0, life);
        ctx.fillStyle = p.color;
        const sz = this.cell * p.size * (0.6 + life);
        this.roundRect(ctx, c.x + this.cell / 2 - sz / 2, c.y + this.cell / 2 - sz / 2, sz, sz, sz * 0.3);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // floating combo text
      for (let i = 0; i < game.fx.floaters.length; i++) {
        const f = game.fx.floaters[i];
        const k = (t - f.t) / f.dur;
        const c = this.cellAt(game, f.x, f.y);
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.fillStyle = f.color;
        ctx.font = `600 ${Math.floor(this.cell * 0.44)}px Fredoka, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(f.text, c.x + this.cell / 2, c.y + this.cell * (0.5 - k * 0.7));
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // fever vignette
      if (fever) {
        const pulse = 0.14 + 0.06 * Math.sin(t / 130);
        const v = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.25, this.w / 2, this.h / 2, this.h * 0.75);
        v.addColorStop(0, 'rgba(255,220,90,0)');
        v.addColorStop(1, `rgba(255,180,60,${pulse})`);
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, this.w, this.h);
      }
      if (game.fx.flash > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${Math.min(0.5, game.fx.flash)})`;
        ctx.fillRect(0, 0, this.w, this.h);
      }
    }
  };

  function shade(hex, amt) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r * (1 + amt))));
    g = Math.max(0, Math.min(255, Math.round(g * (1 + amt))));
    b = Math.max(0, Math.min(255, Math.round(b * (1 + amt))));
    return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
  }

  global.Render = Render;
})(window);
