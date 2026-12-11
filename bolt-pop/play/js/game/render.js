/* Bolt Pop: Screw Jam — canvas renderer: boxes, plates, screws, FX. */
(function (global) {
  'use strict';

  const COLORS = global.BoltRules ? BoltRules.COLORS : ['#ff5c8a', '#38f0ff', '#ffd166'];

  const THEMES = {
    neon: { bg: ['#080a1c', '#12143a'], plate: 'rgba(74,124,255,0.26)', edge: 'rgba(140,200,255,0.75)', ink: '#eef4ff', accent: '#38f0ff', spec: '#8be9ff' },
    gold: { bg: ['#150f06', '#2a1c09'], plate: 'rgba(255,196,80,0.22)', edge: 'rgba(255,214,120,0.8)', ink: '#fff6e2', accent: '#ffd166', spec: '#ffe9a8' },
    aurora: { bg: ['#04120f', '#0a2430'], plate: 'rgba(70,255,190,0.2)', edge: 'rgba(120,255,214,0.8)', ink: '#e8fff8', accent: '#4dffb8', spec: '#a6ffe0' },
    sakura: { bg: ['#160612', '#2a0b22'], plate: 'rgba(255,123,192,0.22)', edge: 'rgba(255,170,214,0.85)', ink: '#fff0f8', accent: '#ff7bc0', spec: '#ffc2e2' },
    ice: { bg: ['#061018', '#0d2536'], plate: 'rgba(160,232,255,0.2)', edge: 'rgba(190,244,255,0.85)', ink: '#eefaff', accent: '#9fe8ff', spec: '#dff8ff' }
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.W = 360;
      this.H = 640;
      this.dpr = 1;
      this.themeName = 'neon';
      this.theme = THEMES.neon;
      this.particles = [];
      this.flights = [];
      this.falls = [];
      this.pops = [];
      this.shake = 0;
      this.time = 0;
      this.celebrateT = 0;
      this.resize();
    }

    setTheme(name) {
      this.themeName = name;
      this.theme = THEMES[name] || THEMES.neon;
    }

    resize() {
      const host = this.canvas.parentElement || this.canvas;
      const rect = host.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || 360));
      const h = Math.max(360, Math.round(rect.height || 620));
      this.dpr = Math.min(3, global.devicePixelRatio || 1);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.W = w;
      this.H = h;
      this.layout();
      return this;
    }

    layout() {
      const W = this.W;
      const H = this.H;
      const pad = 8;
      const boxH = Math.min(86, Math.max(64, H * 0.11));
      this.boxes = { x: pad, y: pad + 4, w: W - pad * 2, h: boxH };
      const holdH = Math.min(58, Math.max(44, H * 0.075));
      this.hold = { x: pad, y: H - holdH - pad, w: W - pad * 2, h: holdH };
      const top = this.boxes.y + this.boxes.h + 10;
      const bottom = this.hold.y - 8;
      const availH = Math.max(160, bottom - top);
      const availW = W - pad * 2;
      /* keep the play field close to square so plates read as a stack */
      const bh = Math.min(availH, availW * 1.02);
      this.board = { x: pad, y: top + (availH - bh) / 2, w: availW, h: bh };
      this.boltR = Math.max(8, Math.min(17, this.board.w * 0.043));
      return this;
    }

    /* board space (0..1) -> canvas px */
    toScreen(p) {
      return [this.board.x + p[0] * this.board.w, this.board.y + p[1] * this.board.h];
    }

    fromScreen(x, y) {
      return [(x - this.board.x) / this.board.w, (y - this.board.y) / this.board.h];
    }

    boxRect(k) {
      const b = this.boxes;
      const gap = 6;
      const w = (b.w - gap * 2) / 3;
      return { x: b.x + k * (w + gap), y: b.y, w, h: b.h };
    }

    holdRect(k, cap) {
      const h = this.hold;
      const n = cap || 5;
      const gap = 5;
      const w = (h.w - gap * (n - 1)) / n;
      return { x: h.x + k * (w + gap), y: h.y, w, h: h.h };
    }

    /* ---------------------------------------------------------- effects --- */
    burst(x, y, color, n) {
      for (let i = 0; i < (n || 10); i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 40 + Math.random() * 190;
        this.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: 0.5 + Math.random() * 0.5, t: 0, color, r: 1.4 + Math.random() * 2.6
        });
      }
    }

    popBoard(x, y, color) {
      this.burst(x, y, color, 12);
    }

    celebrate() {
      this.celebrateT = 1.6;
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 120 + Math.random() * 320;
        this.particles.push({
          x: this.W / 2, y: this.H * 0.45,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0.9 + Math.random() * 0.9, t: 0, color: COLORS[i % COLORS.length],
          r: 2 + Math.random() * 3
        });
      }
    }

    /* ------------------------------------------------------------- step --- */
    step(dt) {
      this.time += dt;
      this.shake = Math.max(0, this.shake - dt * 3.4);
      this.celebrateT = Math.max(0, this.celebrateT - dt);
      const P = this.particles;
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        p.t += dt;
        p.vy += 520 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.985;
        if (p.t > p.life) P.splice(i, 1);
      }
      const F = this.flights;
      for (let i = F.length - 1; i >= 0; i--) {
        const f = F[i];
        f.t += dt / (f.dur || 0.26);
        if (f.t >= 1) F.splice(i, 1);
      }
      const D = this.falls;
      for (let i = D.length - 1; i >= 0; i--) {
        const f = D[i];
        f.t += dt;
        if (f.t > 1.1) D.splice(i, 1);
      }
    }

    /* ------------------------------------------------------------- draw --- */
    draw(board, opts) {
      const ctx = this.ctx;
      const o = opts || {};
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      this.drawBackground();
      if (!board) return;
      this.drawBoxes(board, o);
      this.drawBoard(board, o);
      this.drawHolding(board, o);
      this.drawParticles();
      if (this.celebrateT > 0) this.drawCelebration();
      if (this.shake > 0) {
        /* already shaken via translate next frame; visual nudge */
        ctx.save();
        ctx.globalAlpha = 0;
      }
    }

    drawBackground() {
      const ctx = this.ctx;
      const g = ctx.createLinearGradient(0, 0, this.W, this.H);
      g.addColorStop(0, this.theme.bg[0]);
      g.addColorStop(1, this.theme.bg[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);
      const t = this.theme;
      ctx.save();
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < 3; i++) {
        const y = ((this.time * 12 + i * 210) % (this.H + 200)) - 100;
        const rg = ctx.createRadialGradient(this.W * (0.25 + i * 0.3), y, 4, this.W * (0.25 + i * 0.3), y, 160);
        rg.addColorStop(0, i === 1 ? t.accent : COLORS[i % COLORS.length]);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, y - 170, this.W, 340);
      }
      ctx.restore();
    }

    drawBoxes(board, o) {
      const ctx = this.ctx;
      for (let k = 0; k < 3; k++) {
        const r = this.boxRect(k);
        const s = board.slots[k];
        ctx.save();
        roundRect(ctx, r.x, r.y, r.w, r.h, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = s ? COLORS[s.c] : 'rgba(255,255,255,0.14)';
        ctx.globalAlpha = s ? 0.85 : 0.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
        if (s) {
          const rg = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
          rg.addColorStop(0, COLORS[s.c] + '55');
          rg.addColorStop(1, COLORS[s.c] + '11');
          ctx.fillStyle = rg;
          ctx.fill();
          /* three screw sockets */
          for (let i = 0; i < 3; i++) {
            const cx = r.x + r.w * (0.24 + i * 0.26);
            const cy = r.y + r.h * (i === 0 ? 0.34 : 0.68);
            const filled = i < s.fill;
            ctx.beginPath();
            ctx.arc(cx, cy, Math.min(9, r.w * 0.1), 0, Math.PI * 2);
            ctx.fillStyle = filled ? COLORS[s.c] : 'rgba(255,255,255,0.1)';
            ctx.fill();
            if (filled) {
              ctx.beginPath();
              ctx.arc(cx, cy, Math.min(9, r.w * 0.1) * 0.42, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(10,12,26,0.55)';
              ctx.fill();
            }
          }
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.font = '11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('—', r.x + r.w / 2, r.y + r.h / 2 + 4);
        }
        ctx.restore();
      }
    }

    drawBoard(board, o) {
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(this.board.x - 2, this.board.y - 2, this.board.w + 4, this.board.h + 4);
      ctx.clip();
      const hint = o.hintBolt;

      /* plates: deep first */
      board.plates.forEach((p) => {
        if (!board.plateAlive(p.z)) return;
        const [x, y] = this.toScreen([p.x, p.y]);
        const w = p.w * this.board.w;
        const h = p.h * this.board.h;
        const fall = this.falls.find((f) => f.z === p.z);
        ctx.save();
        if (fall) {
          const t = Math.min(1, fall.t / 0.9);
          ctx.globalAlpha = 1 - t;
          ctx.translate(0, t * t * 260);
          ctx.rotate(t * 0.12 * (p.z % 2 ? 1 : -1));
        }
        const depth = 0.5 + (p.z / Math.max(1, board.plates.length)) * 0.5;
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
        roundRect(ctx, x, y, w, h, Math.min(18, w * 0.1));
        const rg = ctx.createLinearGradient(x, y, x + w, y + h);
        const th = this.theme;
        rg.addColorStop(0, th.plate);
        rg.addColorStop(1, 'rgba(20,30,70,0.20)');
        ctx.fillStyle = rg;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = 'rgba(255,255,255,' + (0.015 + (p.z % 3) * 0.012) + ')';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.globalAlpha *= 0.55 + depth * 0.35;
        ctx.strokeStyle = th.edge;
        ctx.stroke();
        ctx.globalAlpha = 1;
        /* glass highlight */
        ctx.beginPath();
        roundRect(ctx, x + 3, y + 3, w - 6, h * 0.42, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fill();
        /* corner bolts */
        [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]].forEach((c) => {
          ctx.beginPath();
          ctx.arc(c[0], c[1], 1.8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.fill();
        });
        ctx.restore();
      });

      /* bolts */
      board.bolts.forEach((b) => {
        if (b.removed) return;
        const [x, y] = this.toScreen([b.x, b.y]);
        const blocked = !board.clickable(b);
        const fly = this.flights.find((f) => f.id === b.id);
        if (fly) {
          const t = Math.min(1, fly.t);
          const px = fly.from[0] + (fly.to[0] - fly.from[0]) * t;
          const py = fly.from[1] + (fly.to[1] - fly.from[1]) * t - Math.sin(t * Math.PI) * 26;
          this.drawBolt(px, py, COLORS[b.c], b, blocked, 1 - t * 0.35, false);
          return;
        }
        let alpha = blocked ? 0.5 : 1;
        this.drawBolt(x, y, COLORS[b.c], b, blocked, alpha, hint === b.id);
      });
      ctx.restore();
    }

    drawBolt(x, y, color, b, blocked, alpha, hint) {
      const ctx = this.ctx;
      const r = this.boltR * (hint ? 1.22 : 1) * (blocked ? 0.94 : 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (!blocked) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
      }
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.25, color);
      g.addColorStop(1, '#0b0d1c');
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.stroke();
      /* screw slot */
      ctx.beginPath();
      ctx.moveTo(x - r * 0.45, y);
      ctx.lineTo(x + r * 0.45, y);
      ctx.lineWidth = Math.max(1.6, r * 0.22);
      ctx.strokeStyle = 'rgba(8,10,24,0.72)';
      ctx.stroke();
      if (b.mystery && blocked) {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.78, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(12,16,38,0.86)';
        ctx.fill();
        ctx.fillStyle = '#eef4ff';
        ctx.font = `700 ${Math.round(r * 1.1)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', x, y + 0.5);
      }
      if (b.ice > 0) {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.02, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(180,235,255,0.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(240,255,255,0.9)';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 3; i++) {
          const a = i * 2.1 + 0.4;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3);
          ctx.lineTo(x + Math.cos(a + 2.4) * r * 0.95, y + Math.sin(a + 2.4) * r * 0.95);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawHolding(board, o) {
      const ctx = this.ctx;
      const cap = board.cap;
      for (let k = 0; k < cap; k++) {
        const r = this.holdRect(k, cap);
        const h = board.holding[k];
        ctx.save();
        roundRect(ctx, r.x, r.y, r.w, r.h, 10);
        ctx.fillStyle = h ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)';
        ctx.fill();
        ctx.strokeStyle = h ? COLORS[h.c] : 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        if (h) {
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          const g = ctx.createRadialGradient(cx - 4, cy - 5, 1, cx, cy, r.h * 0.36);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.3, COLORS[h.c]);
          g.addColorStop(1, '#0b0d1c');
          ctx.beginPath();
          ctx.arc(cx, cy, r.h * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = g;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.beginPath();
          ctx.moveTo(r.x + r.w * 0.35, r.y + r.h / 2);
          ctx.lineTo(r.x + r.w * 0.65, r.y + r.h / 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawParticles() {
      const ctx = this.ctx;
      this.particles.forEach((p) => {
        const a = 1 - p.t / p.life;
        ctx.globalAlpha = Math.max(0, a) * 0.9;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.7), 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    drawCelebration() {
      const ctx = this.ctx;
      const t = 1 - this.celebrateT / 1.6;
      ctx.save();
      ctx.globalAlpha = Math.sin(Math.min(1, t) * Math.PI) * 0.5;
      const g = ctx.createRadialGradient(this.W / 2, this.H * 0.45, 10, this.W / 2, this.H * 0.45, this.W * 0.8);
      g.addColorStop(0, this.theme.accent);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.restore();
    }

    /* called by Game when a bolt goes to a box: animate the flight */
    fly(bolt, from, to) {
      this.flights.push({ id: bolt.id, from, to, t: 0, dur: 0.24 });
      return this;
    }

    fallPlate(z) {
      this.falls.push({ z, t: 0 });
      return this;
    }
  }

  global.BoltRender = { Renderer, THEMES, COLORS, roundRect };
})(window);
