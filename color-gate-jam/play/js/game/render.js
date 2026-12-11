/* Canvas board renderer: blocks, gates, ice, links, particles, juice. */
(function (global) {
  'use strict';

  const THEME_CANVAS = {
    neon: { board: '#0e1830', boardEdge: 'rgba(120,170,255,0.18)', cell: '#14203a', cellEdge: 'rgba(120,170,255,0.06)', wall: '#33405c', wallTop: '#465572', text: '#e2e8f0' },
    wood: { board: '#4a3221', boardEdge: 'rgba(255,214,160,0.20)', cell: '#5a3c27', cellEdge: 'rgba(255,214,160,0.06)', wall: '#6b5442', wallTop: '#82684f', text: '#fff4e6' },
    pastel: { board: '#ffe8f2', boardEdge: 'rgba(190,120,170,0.25)', cell: '#ffdcec', cellEdge: 'rgba(190,120,170,0.10)', wall: '#c9b6d8', wallTop: '#dcc9ea', text: '#3b2a4a' }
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

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.level = null;
    this.dpr = 1;
    this.width = 0;
    this.height = 0;
    this.cell = 40;
    this.ox = 0;
    this.oy = 0;
    this.gate = 14;
    this.particles = [];
    this.ripples = [];
    this.texts = [];
    this.shakeUntil = 0;
    this.shakeAmount = 0;
    this.theme = 'neon';
    this.lastT = 0;
  }

  Renderer.prototype.setTheme = function (id) {
    this.theme = THEME_CANVAS[id] ? id : 'neon';
  };

  Renderer.prototype.setLevel = function (level) {
    this.level = level;
    this.particles.length = 0;
    this.ripples.length = 0;
    this.texts.length = 0;
    this.resize();
  };

  Renderer.prototype.resize = function () {
    if (!this.canvas || !this.level) return;
    const rect = this.canvas.getBoundingClientRect();
    const W = Math.max(160, rect.width);
    const H = Math.max(160, rect.height);
    this.dpr = Math.min(3, global.devicePixelRatio || 1);
    this.width = W;
    this.height = H;
    this.canvas.width = Math.round(W * this.dpr);
    this.canvas.height = Math.round(H * this.dpr);
    const lv = this.level;
    const cell = Math.min(W / (lv.w + 0.95), H / (lv.h + 0.95));
    this.cell = cell;
    this.gate = Math.max(8, cell * 0.3);
    this.ox = (W - cell * lv.w) / 2;
    this.oy = (H - cell * lv.h) / 2;
  };

  Renderer.prototype.center = function (r, c) {
    const cs = this.cell;
    return { x: this.ox + (c + 0.5) * cs, y: this.oy + (r + 0.5) * cs, s: cs };
  };

  Renderer.prototype.pointToCell = function (px, py) {
    const c = Math.floor((px - this.ox) / this.cell);
    const r = Math.floor((py - this.oy) / this.cell);
    return { r, c };
  };

  Renderer.prototype.burst = function (x, y, color, count, power) {
    const pal = META.COLORS[color] || { base: '#fff', light: '#fff' };
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.6 + Math.random() * 1.4) * (power || 1) * this.cell * 0.06;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.4,
        life: 0, max: 420 + Math.random() * 420,
        size: this.cell * (0.06 + Math.random() * 0.1),
        color: Math.random() < 0.4 ? pal.light : pal.base,
        gravity: 0.0018
      });
    }
  };

  Renderer.prototype.trail = function (x, y, color) {
    const pal = META.COLORS[color] || { base: '#fff', light: '#fff' };
    this.particles.push({
      x: x + (Math.random() - 0.5) * this.cell * 0.4,
      y: y + (Math.random() - 0.5) * this.cell * 0.4,
      vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4,
      life: 0, max: 320 + Math.random() * 240,
      size: this.cell * (0.05 + Math.random() * 0.07),
      color: pal.light, gravity: 0
    });
  };

  Renderer.prototype.ripple = function (x, y, color) {
    const pal = META.COLORS[color] || { base: '#fff', light: '#fff' };
    this.ripples.push({ x, y, life: 0, max: 460, color: pal.light });
  };

  Renderer.prototype.floatText = function (x, y, text, color) {
    this.texts.push({ x, y, text, color: color || '#fff', life: 0, max: 900 });
  };

  Renderer.prototype.shake = function (amount, ms) {
    this.shakeAmount = Math.max(this.shakeAmount, amount || 4);
    this.shakeUntil = U.now() + (ms || 220);
  };

  Renderer.prototype.updateFx = function (dt) {
    const parts = this.particles;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt * 0.06;
      p.y += p.vy * dt * 0.06;
      p.vy += p.gravity * dt;
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life += dt;
      if (r.life >= r.max) this.ripples.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += dt;
      t.y -= dt * 0.02;
      if (t.life >= t.max) this.texts.splice(i, 1);
    }
    if (U.now() > this.shakeUntil) this.shakeAmount *= 0.9;
  };

  Renderer.prototype.draw = function (st, visuals, opts) {
    const ctx = this.ctx;
    const lv = this.level;
    if (!lv) return;
    opts = opts || {};
    const now = U.now();
    const dt = this.lastT ? Math.min(48, now - this.lastT) : 16;
    this.lastT = now;
    this.updateFx(dt);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const theme = THEME_CANVAS[this.theme] || THEME_CANVAS.neon;
    const cs = this.cell;

    ctx.save();
    if (this.shakeAmount > 0.4) {
      ctx.translate((Math.random() - 0.5) * this.shakeAmount, (Math.random() - 0.5) * this.shakeAmount);
    }

    // fever vignette
    if (opts.fever) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 140);
      const g = ctx.createRadialGradient(this.width / 2, this.height / 2, cs, this.width / 2, this.height / 2, Math.max(this.width, this.height) * 0.75);
      g.addColorStop(0, 'rgba(255,120,60,0)');
      g.addColorStop(1, 'rgba(255,90,40,' + (0.18 + pulse * 0.1).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(-20, -20, this.width + 40, this.height + 40);
    }

    // board panel
    const bx = this.ox - cs * 0.16, by = this.oy - cs * 0.16;
    const bw = lv.w * cs + cs * 0.32, bh = lv.h * cs + cs * 0.32;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = cs * 0.5;
    ctx.shadowOffsetY = cs * 0.12;
    roundRect(ctx, bx, by, bw, bh, cs * 0.28);
    ctx.fillStyle = theme.board;
    ctx.fill();
    ctx.restore();
    roundRect(ctx, bx, by, bw, bh, cs * 0.28);
    ctx.strokeStyle = theme.boardEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // cells
    for (let r = 0; r < lv.h; r++) {
      for (let c = 0; c < lv.w; c++) {
        const x = this.ox + c * cs + 1.5, y = this.oy + r * cs + 1.5;
        roundRect(ctx, x, y, cs - 3, cs - 3, cs * 0.16);
        ctx.fillStyle = theme.cell;
        ctx.fill();
      }
    }

    // gates (drawn before blocks so blocks overlap them nicely)
    const clearSet = opts.clearableColors || {};
    lv.gates.forEach((g) => {
      this.drawGate(g, theme, now, clearSet[g.color]);
    });

    // walls
    lv.walls.forEach((key) => {
      const parts = key.split(':');
      this.drawWall(parseInt(parts[0], 10), parseInt(parts[1], 10), theme);
    });

    // block shadows pass
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = cs * 0.22;
    ctx.shadowOffsetY = cs * 0.07;
    lv.blocks.forEach((b, i) => {
      if (!st.alive[i] && !(visuals[i] && visuals[i].exiting)) return;
      const v = visuals[i];
      const r = v ? v.r : st.pos[i].r;
      const c = v ? v.c : st.pos[i].c;
      const alpha = v ? v.alpha : 1;
      if (alpha <= 0.01) return;
      const ox = v ? (v.ox || 0) : 0;
      const oy = v ? (v.oy || 0) : 0;
      const gap = Math.max(1, cs * 0.035);
      b.shape.forEach((s) => {
        const x = this.ox + (c + s.dc) * cs + gap + ox;
        const y = this.oy + (r + s.dr) * cs + gap + oy;
        roundRect(ctx, x, y, cs - gap * 2, cs - gap * 2, cs * 0.2);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fill();
      });
    });
    ctx.restore();

    // blocks
    lv.blocks.forEach((b, i) => {
      const v = visuals[i];
      if (!st.alive[i] && !(v && v.exiting)) return;
      const r = v ? v.r : st.pos[i].r;
      const c = v ? v.c : st.pos[i].c;
      const alpha = v ? v.alpha : 1;
      if (alpha <= 0.01) return;
      const scale = v ? (v.scale || 1) : 1;
      this.drawBlock(b, i, st, r, c, alpha, scale, v, opts);
    });

    // ripples
    this.ripples.forEach((rp) => {
      const t = rp.life / rp.max;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, cs * (0.2 + t * 1.5), 0, Math.PI * 2);
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = (1 - t) * 0.5;
      ctx.lineWidth = Math.max(1, cs * 0.06 * (1 - t));
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    // particles
    this.particles.forEach((p) => {
      const t = p.life / p.max;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // floating texts
    this.texts.forEach((tx) => {
      const t = tx.life / tx.max;
      ctx.globalAlpha = 1 - t;
      ctx.font = '700 ' + Math.round(cs * 0.42) + 'px Fredoka, Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = tx.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 3;
      ctx.strokeText(tx.text, tx.x, tx.y);
      ctx.fillText(tx.text, tx.x, tx.y);
    });
    ctx.globalAlpha = 1;

    // selected block direction arrows
    if (opts.selected !== null && opts.selected !== undefined && opts.selected >= 0 && st.alive[opts.selected]) {
      this.drawDirectionPicker(opts.selected, st, now);
    }

    // idle hint
    if (opts.hint && opts.hint.length) {
      const pulse = 0.35 + 0.3 * Math.sin(now / 220);
      opts.hint.forEach((i) => {
        if (!st.alive[i]) return;
        const p = st.pos[i];
        const b = lv.blocks[i];
        const x = this.ox + (p.c + b.width / 2) * cs;
        const y = this.oy + (p.r + b.height / 2) * cs;
        ctx.beginPath();
        ctx.arc(x, y, cs * (0.55 + b.width * 0.25), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      });
    }

    ctx.restore();
  };

  Renderer.prototype.drawGate = function (g, theme, now, active) {
    const ctx = this.ctx;
    const cs = this.cell;
    const pal = META.COLORS[g.color] || { base: '#94a3b8', light: '#e2e8f0', dark: '#475569' };
    const depth = this.gate + cs * 0.12;
    let x, y, w, h;
    if (g.side === 'top') { x = this.ox + g.pos * cs + cs * 0.08; y = this.oy - depth; w = g.length * cs - cs * 0.16; h = depth - cs * 0.04; }
    else if (g.side === 'bottom') { x = this.ox + g.pos * cs + cs * 0.08; y = this.oy + this.level.h * cs + cs * 0.04; w = g.length * cs - cs * 0.16; h = depth - cs * 0.04; }
    else if (g.side === 'left') { x = this.ox - depth; y = this.oy + g.pos * cs + cs * 0.08; w = depth - cs * 0.04; h = g.length * cs - cs * 0.16; }
    else { x = this.ox + this.level.w * cs + cs * 0.04; y = this.oy + g.pos * cs + cs * 0.08; w = depth - cs * 0.04; h = g.length * cs - cs * 0.16; }

    ctx.save();
    const pulse = active ? 0.55 + 0.45 * Math.sin(now / 180) : 0.35;
    ctx.shadowColor = pal.base;
    ctx.shadowBlur = cs * (active ? 0.55 : 0.28) * (0.7 + pulse * 0.6);
    roundRect(ctx, x, y, w, h, cs * 0.16);
    const grad = ctx.createLinearGradient(x, y, x + (g.side === 'left' || g.side === 'right' ? w : 0), y + (g.side === 'top' || g.side === 'bottom' ? h : 0));
    grad.addColorStop(0, pal.light);
    grad.addColorStop(1, pal.base);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    roundRect(ctx, x, y, w, h, cs * 0.16);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // inner slot
    const inset = cs * 0.09;
    roundRect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, cs * 0.1);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();

    // chevrons pointing out of the board
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(2, cs * 0.055);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cx = x + w / 2, cy = y + h / 2;
    const s = cs * 0.12;
    ctx.beginPath();
    if (g.side === 'top') { ctx.moveTo(cx - s, cy + s * 0.4); ctx.lineTo(cx, cy - s * 0.5); ctx.lineTo(cx + s, cy + s * 0.4); }
    else if (g.side === 'bottom') { ctx.moveTo(cx - s, cy - s * 0.4); ctx.lineTo(cx, cy + s * 0.5); ctx.lineTo(cx + s, cy - s * 0.4); }
    else if (g.side === 'left') { ctx.moveTo(cx + s * 0.4, cy - s); ctx.lineTo(cx - s * 0.5, cy); ctx.lineTo(cx + s * 0.4, cy + s); }
    else { ctx.moveTo(cx - s * 0.4, cy - s); ctx.lineTo(cx + s * 0.5, cy); ctx.lineTo(cx - s * 0.4, cy + s); }
    ctx.stroke();
    ctx.restore();
  };

  Renderer.prototype.drawWall = function (r, c, theme) {
    const ctx = this.ctx;
    const cs = this.cell;
    const gap = Math.max(1, cs * 0.05);
    const x = this.ox + c * cs + gap, y = this.oy + r * cs + gap;
    const w = cs - gap * 2, h = cs - gap * 2;
    roundRect(ctx, x, y, w, h, cs * 0.18);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, theme.wallTop);
    grad.addColorStop(1, theme.wall);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // rivets
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]].forEach((p) => {
      ctx.beginPath();
      ctx.arc(x + w * p[0], y + h * p[1], Math.max(1, cs * 0.03), 0, Math.PI * 2);
      ctx.fill();
    });
  };

  /** Rounded per-corner rect: radii = [tl, tr, br, bl]. */
  function cornerRect(ctx, x, y, w, h, radii) {
    const [tl, tr, br, bl] = radii;
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    if (tr) ctx.arcTo(x + w, y, x + w, y + tr, tr); else ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - br);
    if (br) ctx.arcTo(x + w, y + h, x + w - br, y + h, br); else ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + bl, y + h);
    if (bl) ctx.arcTo(x, y + h, x, y + h - bl, bl); else ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + tl);
    if (tl) ctx.arcTo(x, y, x + tl, y, tl); else ctx.lineTo(x, y);
    ctx.closePath();
  }

  /**
   * Fills a polyomino as one continuous piece: each cell is drawn with rounded
   * corners only where it is on the outside of the shape, and cells overlap by
   * half a pixel so no seam shows inside the block.
   */
  function fillShape(ctx, cells, x0, y0, cs, inset, radius) {
    const key = (r, c) => r + ',' + c;
    const set = new Set(cells.map((c) => key(c.dr, c.dc)));
    cells.forEach(({ dr, dc }) => {
      const up = set.has(key(dr - 1, dc));
      const down = set.has(key(dr + 1, dc));
      const left = set.has(key(dr, dc - 1));
      const right = set.has(key(dr, dc + 1));
      const ext = 0.7;
      // inset only on the outside of the shape, so neighbours meet with no seam
      const x = x0 + dc * cs + (left ? -ext : inset);
      const y = y0 + dr * cs + (up ? -ext : inset);
      const w = cs - (left ? -ext : inset) - (right ? -ext : inset);
      const h = cs - (up ? -ext : inset) - (down ? -ext : inset);
      cornerRect(ctx, x, y, w, h, [
        (!up && !left) ? radius : 0,
        (!up && !right) ? radius : 0,
        (!down && !right) ? radius : 0,
        (!down && !left) ? radius : 0
      ]);
      ctx.fill();
    });
  }

  Renderer.prototype.drawBlock = function (b, i, st, r, c, alpha, scale, v, opts) {
    const ctx = this.ctx;
    const cs = this.cell;
    const pal = META.COLORS[b.color] || { base: '#94a3b8', light: '#e2e8f0', dark: '#475569' };
    const ox = v ? (v.ox || 0) : 0;
    const oy = v ? (v.oy || 0) : 0;
    const inset = Math.max(1.2, cs * 0.04);
    const x0 = this.ox + c * cs + ox;
    const y0 = this.oy + r * cs + oy;
    const by = y0 + b.height * cs;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (scale !== 1) {
      const ccx = x0 + (b.width * cs) / 2, ccy = by - (b.height * cs) / 2;
      ctx.translate(ccx, ccy);
      ctx.scale(scale, scale);
      ctx.translate(-ccx, -ccy);
    }

    const grad = ctx.createLinearGradient(x0, y0, x0, by);
    grad.addColorStop(0, pal.light);
    grad.addColorStop(0.38, pal.base);
    grad.addColorStop(1, pal.dark);
    ctx.fillStyle = grad;
    fillShape(ctx, b.shape, x0, y0, cs, inset, cs * 0.19);

    // top light edge and bottom shade edge for depth
    ctx.save();
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, cs * 0.022);
    ctx.beginPath();
    ctx.lineCap = 'round';
    b.shape.forEach(({ dr, dc }) => {
      if (b.shape.some((o) => o.dr === dr - 1 && o.dc === dc)) return;
      const left = b.shape.some((o) => o.dr === dr && o.dc === dc - 1);
      const right = b.shape.some((o) => o.dr === dr && o.dc === dc + 1);
      const x1 = x0 + dc * cs + (left ? -0.7 : inset) + 0.5;
      const x2 = x0 + dc * cs + cs - (right ? -0.7 : inset) - 0.5;
      const y = y0 + dr * cs + inset + Math.max(1, cs * 0.02);
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
    });
    ctx.stroke();
    ctx.restore();

    // direction chevrons near the exit edge
    const dirs = b.dirs;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(2, cs * 0.075);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const sz = cs * 0.13;
    const ccx = x0 + (b.width * cs) / 2;
    const ccy = y0 + (b.height * cs) / 2;
    dirs.forEach((d, di) => {
      const spread = dirs.length > 1 ? (di - (dirs.length - 1) / 2) * cs * 0.34 : 0;
      let px = ccx, py = ccy;
      if (d === 'U') { py = y0 + cs * 0.38; px += spread; }
      else if (d === 'D') { py = by - cs * 0.38; px += spread; }
      else if (d === 'L') { px = x0 + cs * 0.38; py += spread; }
      else { px = x0 + b.width * cs - cs * 0.38; py += spread; }
      ctx.beginPath();
      if (d === 'U') { ctx.moveTo(px - sz, py + sz * 0.55); ctx.lineTo(px, py - sz * 0.45); ctx.lineTo(px + sz, py + sz * 0.55); }
      else if (d === 'D') { ctx.moveTo(px - sz, py - sz * 0.55); ctx.lineTo(px, py + sz * 0.45); ctx.lineTo(px + sz, py - sz * 0.55); }
      else if (d === 'L') { ctx.moveTo(px + sz * 0.55, py - sz); ctx.lineTo(px - sz * 0.45, py); ctx.lineTo(px + sz * 0.55, py + sz); }
      else { ctx.moveTo(px - sz * 0.55, py - sz); ctx.lineTo(px + sz * 0.45, py); ctx.lineTo(px - sz * 0.55, py + sz); }
      ctx.stroke();
    });
    ctx.restore();

    // frozen overlay
    if (st.ice[i] > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(190,232,255,0.6)';
      fillShape(ctx, b.shape, x0, y0, cs, inset, cs * 0.19);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1.5, cs * 0.028);
      b.shape.forEach(({ dr, dc }) => {
        const up = b.shape.some((o) => o.dr === dr - 1 && o.dc === dc);
        if (!up) {
          ctx.beginPath();
          ctx.moveTo(x0 + dc * cs + inset, y0 + dr * cs + inset);
          ctx.lineTo(x0 + dc * cs + cs - inset, y0 + dr * cs + inset);
          ctx.stroke();
        }
      });
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(1.5, cs * 0.035);
      ctx.beginPath();
      ctx.moveTo(ccx - cs * 0.16, ccy - cs * 0.16);
      ctx.lineTo(ccx + cs * 0.16, ccy + cs * 0.1);
      ctx.moveTo(ccx + cs * 0.06, ccy - cs * 0.2);
      ctx.lineTo(ccx - cs * 0.06, ccy + cs * 0.2);
      ctx.stroke();
      // thaw counter in the block's top-left corner, clear of the direction chevron
      const ix = x0 + cs * 0.22;
      const iy = y0 + cs * 0.22;
      ctx.beginPath();
      ctx.arc(ix, iy, cs * 0.15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15,39,64,0.85)';
      ctx.fill();
      ctx.font = "700 " + Math.round(cs * 0.2) + "px Fredoka, Pretendard, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e8f6ff';
      ctx.fillText(String(st.ice[i]), ix, iy + 1);
      ctx.restore();
    }

    // link badge
    if (b.link >= 0 && st.alive[b.link]) {
      const lx = ccx + cs * 0.26, ly = ccy - cs * 0.26;
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath();
      ctx.arc(lx, ly, cs * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(1.5, cs * 0.03);
      ctx.beginPath();
      ctx.arc(lx, ly - cs * 0.04, cs * 0.055, Math.PI, 0);
      ctx.stroke();
      roundRect(ctx, lx - cs * 0.075, ly - cs * 0.02, cs * 0.15, cs * 0.11, 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  };

  Renderer.prototype.drawDirectionPicker = function (i, st, now) {
    const ctx = this.ctx;
    const cs = this.cell;
    const b = this.level.blocks[i];
    const p = st.pos[i];
    const cx = this.ox + (p.c + b.width / 2) * cs;
    const cy = this.oy + (p.r + b.height / 2) * cs;
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    b.dirs.forEach((d) => {
      const dist = cs * 0.95;
      let x = cx, y = cy;
      if (d === 'U') y -= dist; else if (d === 'D') y += dist;
      else if (d === 'L') x -= dist; else x += dist;
      const r = cs * (0.26 + pulse * 0.03);
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(15,23,42,0.8)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = Math.max(2, cs * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const s = cs * 0.11;
      if (d === 'U') { ctx.moveTo(x - s, y + s * 0.5); ctx.lineTo(x, y - s * 0.6); ctx.lineTo(x + s, y + s * 0.5); }
      else if (d === 'D') { ctx.moveTo(x - s, y - s * 0.5); ctx.lineTo(x, y + s * 0.6); ctx.lineTo(x + s, y - s * 0.5); }
      else if (d === 'L') { ctx.moveTo(x + s * 0.5, y - s); ctx.lineTo(x - s * 0.6, y); ctx.lineTo(x + s * 0.5, y + s); }
      else { ctx.moveTo(x - s * 0.5, y - s); ctx.lineTo(x + s * 0.6, y); ctx.lineTo(x - s * 0.5, y + s); }
      ctx.stroke();
      ctx.restore();
    });
  };

  Renderer._fillShape = fillShape;

  global.Renderer = Renderer;
})(window);
