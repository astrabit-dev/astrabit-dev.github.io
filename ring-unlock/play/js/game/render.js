/* Canvas board: concentric rings, colour-coded latches and gates, chain sparks. */
(function (global) {
  'use strict';

  const Renderer = (function () {
    let canvas = null;
    let ctx = null;
    let dpr = 1;
    let size = 0;

    function attach(node) {
      canvas = node;
      ctx = canvas.getContext('2d');
      resize();
    }

    function resize() {
      if (!canvas) return;
      const box = canvas.parentElement.getBoundingClientRect();
      const s = Math.max(180, Math.min(box.width, box.height));
      dpr = Math.min(2.5, global.devicePixelRatio || 1);
      size = s;
      canvas.width = Math.round(s * dpr);
      canvas.height = Math.round(s * dpr);
      canvas.style.width = Math.round(s) + 'px';
      canvas.style.height = Math.round(s) + 'px';
    }

    function hexA(hex, a) {
      const h = hex.replace('#', '');
      const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    function ringRadii(level) {
      const outer = size * 0.455;
      const core = size * 0.155;
      const gap = (outer - core) / level.rings;
      const out = [];
      for (let i = 0; i < level.rings; i++) {
        out.push({ r: outer - gap * (i + 0.5), band: gap * 0.58 });
      }
      return out;
    }

    function polar(cx, cy, r, a) {
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }

    function drawBackdrop(skin) {
      const g = ctx.createRadialGradient(size / 2, size * 0.42, size * 0.05, size / 2, size / 2, size * 0.78);
      g.addColorStop(0, skin.bg[1]);
      g.addColorStop(0.55, skin.bg[0]);
      g.addColorStop(1, skin.bg[2]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);

      // faint orbit dust
      ctx.save();
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + 0.4;
        const rr = size * (0.2 + ((i * 37) % 100) / 260);
        const [x, y] = polar(size / 2, size / 2, rr, a);
        ctx.fillStyle = i % 3 === 0 ? hexA(skin.glow, 0.5) : 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(x, y, i % 4 === 0 ? 1.6 : 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawGates(level, radii, skin, openFlags) {
      const cx = size / 2;
      const cy = size / 2;
      const step = (Math.PI * 2) / level.notches;
      for (let r = 0; r < level.rings; r++) {
        const { r: rad, band } = radii[r];
        const col = skin.latch[r % skin.latch.length];
        level.latches[r].forEach((idx) => {
          const a = idx * step - Math.PI / 2;
          const inner = rad - band / 2 - size * 0.028;
          const outer = rad - band / 2 - size * 0.004;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(a);
          const grad = ctx.createLinearGradient(inner, 0, outer, 0);
          grad.addColorStop(0, hexA(col, openFlags[r] ? 0.95 : 0.4));
          grad.addColorStop(1, hexA(col, 0.06));
          ctx.fillStyle = grad;
          const w = Math.max(2.5, size * 0.014);
          ctx.beginPath();
          ctx.roundRect(inner, -w / 2, Math.max(3, outer - inner), w, w / 2);
          ctx.fill();
          ctx.restore();
        });
      }
    }

    function drawRing(level, r, radii, skin, view) {
      const cx = size / 2;
      const cy = size / 2;
      const { r: rad, band } = radii[r];
      const step = (Math.PI * 2) / level.notches;
      const angle = -Math.PI / 2 + view.visual[r];
      const open = view.open[r];
      const locked = level.locked.indexOf(r) >= 0;
      const pulse = view.pulse[r] || 0;

      // band
      ctx.save();
      const grad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
      grad.addColorStop(0, skin.ring[0]);
      grad.addColorStop(0.5, skin.ring[1]);
      grad.addColorStop(1, skin.ring[2]);
      ctx.strokeStyle = grad;
      ctx.lineWidth = band;
      ctx.globalAlpha = locked ? 0.72 : 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // glow when open (or pulsing)
      const glow = Math.max(open ? 0.5 : 0, pulse);
      if (glow > 0.02) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, glow);
        ctx.strokeStyle = hexA(open ? skin.glow : skin.accent, 0.85);
        ctx.lineWidth = band * (0.24 + 0.3 * pulse);
        ctx.filter = 'blur(' + (size * 0.012).toFixed(1) + 'px)';
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // notch ticks so rotation is legible
      ctx.save();
      ctx.strokeStyle = 'rgba(8,12,24,0.45)';
      ctx.lineWidth = Math.max(1, size * 0.004);
      for (let i = 0; i < level.notches; i++) {
        const a = angle + i * step;
        const [x1, y1] = polar(cx, cy, rad - band * 0.52, a);
        const [x2, y2] = polar(cx, cy, rad + band * 0.52, a);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();

      // latches
      const col = skin.latch[r % skin.latch.length];
      level.latches[r].forEach((idx) => {
        const a = angle + idx * step;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = col;
        ctx.shadowColor = hexA(col, 0.9);
        ctx.shadowBlur = open ? size * 0.05 : size * 0.022;
        const w = Math.max(4, size * 0.026);
        const len = band * 0.9;
        ctx.beginPath();
        ctx.roundRect(rad - len / 2, -w / 2, len, w, w / 2);
        ctx.fill();
        ctx.restore();
      });

      // direction chevrons
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = hexA(skin.accent, 0.75);
      ctx.lineWidth = Math.max(1.4, size * 0.005);
      const dirA = level.dir[r] >= 0 ? 1 : -1;
      for (let i = 0; i < 2; i++) {
        const base = angle + i * Math.PI;
        const tipA = base + dirA * 0.16;
        const [tx, ty] = polar(cx, cy, rad, tipA);
        const [ax, ay] = polar(cx, cy, rad, base - dirA * 0.06);
        const [bx, by] = polar(cx, cy, rad, base - dirA * 0.06);
        ctx.beginPath();
        ctx.moveTo(ax + Math.cos(base + Math.PI / 2) * band * 0.28,
          ay + Math.sin(base + Math.PI / 2) * band * 0.28);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx - Math.cos(base + Math.PI / 2) * band * 0.28,
          by - Math.sin(base + Math.PI / 2) * band * 0.28);
        ctx.stroke();
      }
      ctx.restore();

      // locked pin badge
      if (locked) {
        const a = angle + Math.PI * 0.25;
        const [x, y] = polar(cx, cy, rad, a);
        ctx.save();
        ctx.fillStyle = 'rgba(9,13,26,0.86)';
        ctx.strokeStyle = hexA(skin.accent, 0.9);
        ctx.lineWidth = Math.max(1.2, size * 0.004);
        ctx.beginPath();
        ctx.arc(x, y, size * 0.035, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = hexA(skin.accent, 0.95);
        ctx.lineWidth = Math.max(1.6, size * 0.007);
        ctx.beginPath();
        ctx.moveTo(x - size * 0.012, y + size * 0.001);
        ctx.lineTo(x - size * 0.012, y - size * 0.008);
        ctx.arc(x, y - size * 0.008, size * 0.012, Math.PI, 0);
        ctx.lineTo(x + size * 0.012, y + size * 0.001);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawLinks(level, radii, skin, view) {
      const cx = size / 2;
      const cy = size / 2;
      level.links.forEach((l) => {
        const a = radii[l[0]].r;
        const b = radii[l[1]].r;
        const mid = (a + b) / 2;
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = hexA(skin.accent, 0.8);
        ctx.lineWidth = Math.max(1.2, size * 0.0045);
        ctx.setLineDash([size * 0.012, size * 0.014]);
        ctx.beginPath();
        ctx.arc(cx, cy, mid, -Math.PI * 0.42, Math.PI * 0.12);
        ctx.stroke();
        ctx.setLineDash([]);
        const ang = Math.PI * 0.12;
        const [x, y] = polar(cx, cy, mid, ang);
        ctx.fillStyle = hexA(skin.accent, 0.95);
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2, size * 0.008), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    function drawCore(level, skin, view) {
      const cx = size / 2;
      const cy = size / 2;
      const r = size * 0.11;
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
      g.addColorStop(0, hexA(skin.accent, 0.95));
      g.addColorStop(1, 'rgba(6,10,22,0.95)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexA(skin.glow, 0.8);
      ctx.lineWidth = Math.max(1.6, size * 0.006);
      ctx.stroke();
      ctx.fillStyle = '#f8fbff';
      ctx.font = '600 ' + Math.round(size * 0.055) + 'px Fredoka, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const open = view.open.filter(Boolean).length;
      ctx.fillText(open + '/' + level.rings, cx, cy + size * 0.002);
      ctx.restore();
    }

    function drawParticles(view, skin) {
      view.particles.forEach((p) => {
        const t = p.life / p.max;
        ctx.save();
        ctx.globalAlpha = Math.max(0, t);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x * size, p.y * size, p.size * (0.4 + t * 0.8), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    function drawTrail(level, radii, skin, view) {
      // thin arc trailing behind a ring that just moved
      for (let r = 0; r < level.rings; r++) {
        const v = view.trail[r] || 0;
        if (v <= 0.01) continue;
        const rad = radii[r].r;
        const step = (Math.PI * 2) / level.notches;
        const a0 = -Math.PI / 2 + view.visual[r];
        ctx.save();
        ctx.globalAlpha = Math.min(0.75, v);
        ctx.strokeStyle = hexA(skin.glow, 0.7);
        ctx.lineWidth = radii[r].band * 0.22;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, rad, a0 - level.dir[r] * step * 1.4, a0);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawHint(level, radii, skin, ring) {
      if (ring === null || ring === undefined || ring < 0) return;
      const { r: rad, band } = radii[ring];
      const t = (Date.now() % 1100) / 1100;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(t * Math.PI));
      ctx.strokeStyle = skin.star;
      ctx.lineWidth = Math.max(2, size * 0.008);
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, rad - band / 2 - size * 0.02, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function draw(level, view) {
      if (!ctx || !level) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const skin = META.SKINS[view.skin] || META.SKINS.orbit;
      const radii = ringRadii(level);
      drawBackdrop(skin);
      drawGates(level, radii, skin, view.open);
      drawLinks(level, radii, skin, view);
      for (let r = level.rings - 1; r >= 0; r--) drawRing(level, r, radii, skin, view);
      drawTrail(level, radii, skin, view);
      drawCore(level, skin, view);
      drawHint(level, radii, skin, view.hintRing);
      drawParticles(view, skin);
    }

    function hitRing(level, clientX, clientY) {
      if (!canvas) return -1;
      const box = canvas.getBoundingClientRect();
      const x = ((clientX - box.left) / box.width) * size - size / 2;
      const y = ((clientY - box.top) / box.height) * size - size / 2;
      const d = Math.sqrt(x * x + y * y);
      const radii = ringRadii(level);
      for (let r = 0; r < level.rings; r++) {
        const half = radii[r].band * 0.78;
        if (Math.abs(d - radii[r].r) <= half) return r;
      }
      return -1;
    }

    function ringAngle(level, clientX, clientY) {
      if (!canvas) return 0;
      const box = canvas.getBoundingClientRect();
      const x = ((clientX - box.left) / box.width) * size - size / 2;
      const y = ((clientY - box.top) / box.height) * size - size / 2;
      return Math.atan2(y, x) + Math.PI / 2;
    }

    return { attach, resize, draw, hitRing, ringAngle };
  })();

  global.Renderer = Renderer;
})(window);
