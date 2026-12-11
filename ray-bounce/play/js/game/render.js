/* Ray Bounce — canvas renderer: neon grid, mirrors, live beams, sparks. */
(function (global) {
  'use strict';

  const COLOR = { w: '#bfe9ff', c: '#41f5ff', m: '#ff6ad5' };

  const Render = {
    canvas: null,
    ctx: null,
    stage: null,
    live: null,
    theme: null,
    t0: 0,
    winPulse: 0,
    sparks: [],
    preview: null,
    previewUntil: 0,
    selected: null,
    onFrame: null,

    init(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.t0 = performance.now();
      const loop = (now) => {
        this.paint(now);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      return this;
    },

    configure(stage, live, theme) {
      this.stage = stage;
      this.live = live;
      this.theme = theme || this.theme;
      this.sparks = [];
      this.selected = null;
    },

    setPreview(segs, ms) {
      this.preview = segs;
      this.previewUntil = performance.now() + (ms || 1600);
    },

    burst(cx, cy) {
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 0.6 + Math.random() * 2.4;
        this.sparks.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 });
      }
    },

    metrics() {
      const s = this.stage ? this.stage.size : 5;
      const w = this.canvas.width / (this.canvas.dpr || 1);
      const h = this.canvas.height / (this.canvas.dpr || 1);
      const pad = 10;
      const cell = Math.floor(Math.min(w, h) - pad * 2) / s;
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

    paint(now) {
      const ctx = this.ctx;
      if (!ctx) return;
      const m = this.metrics();
      const th = this.theme || {};
      const t = (now - this.t0) / 1000;
      ctx.clearRect(0, 0, m.w, m.h);
      if (!this.stage) return;

      // board plate
      const pl = 8;
      ctx.save();
      ctx.shadowColor = th.accent || '#39e6ff';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(8,14,38,0.72)';
      this.roundRect(m.ox - pl, m.oy - pl, m.cell * m.s + pl * 2, m.cell * m.s + pl * 2, 18);
      ctx.fill();
      ctx.restore();

      for (let y = 0; y < m.s; y++) {
        for (let x = 0; x < m.s; x++) {
          const px = m.ox + x * m.cell;
          const py = m.oy + y * m.cell;
          ctx.fillStyle = th.cell || '#0d1334';
          this.roundRect(px + 2, py + 2, m.cell - 4, m.cell - 4, 8);
          ctx.fill();
          ctx.strokeStyle = 'rgba(120,200,255,0.08)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      const board = new Rules.Board(Rules.applyState(this.stage, this.live.rots, this.live.placements));
      const trace = board.trace();

      // beams
      const previewOn = this.preview && now < this.previewUntil;
      const segs = previewOn ? this.preview : trace.segs;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      segs.forEach((s) => {
        const col = COLOR[s[4]] || COLOR.w;
        const x0 = m.ox + (s[0] + 0.5) * m.cell;
        const y0 = m.oy + (s[1] + 0.5) * m.cell;
        const x1 = m.ox + (s[2] + 0.5) * m.cell;
        const y1 = m.oy + (s[3] + 0.5) * m.cell;
        ctx.strokeStyle = col;
        ctx.globalAlpha = previewOn ? 0.28 : 0.16 + 0.05 * Math.sin(t * 3);
        ctx.lineWidth = m.cell * 0.24;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.globalAlpha = previewOn ? 0.55 : 0.9;
        ctx.lineWidth = m.cell * 0.06;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      });
      // travelling pulse
      if (!previewOn) {
        segs.forEach((s, i) => {
          const k = ((t * 0.55 + i * 0.11) % 1);
          const x = m.ox + (s[0] + 0.5 + (s[2] - s[0]) * k) * m.cell;
          const y = m.oy + (s[1] + 0.5 + (s[3] - s[1]) * k) * m.cell;
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = 0.75;
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.6, m.cell * 0.045), 0, 7); ctx.fill();
        });
      }
      ctx.restore();

      // pieces
      (this.stage.pieces || []).forEach((p) => this.drawPiece(ctx, m, p, t));

      // sockets
      (this.stage.sockets || []).forEach((s) => {
        const px = m.ox + (s.x + 0.5) * m.cell;
        const py = m.oy + (s.y + 0.5) * m.cell;
        const filled = this.live.placements[s.x + ',' + s.y];
        if (filled) {
          this.drawPiece(ctx, m, { t: 'mirror', x: s.x, y: s.y, base: filled.base, fixed: false, rot: filled.rot, socket: true }, t);
        } else {
          ctx.save();
          ctx.strokeStyle = this.selected != null ? (th.accent2 || '#c56bff') : 'rgba(150,210,255,0.5)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(px, py, m.cell * 0.24, 0, 7);
          ctx.stroke();
          ctx.restore();
        }
      });

      // targets
      (this.stage.targets || []).forEach((tg) => {
        const key = tg.x + ',' + tg.y;
        const on = !!trace.lit[key];
        const px = m.ox + (tg.x + 0.5) * m.cell;
        const py = m.oy + (tg.y + 0.5) * m.cell;
        const r = m.cell * (on ? 0.26 + Math.sin(t * 4) * 0.015 : 0.22);
        const col = COLOR[tg.color] || COLOR.w;
        ctx.save();
        if (on) {
          ctx.shadowColor = col;
          ctx.shadowBlur = 22;
        }
        const grad = ctx.createLinearGradient(px - r, py - r, px + r, py + r);
        grad.addColorStop(0, on ? '#ffffff' : 'rgba(150,170,210,0.35)');
        grad.addColorStop(0.5, on ? col : 'rgba(90,110,160,0.35)');
        grad.addColorStop(1, on ? '#ffffff' : 'rgba(60,80,120,0.3)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r * 0.8, py);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r * 0.8, py);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // emitters
      (this.stage.emitters || []).forEach((e) => {
        const px = m.ox + (e.x + 0.5) * m.cell;
        const py = m.oy + (e.y + 0.5) * m.cell;
        const col = COLOR[e.color] || COLOR.w;
        const d = e.dir;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate([0, Math.PI / 2, Math.PI, -Math.PI / 2][d]);
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(m.cell * 0.26, 0);
        ctx.lineTo(-m.cell * 0.18, -m.cell * 0.22);
        ctx.lineTo(-m.cell * 0.18, m.cell * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // sparks
      this.sparks.forEach((sp) => {
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.02; sp.life -= 0.02;
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = th.accent || '#39e6ff';
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 2.2, 0, 7); ctx.fill();
        ctx.restore();
      });
      this.sparks = this.sparks.filter((s) => s.life > 0);
    },

    drawPiece(ctx, m, p, t) {
      const px = m.ox + (p.x + 0.5) * m.cell;
      const py = m.oy + (p.y + 0.5) * m.cell;
      const th = this.theme || {};
      if (p.t === 'wall') {
        ctx.save();
        ctx.fillStyle = 'rgba(30,42,80,0.95)';
        this.roundRect(px - m.cell * 0.36, py - m.cell * 0.36, m.cell * 0.72, m.cell * 0.72, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,160,240,0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (p.t === 'mirror') {
        let base = p.base || '/';
        if ((p.rot || 0) === 1) base = Rules.other(base);
        const ang = base === '/' ? -Math.PI / 4 : Math.PI / 4;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        const len = m.cell * 0.62;
        ctx.strokeStyle = p.fixed ? 'rgba(170,190,220,0.75)' : (th.accent2 || '#c56bff');
        ctx.lineWidth = m.cell * 0.1;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = p.fixed ? 4 : 12;
        ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(len / 2, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = m.cell * 0.03;
        ctx.shadowBlur = 0;
        ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(len / 2, 0); ctx.stroke();
        ctx.restore();
        if (!p.fixed) {
          ctx.save();
          ctx.strokeStyle = 'rgba(200,230,255,0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(px, py, m.cell * 0.34, 0, 7); ctx.stroke();
          ctx.restore();
        }
        return;
      }
      if (p.t === 'splitter') {
        ctx.save();
        ctx.translate(px, py);
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = m.cell * 0.09;
        ctx.shadowColor = '#ffd166';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(0, m.cell * 0.34);
        ctx.moveTo(0, 0); ctx.lineTo(m.cell * 0.32, 0);
        ctx.moveTo(0, 0); ctx.lineTo(-m.cell * 0.32, 0);
        ctx.stroke();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc(0, 0, m.cell * 0.07, 0, 7); ctx.fill();
        ctx.restore();
        return;
      }
      if (p.t === 'filter') {
        const col = COLOR[p.color] || '#9ec1ff';
        ctx.save();
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.22 + 0.06 * Math.sin(t * 2);
        this.roundRect(px - m.cell * 0.38, py - m.cell * 0.38, m.cell * 0.76, m.cell * 0.76, 8);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (p.t === 'portal') {
        ctx.save();
        for (let i = 0; i < 2; i++) {
          ctx.strokeStyle = i ? '#8d7bff' : '#c56bff';
          ctx.lineWidth = 2.5;
          ctx.globalAlpha = 0.85 - i * 0.3;
          ctx.beginPath();
          ctx.arc(px, py, m.cell * (0.2 + i * 0.1) + Math.sin(t * 3 + i) * 1.5, 0, 7);
          ctx.stroke();
        }
        ctx.restore();
      }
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
    }
  };

  global.Render = Render;
})(window);
