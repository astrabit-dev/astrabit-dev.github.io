/* Halo Loop — canvas renderer: vertex lattice, glowing loop segments, clue
   badges, walls, anchors, trail, star pops, coin bursts and fever ring. */
(function (global) {
  'use strict';

  const STAR = [0, -1, 0.22, -0.28, 0.95, -0.3, 0.34, 0.12, 0.6, 0.9, 0, 0.42,
    -0.6, 0.9, -0.34, 0.12, -0.95, -0.3, -0.22, -0.28];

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
    trail: {},
    feverUntil: 0,
    hover: null,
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
      this.trail = {};
      this.hover = null;
      this.bad = {};
    },

    metrics() {
      const s = this.stage ? this.stage.size : 5;
      const w = this.canvas.width / (this.canvas.dpr || 1);
      const h = this.canvas.height / (this.canvas.dpr || 1);
      const cell = Math.floor(Math.min(w, h) / (s + 1.95));
      const ox = (w - cell * s) / 2;
      const oy = (h - cell * s) / 2;
      return { cell, ox, oy, s, w, h };
    },

    point(x, y) {
      const m = this.metrics();
      return [m.ox + x * m.cell, m.oy + y * m.cell];
    },

    /** Nearest lattice edge to a client point, or null. */
    edgeAt(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const m = this.metrics();
      const n = m.s;
      const gx = (clientX - r.left - m.ox) / m.cell;
      const gy = (clientY - r.top - m.oy) / m.cell;
      if (gx < -0.45 || gy < -0.45 || gx > n + 0.45 || gy > n + 0.45) return null;
      let best = null, bestD = 1e9;
      const hy = Math.round(gy);
      if (hy >= 0 && hy <= n) {
        const hx = Math.max(0, Math.min(n - 1, Math.floor(gx)));
        const d = Math.abs(gy - hy) + Math.max(0, Math.abs(gx - (hx + 0.5)) - 0.5);
        if (d < bestD) { bestD = d; best = { o: 'h', x: hx, y: hy }; }
      }
      const vx = Math.round(gx);
      if (vx >= 0 && vx <= n) {
        const vy = Math.max(0, Math.min(n - 1, Math.floor(gy)));
        const d = Math.abs(gx - vx) + Math.max(0, Math.abs(gy - (vy + 0.5)) - 0.5);
        if (d < bestD) { bestD = d; best = { o: 'v', x: vx, y: vy }; }
      }
      if (!best || bestD > 0.5) return null;
      return best;
    },

    resize() {
      const wrap = this.canvas.parentElement;
      const dpr = Math.min(2.5, global.devicePixelRatio || 1);
      const w = Math.max(240, wrap.clientWidth);
      const h = Math.max(240, wrap.clientHeight);
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.canvas.dpr = dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    },

    pulse(edge, color) {
      this.pulses.push({ edge, color: color || '#3ee7ff', t0: performance.now() });
    },

    flash(color) {
      this.flashes.push({ color: color || '#e9fff2', t0: performance.now() });
    },

    /** Spark and star particles from one point. */
    burst(cx, cy, color, n, star) {
      for (let i = 0; i < (n || 16); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 0.5 + Math.random() * 2.6;
        this.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4,
          life: 1, color: color || '#3ee7ff', star: !!star && i % 3 === 0,
          spin: Math.random() * 6
        });
      }
    },

    coinBurst(cx, cy, n) {
      for (let i = 0; i < (n || 10); i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const v = 1.6 + Math.random() * 2.4;
        this.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 1.2, color: '#ffd166', coin: true, spin: Math.random() * 6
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

    seg(a, b, color, width, glow, alpha) {
      const ctx = this.ctx;
      const p0 = this.point(a[0], a[1]);
      const p1 = this.point(b[0], b[1]);
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
      ctx.restore();
    },

    paint(now) {
      const ctx = this.ctx;
      if (!ctx || !this.stage) return;
      const m = this.metrics();
      const th = this.theme || {};
      const stage = this.stage;
      const state = this.state || { on: {}, cross: {} };
      const t = (now - this.t0) / 1000;
      const fever = now < this.feverUntil;
      const accent = th.accent || '#3ee7ff';
      const accent2 = th.accent2 || '#b07bff';
      ctx.clearRect(0, 0, m.w, m.h);
      if (!m.cell || m.cell < 4) return;

      const pad = m.cell * 0.62;
      const bx = m.ox - pad, by = m.oy - pad;
      const bw = m.cell * stage.size + pad * 2, bh = bw;

      // everything the board draws stays inside this rounded window
      ctx.save();
      this.roundRect(bx - m.cell * 0.22, by - m.cell * 0.22,
        bw + m.cell * 0.44, bh + m.cell * 0.44, m.cell * 0.7);
      ctx.clip();

      // plate: layered halo strokes instead of a canvas shadow, so the glow
      // can never be clipped into a hard crescent at the canvas edge
      ctx.save();
      const halo = fever ? accent2 : accent;
      ctx.strokeStyle = halo;
      ctx.globalAlpha = fever ? 0.16 : 0.10;
      ctx.lineWidth = 10;
      this.roundRect(bx, by, bw, bh, m.cell * 0.5);
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = 'rgba(10,12,32,0.85)';
      this.roundRect(bx, by, bw, bh, m.cell * 0.5);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(140,170,255,0.16)';
      ctx.lineWidth = 1.2;
      this.roundRect(bx + 1, by + 1, bw - 2, bh - 2, m.cell * 0.5);
      ctx.stroke();
      ctx.restore();

      // cells
      const cm = Rules.clueMap(stage);
      const live = Rules.counts(stage, Object.keys(state.on || {}));
      for (let y = 0; y < stage.size; y++) {
        for (let x = 0; x < stage.size; x++) {
          const p0 = this.point(x, y);
          ctx.save();
          ctx.fillStyle = (x + y) % 2 ? 'rgba(126,150,255,0.075)' : 'rgba(126,150,255,0.035)';
          this.roundRect(p0[0] + 1.5, p0[1] + 1.5, m.cell - 3, m.cell - 3, m.cell * 0.12);
          ctx.fill();
          const ck = x + ',' + y;
          if (cm[ck] !== undefined) {
            const got = live[ck] || 0;
            const want = cm[ck];
            const ok = got === want;
            const over = got > want;
            if (ok) {
              ctx.fillStyle = 'rgba(92,255,157,' + (0.10 + 0.03 * Math.sin(t * 2 + x + y)) + ')';
              this.roundRect(p0[0] + 2, p0[1] + 2, m.cell - 4, m.cell - 4, m.cell * 0.14);
              ctx.fill();
            } else if (over) {
              ctx.fillStyle = 'rgba(255,90,110,0.15)';
              this.roundRect(p0[0] + 2, p0[1] + 2, m.cell - 4, m.cell - 4, m.cell * 0.14);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }

      // faint lattice
      for (let y = 0; y <= stage.size; y++) {
        const a = this.point(0, y), b = this.point(stage.size, y);
        this.seg(a, b, 'rgba(140,170,255,0.10)', 1);
      }
      for (let x = 0; x <= stage.size; x++) {
        const a = this.point(x, 0), b = this.point(x, stage.size);
        this.seg(a, b, 'rgba(140,170,255,0.10)', 1);
      }

      // walls
      (stage.walls || []).forEach((w) => {
        const vs = Rules.edgeVertices(Rules.ekey(w));
        this.seg(vs[0], vs[1], 'rgba(96,106,142,0.95)', Math.max(5, m.cell * 0.17));
        this.seg(vs[0], vs[1], 'rgba(196,208,255,0.42)', Math.max(1.5, m.cell * 0.05));
      });

      // anchors
      (stage.anchors || []).forEach((a) => {
        const vs = Rules.edgeVertices(Rules.ekey(a));
        this.seg(vs[0], vs[1], '#ffd166', Math.max(4, m.cell * 0.12), 14, 0.9);
      });

      // cross marks
      for (const k in (state.cross || {})) {
        if (!state.cross[k]) continue;
        const vs = Rules.edgeVertices(k);
        const c = this.point((vs[0][0] + vs[1][0]) / 2, (vs[0][1] + vs[1][1]) / 2);
        const r = m.cell * 0.15;
        ctx.save();
        ctx.strokeStyle = 'rgba(150,168,220,0.62)';
        ctx.lineWidth = Math.max(1.6, m.cell * 0.045);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c[0] - r, c[1] - r); ctx.lineTo(c[0] + r, c[1] + r);
        ctx.moveTo(c[0] + r, c[1] - r); ctx.lineTo(c[0] - r, c[1] + r);
        ctx.stroke();
        ctx.restore();
      }

      // loop edges
      const bad = this.bad || {};
      for (const k in (state.on || {})) {
        if (!state.on[k]) continue;
        const e = Rules.parse(k);
        const vs = Rules.edgeVertices(k);
        const isBad = !!bad[k];
        const born = this.trail[k] || 0;
        const age = now - born;
        const fresh = age < 900 ? 1 - age / 900 : 0;
        const color = isBad ? '#ff5a6e' : (fresh > 0 ? '#ffffff' : accent);
        this.seg(vs[0], vs[1], color, Math.max(4, m.cell * (0.12 + 0.05 * fresh)),
          10 + 22 * fresh, isBad ? 0.85 + 0.15 * Math.sin(t * 14) : 1);
        if (isBad) {
          this.seg(vs[0], vs[1], '#ff5a6e', Math.max(2, m.cell * 0.05), 6, 0.5);
        }
        this.dot(vs[0], accent, m.cell * 0.05);
        this.dot(vs[1], accent, m.cell * 0.05);
      }

      // hovered / drag edge preview
      if (this.hover) {
        const k = Rules.ekey(this.hover);
        if (!state.on[k] && !state.cross[k]) {
          const vs = Rules.edgeVertices(k);
          this.seg(vs[0], vs[1], accent2, Math.max(3, m.cell * 0.085), 12, 0.55 + 0.25 * Math.sin(t * 9));
        }
      }

      // clue badges
      Object.keys(cm).forEach((ck) => {
        const p = ck.split(',');
        const x = Number(p[0]), y = Number(p[1]);
        const want = cm[ck];
        const got = live[ck] || 0;
        const c = this.point(x + 0.5, y + 0.5);
        const r = m.cell * (want === 0 ? 0.24 : 0.27);
        const ok = got === want;
        const over = got > want;
        ctx.save();
        const bg = ok ? 'rgba(92,255,157,0.18)' : (over ? 'rgba(255,90,110,0.22)' : 'rgba(10,16,40,0.55)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(c[0], c[1], r, 0, 7);
        ctx.fill();
        ctx.lineWidth = Math.max(1.2, m.cell * 0.03);
        ctx.strokeStyle = ok ? '#5cff9d' : (over ? '#ff5a6e' : 'rgba(150,175,255,0.4)');
        if (ok) { ctx.shadowColor = '#5cff9d'; ctx.shadowBlur = 12 + 4 * Math.sin(t * 3 + x); }
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = ok ? '#d8ffe9' : (over ? '#ffd7dd' : '#dfe8ff');
        ctx.font = '600 ' + Math.max(11, Math.round(m.cell * (want === 0 ? 0.30 : 0.34))) + 'px Fredoka, Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(want), c[0], c[1] + 0.5);
        ctx.restore();
      });

      // placement pulses
      this.pulses = this.pulses.filter((p) => now - p.t0 < 650);
      this.pulses.forEach((p) => {
        const k = 1 - (now - p.t0) / 650;
        const vs = Rules.edgeVertices(Rules.ekey(p.edge));
        const a = this.point(vs[0][0], vs[0][1]);
        const b = this.point(vs[1][0], vs[1][1]);
        ctx.save();
        ctx.globalAlpha = 0.9 * k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 + 9 * k;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        ctx.restore();
      });

      // sparks, stars, coins
      this.sparks.forEach((sp) => {
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += sp.coin ? 0.16 : 0.04; sp.life -= 0.02; sp.spin += 0.1;
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 10;
        ctx.translate(sp.x, sp.y);
        if (sp.star) {
          ctx.rotate(sp.spin);
          ctx.scale(4.6, 4.6);
          ctx.beginPath();
          ctx.moveTo(STAR[0], STAR[1]);
          for (let i = 2; i < STAR.length; i += 2) ctx.lineTo(STAR[i], STAR[i + 1]);
          ctx.closePath();
          ctx.fill();
        } else if (sp.coin) {
          ctx.beginPath();
          ctx.ellipse(0, 0, 3.6, 3.6, 0, 0, 7);
          ctx.fill();
          ctx.fillStyle = '#8a5b00';
          ctx.font = '600 5px Fredoka, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('₩', 0, 0.5);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, 2.2, 0, 7);
          ctx.fill();
        }
        ctx.restore();
      });
      this.sparks = this.sparks.filter((s) => s.life > 0);

      // win flash
      this.flashes = this.flashes.filter((f) => now - f.t0 < 850);
      this.flashes.forEach((f) => {
        const k = (now - f.t0) / 850;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.28 * (1 - k));
        ctx.fillStyle = f.color;
        this.roundRect(bx - 4, by - 4, bw + 8, bh + 8, m.cell * 0.5);
        ctx.fill();
        ctx.restore();
      });

      if (fever) {
        ctx.save();
        ctx.globalAlpha = 0.4 + 0.22 * Math.sin(t * 9);
        ctx.strokeStyle = accent2;
        ctx.lineWidth = 3;
        this.roundRect(bx - 3, by - 3, bw + 6, bh + 6, m.cell * 0.5);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    },

    dot(p, color, r) {
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r, 0, 7);
      ctx.fill();
      ctx.restore();
    }
  };

  global.Render = Render;
})(window);
