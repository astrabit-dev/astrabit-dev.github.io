/* Quadra — canvas renderer: grid, rocks, gems, cut areas, live drag badge, juice. */
(function (global) {
  'use strict';

  const TINTS = ['#3ee7ff', '#b07bff', '#5cff9d', '#ffd166', '#ff7ab8', '#7aa2ff'];

  const Render = {
    canvas: null,
    ctx: null,
    stage: null,
    state: null,
    theme: null,
    t0: 0,
    sparks: [],
    pulses: [],
    flashes: [],
    feverUntil: 0,
    drag: null,
    bad: {},

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.t0 = performance.now();
      const loop = (now) => { this.paint(now); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      return this;
    },

    configure(stage, state, theme) {
      this.stage = stage;
      this.state = state;
      this.theme = theme || this.theme;
      this.sparks = [];
      this.pulses = [];
      this.flashes = [];
      this.drag = null;
      this.bad = {};
    },

    metrics() {
      const s = this.stage ? this.stage.size : 5;
      const w = this.canvas.width / (this.canvas.dpr || 1);
      const h = this.canvas.height / (this.canvas.dpr || 1);
      const pad = 8;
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

    tint(i) { return TINTS[i % TINTS.length]; },

    pulse(rect, color) {
      this.pulses.push({ rect, color: color || '#3ee7ff', t0: performance.now() });
    },

    flash(color) {
      this.flashes.push({ color: color || '#e9fff2', t0: performance.now() });
    },

    burst(cx, cy, color, n) {
      for (let i = 0; i < (n || 18); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 0.5 + Math.random() * 2.4;
        this.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 1, color: color || '#3ee7ff'
        });
      }
    },

    fever(ms) {
      this.feverUntil = Math.max(this.feverUntil, performance.now() + (ms || 4000));
    },

    roundRect(x, y, w, h, r) {
      const ctx = this.ctx;
      const rr = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + w, y, x + w, y + h, rr);
      ctx.arcTo(x + w, y + h, x, y + h, rr);
      ctx.arcTo(x, y + h, x, y, rr);
      ctx.arcTo(x, y, x + w, y, rr);
      ctx.closePath();
    },

    paint(now) {
      const ctx = this.ctx;
      if (!ctx || !this.stage) return;
      const m = this.metrics();
      const th = this.theme || {};
      const t = (now - this.t0) / 1000;
      const fever = now < this.feverUntil;
      const stage = this.stage;
      const state = this.state || { rects: [] };
      const rocks = Rules.rockSet(stage);
      ctx.clearRect(0, 0, m.w, m.h);
      const boardX = m.ox, boardY = m.oy, boardW = m.cell * m.s, boardH = m.cell * m.s;

      // plate
      ctx.save();
      ctx.shadowColor = fever ? (th.accent2 || '#b07bff') : (th.accent || '#3ee7ff');
      ctx.shadowBlur = fever ? 34 : 18;
      ctx.fillStyle = 'rgba(11,12,34,0.82)';
      this.roundRect(boardX - 8, boardY - 8, boardW + 16, boardH + 16, 24);
      ctx.fill();
      ctx.restore();

      // base cells
      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          const px = boardX + x * m.cell;
          const py = boardY + y * m.cell;
          ctx.save();
          ctx.fillStyle = (x + y) % 2 ? 'rgba(126,150,255,0.10)' : 'rgba(126,150,255,0.055)';
          ctx.fillRect(px + 1, py + 1, m.cell - 2, m.cell - 2);
          ctx.restore();
        }
      }

      // grid lines
      ctx.save();
      ctx.strokeStyle = 'rgba(140,170,255,0.16)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= m.s; i++) {
        ctx.beginPath();
        ctx.moveTo(boardX + i * m.cell, boardY);
        ctx.lineTo(boardX + i * m.cell, boardY + boardH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(boardX, boardY + i * m.cell);
        ctx.lineTo(boardX + boardW, boardY + i * m.cell);
        ctx.stroke();
      }
      ctx.restore();

      // rocks
      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          if (!rocks[x + ',' + y]) continue;
          const px = boardX + x * m.cell;
          const py = boardY + y * m.cell;
          ctx.save();
          ctx.fillStyle = 'rgba(58,64,92,0.95)';
          this.roundRect(px + 2, py + 2, m.cell - 4, m.cell - 4, Math.max(4, m.cell * 0.14));
          ctx.fill();
          ctx.strokeStyle = 'rgba(170,184,230,0.28)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(200,214,255,0.30)';
          ctx.beginPath();
          ctx.moveTo(px + m.cell * 0.28, py + m.cell * 0.62);
          ctx.lineTo(px + m.cell * 0.46, py + m.cell * 0.34);
          ctx.lineTo(px + m.cell * 0.66, py + m.cell * 0.5);
          ctx.stroke();
          ctx.restore();
        }
      }

      // placed areas
      const rects = state.rects || [];
      const locked = (stage.anchors || []).length;
      rects.forEach((rect, i) => {
        const isAnchor = i < locked;
        const px = boardX + rect.x * m.cell;
        const py = boardY + rect.y * m.cell;
        const pw = rect.w * m.cell;
        const ph = rect.h * m.cell;
        const tint = isAnchor ? (th.accent || '#ffd166') : this.tint(i - locked);
        ctx.save();
        ctx.globalAlpha = isAnchor ? 0.16 : 0.22;
        ctx.fillStyle = tint;
        this.roundRect(px + 2, py + 2, pw - 4, ph - 4, Math.max(5, m.cell * 0.16));
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = this.bad[i] ? '#ff5a6e' : tint;
        ctx.globalAlpha = isAnchor ? 0.7 : 0.95;
        ctx.lineWidth = isAnchor ? 2 : 2.6;
        if (isAnchor) ctx.setLineDash([6, 4]);
        this.roundRect(px + 2.5, py + 2.5, pw - 5, ph - 5, Math.max(5, m.cell * 0.16));
        ctx.stroke();
        ctx.restore();
      });

      // gems
      for (let i = 0; i < stage.gems.length; i++) {
        const g = stage.gems[i];
        const cx = boardX + (g.x + 0.5) * m.cell;
        const cy = boardY + (g.y + 0.5) * m.cell;
        const coveredBy = rects.some((r) => g.x >= r.x && g.x < r.x + r.w && g.y >= r.y && g.y < r.y + r.h);
        this.drawGem(cx, cy, m.cell * 0.34, g, coveredBy, t, th);
      }

      // live drag preview
      if (this.drag) {
        const d = this.drag;
        const px = boardX + d.rect.x * m.cell;
        const py = boardY + d.rect.y * m.cell;
        const pw = d.rect.w * m.cell;
        const ph = d.rect.h * m.cell;
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = d.ok ? 'rgba(92,255,157,0.20)' : 'rgba(255,90,110,0.18)';
        this.roundRect(px + 1, py + 1, pw - 2, ph - 2, Math.max(4, m.cell * 0.12));
        ctx.fill();
        ctx.strokeStyle = d.ok ? '#5cff9d' : '#ff5a6e';
        ctx.lineWidth = 3;
        ctx.setLineDash([9, 5]);
        ctx.lineDashOffset = -((now / 40) % 14);
        this.roundRect(px + 1.5, py + 1.5, pw - 3, ph - 3, Math.max(4, m.cell * 0.12));
        ctx.stroke();
        ctx.restore();

        const label = d.rect.w + '×' + d.rect.h + '=' + d.area;
        ctx.save();
        ctx.font = '600 ' + Math.max(11, Math.round(m.cell * 0.24)) + 'px Fredoka, sans-serif';
        const tw = ctx.measureText(label).width + 14;
        const bh = Math.max(20, m.cell * 0.36);
        let bx = Math.min(boardX + boardW - tw - 2, px + 4);
        let by = py - bh - 4;
        if (by < boardY + 2) by = py + ph + 4;
        ctx.fillStyle = d.ok ? 'rgba(92,255,157,0.92)' : 'rgba(255,90,110,0.92)';
        this.roundRect(bx, by, tw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = '#05131a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + tw / 2, by + bh / 2 + 0.5);
        ctx.restore();
      }

      // placement pulses
      this.pulses = this.pulses.filter((p) => now - p.t0 < 700);
      this.pulses.forEach((p) => {
        const k = (now - p.t0) / 700;
        const px = boardX + p.rect.x * m.cell;
        const py = boardY + p.rect.y * m.cell;
        const pw = p.rect.w * m.cell;
        const ph = p.rect.h * m.cell;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.85 * (1 - k));
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 + 5 * (1 - k);
        const grow = k * m.cell * 0.16;
        this.roundRect(px - grow, py - grow, pw + grow * 2, ph + grow * 2, Math.max(5, m.cell * 0.16));
        ctx.stroke();
        ctx.restore();
      });

      // sparks
      this.sparks.forEach((sp) => {
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.03; sp.life -= 0.022;
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.4, 0, 7); ctx.fill();
        ctx.restore();
      });
      this.sparks = this.sparks.filter((s) => s.life > 0);

      // win flash
      this.flashes = this.flashes.filter((f) => now - f.t0 < 800);
      this.flashes.forEach((f) => {
        const k = (now - f.t0) / 800;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.3 * (1 - k));
        ctx.fillStyle = f.color;
        this.roundRect(boardX - 6, boardY - 6, boardW + 12, boardH + 12, 26);
        ctx.fill();
        ctx.restore();
      });

      if (fever) {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 8);
        ctx.strokeStyle = th.accent2 || '#b07bff';
        ctx.lineWidth = 3;
        this.roundRect(boardX - 5, boardY - 5, boardW + 10, boardH + 10, 24);
        ctx.stroke();
        ctx.restore();
      }
    },

    drawGem(cx, cy, r, gem, covered, t, th) {
      const ctx = this.ctx;
      const square = !!gem.sq;
      const pulse = covered ? 0 : 0.5 + 0.5 * Math.sin(t * 2.4 + gem.x + gem.y);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowColor = square ? '#b07bff' : (th.accent || '#3ee7ff');
      ctx.shadowBlur = covered ? 6 : 10 + 8 * pulse;
      const grad = ctx.createLinearGradient(-r, -r, r, r);
      if (square) {
        grad.addColorStop(0, '#e6d4ff');
        grad.addColorStop(0.55, '#b07bff');
        grad.addColorStop(1, '#7a44d8');
      } else {
        grad.addColorStop(0, '#d8fbff');
        grad.addColorStop(0.55, '#3ee7ff');
        grad.addColorStop(1, '#1c86c9');
      }
      ctx.fillStyle = grad;
      ctx.globalAlpha = covered ? 0.75 : 1;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.86, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.86, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(4,10,24,0.55)';
      ctx.lineWidth = Math.max(1, r * 0.09);
      ctx.stroke();
      ctx.fillStyle = square ? '#f3e8ff' : '#eafcff';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(r * 0.34, -r * 0.08);
      ctx.lineTo(0, r * 0.18);
      ctx.lineTo(-r * 0.34, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.font = '600 ' + Math.max(11, Math.round(r * 0.95)) + 'px Fredoka, Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#06101f';
      ctx.fillText(String(gem.n), 0, r * 0.06);
      ctx.restore();
    }
  };

  global.Render = Render;
})(window);
