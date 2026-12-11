/* Canvas renderer: glass flasks, glowing liquids, ice, locks, particles. */
(function (global) {
  'use strict';

  const Render = (function () {
    let cv = null;
    let ctx = null;
    let dpr = 1;
    let W = 0;
    let H = 0;
    let skin = META.SKINS[0];
    let board = [];
    let cap = 4;
    let stage = null;
    let ice = [];
    let selected = -1;
    let hint = null;
    let anim = null;          // {s, d, colour, amount, t0, dur}
    let particles = [];
    let rings = [];
    let floats = [];
    let combo = 0;
    let feverUntil = 0;
    let boxes = [];
    let t0 = 0;
    let raf = null;

    const P = META.PALETTE;
    const DEEP = META.PALETTE_DEEP;

    function setup(canvas) {
      cv = canvas;
      ctx = cv.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
      t0 = performance.now();
      if (!raf) raf = requestAnimationFrame(loop);
    }

    function resize() {
      if (!cv) return;
      const rect = cv.parentElement.getBoundingClientRect();
      dpr = Math.min(3, window.devicePixelRatio || 1);
      W = Math.max(1, Math.floor(rect.width));
      H = Math.max(1, Math.floor(rect.height));
      cv.width = Math.floor(W * dpr);
      cv.height = Math.floor(H * dpr);
      cv.style.width = W + 'px';
      cv.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function setState(next) {
      if (next.board) board = next.board;
      if (next.cap) cap = next.cap;
      if (next.stage !== undefined) stage = next.stage;
      if (next.ice !== undefined) ice = next.ice;
      if (next.selected !== undefined) selected = next.selected;
      if (next.hint !== undefined) hint = next.hint;
      if (next.combo !== undefined) combo = next.combo;
      if (next.fever !== undefined) feverUntil = next.fever ? performance.now() + 900 : feverUntil;
    }

    function setSkin(id) {
      skin = META.SKINS.filter((s) => s.id === id)[0] || META.SKINS[0];
    }

    function layout() {
      const n = board.length;
      const padX = 14;
      const padY = 12;
      let best = null;
      for (let rows = 1; rows <= 4; rows++) {
        const cols = Math.ceil(n / rows);
        const gapX = 10;
        const gapY = 16;
        const wByWidth = (W - padX * 2 - gapX * (cols - 1)) / cols;
        const hByHeight = (H - padY * 2 - gapY * (rows - 1)) / rows;
        const w = Math.min(wByWidth, hByHeight / 2.55);
        if (!best || w > best.w) best = { rows: rows, cols: cols, w: w, gapX: gapX, gapY: gapY };
      }
      const rows = best.rows;
      const cols = best.cols;
      const w = Math.max(26, Math.min(best.w, 96));
      const h = w * 2.55;
      const totalH = rows * h + (rows - 1) * best.gapY;
      const startY = (H - totalH) / 2;
      const boxesOut = [];
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols);
        const inRow = Math.min(cols, n - r * cols);
        const rowW = inRow * w + (inRow - 1) * best.gapX;
        const x = (W - rowW) / 2 + (i - r * cols) * (w + best.gapX);
        const y = startY + r * (h + best.gapY);
        boxesOut.push({ x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2, row: r });
      }
      return boxesOut;
    }

    function roundRect(c, x, y, w, h, r) {
      const rr = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + rr, y);
      c.lineTo(x + w - rr, y);
      c.quadraticCurveTo(x + w, y, x + w, y + rr);
      c.lineTo(x + w, y + h - rr);
      c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      c.lineTo(x + rr, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - rr);
      c.lineTo(x, y + rr);
      c.quadraticCurveTo(x, y, x + rr, y);
      c.closePath();
    }

    function spout(c, b) {
      c.beginPath();
      c.moveTo(b.x + b.w * 0.16, b.y + 6);
      c.lineTo(b.x + b.w * 0.1, b.y - 2);
      c.moveTo(b.x + b.w * 0.84, b.y + 6);
      c.lineTo(b.x + b.w * 0.9, b.y - 2);
      c.strokeStyle = 'rgba(220,240,255,0.5)';
      c.lineWidth = 2;
      c.stroke();
    }

    function drawFlask(b, flask, idx, now) {
      const inner = Math.max(3, b.w * 0.08);
      const x = b.x + inner;
      const y = b.y;
      const w = b.w - inner * 2;
      const h = b.h;
      const r = b.w * 0.3;
      const unitH = (h - 8) / cap;
      const locked = stage && Rules.lockedIndex(board, stage, cap) === idx;
      const sealed = Rules.sealed(ice, idx);
      const isSel = selected === idx;
      const hinted = hint && (hint.src === idx || hint.dst === idx);
      const lift = isSel ? -Math.min(16, b.h * 0.09) : 0;

      ctx.save();
      ctx.translate(0, lift);

      // selection / hint glow
      if (isSel || hinted) {
        const glowColour = isSel ? skin.accent : '#ffe26b';
        ctx.shadowColor = glowColour;
        ctx.shadowBlur = isSel ? 26 : 18 + Math.sin(now / 180) * 6;
      }

      // glass body
      roundRect(ctx, b.x, b.y, b.w, b.h, r);
      const g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      g.addColorStop(0, 'rgba(200,230,255,0.13)');
      g.addColorStop(0.45, 'rgba(140,170,255,0.06)');
      g.addColorStop(1, 'rgba(90,110,200,0.12)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;

      // liquid
      const baseY = b.y + b.h - 4;
      for (let u = 0; u < flask.length; u++) {
        const colour = flask[u];
        const isMystery = stage && stage.mystery && stage.mystery.some((m) => m[0] === idx && m[1] === u)
          && u !== flask.length - 1;
        const uh = unitH;
        const uy = baseY - (u + 1) * uh;
        const bottom = u === 0;
        ctx.save();
        ctx.beginPath();
        const rr = bottom ? Math.min(r * 0.5, w * 0.18) : 2;
        roundRect(ctx, x + 0.6, uy, w - 1.2, uh + (bottom ? 0 : 0.7), rr);
        if (isMystery) {
          ctx.fillStyle = '#241a44';
          ctx.fill();
          ctx.strokeStyle = 'rgba(160,140,255,0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = 'rgba(220,205,255,0.85)';
          ctx.font = '700 ' + Math.round(uh * 0.62) + 'px Fredoka, Pretendard, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', x + w / 2, uy + uh * 0.52);
        } else {
          const lg = ctx.createLinearGradient(x, uy, x + w, uy + uh);
          lg.addColorStop(0, P[colour % P.length]);
          lg.addColorStop(0.55, P[colour % P.length]);
          lg.addColorStop(1, DEEP[colour % DEEP.length]);
          ctx.fillStyle = lg;
          ctx.shadowColor = P[colour % P.length];
          ctx.shadowBlur = 12;
          ctx.fill();
          ctx.shadowBlur = 0;
          // surface highlight on the top-most unit
          if (u === flask.length - 1) {
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(x + w * 0.12, uy + 1.5, w * 0.76, 2);
          }
          // bubble
          const bt = (now / 900 + u * 0.7 + idx * 0.31) % 1;
          ctx.globalAlpha = 0.35 * (1 - bt);
          ctx.beginPath();
          ctx.arc(x + w * (0.32 + 0.36 * ((idx + u) % 3) / 2), uy + uh * (1 - bt), Math.max(1.2, uh * 0.09), 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // glass rim + shine
      roundRect(ctx, b.x, b.y, b.w, b.h, r);
      ctx.strokeStyle = isSel ? skin.accent : 'rgba(200,225,255,0.34)';
      ctx.lineWidth = isSel ? 2.4 : 1.4;
      ctx.stroke();
      ctx.save();
      roundRect(ctx, b.x + 2, b.y + 2, b.w - 4, b.h - 4, r - 1);
      ctx.clip();
      const shine = ctx.createLinearGradient(b.x, 0, b.x + b.w * 0.45, 0);
      shine.addColorStop(0, 'rgba(255,255,255,0.22)');
      shine.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shine;
      ctx.fillRect(b.x, b.y, b.w * 0.45, b.h);
      ctx.restore();
      spout(ctx, b);

      // ice cap
      if (sealed) {
        const capH = Math.max(10, unitH * 0.62);
        const cy = baseY - (flask.length) * unitH - capH * 0.2;
        roundRect(ctx, x - 2, cy - capH * 0.5, w + 4, capH, 5);
        ctx.fillStyle = 'rgba(180,240,255,0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + w * 0.28, cy - capH * 0.4);
        ctx.lineTo(x + w * 0.45, cy + capH * 0.1);
        ctx.lineTo(x + w * 0.36, cy + capH * 0.35);
        ctx.moveTo(x + w * 0.62, cy - capH * 0.35);
        ctx.lineTo(x + w * 0.72, cy + capH * 0.25);
        ctx.strokeStyle = 'rgba(90,160,210,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // lock
      if (locked) {
        ctx.save();
        const lc = P[(stage.lock.color || 0) % P.length];
        ctx.strokeStyle = lc;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(b.cx, b.y - 12, b.w * 0.13, Math.PI, 0);
        ctx.stroke();
        roundRect(ctx, b.cx - b.w * 0.19, b.y - 12, b.w * 0.38, b.w * 0.28, 3);
        ctx.fillStyle = 'rgba(12,8,28,0.9)';
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = lc;
        ctx.beginPath();
        ctx.arc(b.cx, b.y - 12 + b.w * 0.12, b.w * 0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    function drawAnim(now) {
      if (!anim) return;
      const p = Math.min(1, (now - anim.t0) / anim.dur);
      const e = U.easeInOut(p);
      const a = boxes[anim.s];
      const b = boxes[anim.d];
      if (!a || !b) return;
      const unitH = (a.h - 8) / cap;
      const sx = a.cx;
      const sy = a.y + 4 - unitH * 0.4;
      const dx = b.cx;
      const dy = b.y + 4;
      const cx = (sx + dx) / 2;
      const cy = Math.min(sy, dy) - Math.abs(dx - sx) * 0.22 - 40;
      const t = e;
      const px = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * dx;
      const py = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * dy;
      const colour = P[anim.colour % P.length];
      // stream
      ctx.save();
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = Math.max(3, a.w * 0.09);
      ctx.lineCap = 'round';
      ctx.shadowColor = colour;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(b.cx, b.y + 10);
      ctx.stroke();
      ctx.restore();
      // travelling blob
      ctx.save();
      ctx.fillStyle = colour;
      ctx.shadowColor = colour;
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(4, a.w * 0.11) * (1 - 0.15 * Math.sin(p * Math.PI)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawParticles(now) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vy += p.g * 0.016;
        p.x += p.vx * 0.016;
        p.y += p.vy * 0.016;
        p.life -= 0.016;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
        ctx.fillStyle = p.colour;
        if (p.kind === 'spark') {
          ctx.shadowColor = p.colour;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        } else if (p.kind === 'coin') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = '#ffd24a';
          ctx.fill();
          ctx.strokeStyle = '#ffefad';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.fillRect(p.x, p.y, p.r, p.r * 0.7);
        }
      }
      ctx.globalAlpha = 1;
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        const p = (now - r.t0) / r.dur;
        if (p >= 1) { rings.splice(i, 1); continue; }
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.strokeStyle = r.colour;
        ctx.lineWidth = 3 * (1 - p) + 0.6;
        ctx.shadowColor = r.colour;
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * U.easeOut(p), 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        const p = (now - f.t0) / f.dur;
        if (p >= 1) { floats.splice(i, 1); continue; }
        ctx.globalAlpha = 1 - p * p;
        ctx.fillStyle = f.colour;
        ctx.font = '700 ' + Math.round(f.size) + 'px Fredoka, Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y - p * 46);
      }
      ctx.globalAlpha = 1;
    }

    function drawFever(now) {
      if (now > feverUntil) return;
      const p = Math.min(1, (feverUntil - now) / 900);
      ctx.save();
      ctx.globalAlpha = 0.12 * p;
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#ff49d0');
      g.addColorStop(0.5, '#ffc93c');
      g.addColorStop(1, '#2fe9ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      boxes = layout();
      for (let i = 0; i < board.length; i++) drawFlask(boxes[i], board[i], i, now);
      drawAnim(now);
      drawParticles(now);
      drawFever(now);
      if (anim && now - anim.t0 > anim.dur) anim = null;
    }

    // ---- public effects -------------------------------------------------- //
    function pour(s, d, colour, amount) {
      anim = { s: s, d: d, colour: colour, amount: amount, t0: performance.now(), dur: 260 };
      const b = boxes[d];
      for (let i = 0; i < Math.min(8, 2 + amount * 2); i++) {
        particles.push({
          x: b.cx + (Math.random() - 0.5) * b.w * 0.5,
          y: b.y + 6,
          vx: (Math.random() - 0.5) * 70,
          vy: -Math.random() * 60 - 10,
          g: 320,
          r: Math.random() * 2.4 + 1,
          life: 0.55 + Math.random() * 0.3,
          max: 0.85,
          colour: P[colour % P.length],
          kind: 'spark'
        });
      }
    }

    function burst(idx, colour) {
      const b = boxes[idx];
      if (!b) return;
      rings.push({ x: b.cx, y: b.cy, r0: b.w * 0.3, r1: b.w * 1.5, colour: P[colour % P.length], t0: performance.now(), dur: 620 });
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        particles.push({
          x: b.cx, y: b.cy,
          vx: Math.cos(a) * (60 + Math.random() * 90),
          vy: Math.sin(a) * (60 + Math.random() * 90),
          g: 120,
          r: 1.6 + Math.random() * 2.4,
          life: 0.6 + Math.random() * 0.4,
          max: 1,
          colour: P[colour % P.length],
          kind: 'spark'
        });
      }
    }

    function coins(x, y, n) {
      for (let i = 0; i < n; i++) {
        particles.push({
          x: x + (Math.random() - 0.5) * 40,
          y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 60,
          vy: -Math.random() * 130 - 40,
          g: 420,
          r: 2.6 + Math.random() * 1.8,
          life: 0.8 + Math.random() * 0.5,
          max: 1.3,
          colour: '#ffd24a',
          kind: 'coin'
        });
      }
    }

    function float(x, y, text, colour, size) {
      floats.push({ x: x, y: y, text: text, colour: colour || '#ffe9a8', size: size || 18, t0: performance.now(), dur: 900 });
    }

    function crack(idx) {
      const b = boxes[idx];
      if (!b) return;
      for (let i = 0; i < 14; i++) {
        particles.push({
          x: b.cx + (Math.random() - 0.5) * b.w,
          y: b.y + 8,
          vx: (Math.random() - 0.5) * 120,
          vy: -Math.random() * 80,
          g: 380,
          r: 1.4 + Math.random() * 2,
          life: 0.5 + Math.random() * 0.3,
          max: 0.8,
          colour: '#cdefff',
          kind: 'shard'
        });
      }
    }

    /** Maps a pointer position to a flask index, or -1. */
    function hit(px, py) {
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (px >= b.x - 6 && px <= b.x + b.w + 6 && py >= b.y - 18 && py <= b.y + b.h + 6) return i;
      }
      return -1;
    }

    function boxesNow() { return boxes; }

    return {
      setup, resize, setState, setSkin, pour, burst, coins, float, crack, hit, boxesNow,
      get boxes() { return boxes; }
    };
  })();

  global.Render = Render;
})(window);
