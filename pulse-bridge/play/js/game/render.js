/* Pulse Bridge — canvas renderer (neon archipelago). */
(function (global) {
  'use strict';

  var SKINS = {
    pulse: {
      bg: '#040b16', water: '#06182a', waterEdge: '#0d2b45', isle: '#0b1c2e', isleEdge: '#2a6f8f',
      hot: '#33e6ff', warm: '#ff4fa3', gold: '#ffd166', text: '#eaf7ff', reef: '#0a1a24', muted: '#5f86a8'
    },
    coral: {
      bg: '#170812', water: '#231026', waterEdge: '#4a1c3a', isle: '#2a1424', isleEdge: '#8f4a63',
      hot: '#ff8f6b', warm: '#ff4f7e', gold: '#ffd166', text: '#fff2ec', reef: '#1a0910', muted: '#b08090'
    },
    abyss: {
      bg: '#04101a', water: '#08202e', waterEdge: '#124a5c', isle: '#0a1f2c', isleEdge: '#3b8fa8',
      hot: '#7fdcff', warm: '#b48cff', gold: '#e8f7ff', text: '#eaf8ff', reef: '#05141c', muted: '#6f9db0'
    },
    gold: {
      bg: '#0c0903', water: '#191204', waterEdge: '#3f3208', isle: '#1e1705', isleEdge: '#8a6c1c',
      hot: '#ffd166', warm: '#ff9d3d', gold: '#fff2c2', text: '#fff8e2', reef: '#0a0702', muted: '#b09a60'
    }
  };

  var Render = {
    skin: 'pulse',
    layout: { cell: 40, cols: 5, rows: 5, ox: 0, oy: 0 },
    particles: [],
    pulse: 0,
    pulseAt: {},
    hintEdge: -1,
    hintUntil: 0,

    def: function () { return SKINS[this.skin] || SKINS.pulse; },

    resize: function (canvas, board) {
      var wrap = canvas.parentElement;
      var rect = wrap.getBoundingClientRect();
      var dpr = Math.min(2.5, global.devicePixelRatio || 1);
      var padX = 6, padY = 6;
      var w = Math.max(180, rect.width - padX * 2);
      var h = Math.max(180, rect.height - padY * 2);
      var cell = Math.floor(Math.min(w / board.cols, h / board.rows));
      var bw = cell * board.cols, bh = cell * board.rows;
      canvas.width = Math.floor(bw * dpr);
      canvas.height = Math.floor(bh * dpr);
      canvas.style.width = bw + 'px';
      canvas.style.height = bh + 'px';
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.layout = { cell: cell, cols: board.cols, rows: board.rows };
      return ctx;
    },

    center: function (i, board) {
      var L = this.layout;
      return {
        x: board.islands[i].x * L.cell + L.cell / 2,
        y: board.islands[i].y * L.cell + L.cell / 2
      };
    },

    hitIsland: function (px, py, board) {
      var L = this.layout;
      var gx = px / L.cell, gy = py / L.cell;
      var bx = Math.floor(gx), by = Math.floor(gy);
      // generous hitbox: nearest island within 0.55 cells, then any within 0.95
      var best = -1, bestD = 0.95;
      for (var i = 0; i < board.islands.length; i++) {
        var isle = board.islands[i];
        if (Math.abs(isle.x - bx) > 1 || Math.abs(isle.y - by) > 1) continue;
        var dx = gx - (isle.x + 0.5), dy = gy - (isle.y + 0.5);
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < bestD) { bestD = d; best = i; }
      }
      return best;
    },

    roundRect: function (ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    },

    burst: function (x, y, colour, n, spread) {
      var sp = spread || 1;
      for (var k = 0; k < (n || 8); k++) {
        var a = Math.random() * Math.PI * 2, s = (0.5 + Math.random() * 2.0) * sp;
        this.particles.push({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 1, colour: colour, size: 0.5 + Math.random()
        });
      }
    },

    burstIsland: function (i, board, colour, n) {
      var c = this.center(i, board);
      this.burst(c.x, c.y, colour, n, 1);
    },

    tick: function (dt) {
      this.pulse += dt;
      var p = this.particles;
      for (var i = p.length - 1; i >= 0; i--) {
        var q = p[i];
        q.x += q.vx * dt * 62;
        q.y += q.vy * dt * 62;
        q.vy += 0.045;
        q.vx *= 0.99;
        q.life -= dt * 1.45;
        if (q.life <= 0) p.splice(i, 1);
      }
    },

    draw: function (ctx, board, values, opts) {
      var th = this.def();
      var L = this.layout, cell = L.cell, t = this.pulse;
      var o = opts || {};
      var W = cell * board.cols, H = cell * board.rows;
      var sel = o.selected === undefined ? -1 : o.selected;
      var degrees = o.degrees || [];

      ctx.clearRect(0, 0, W, H);
      // ---- water
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, th.water);
      g.addColorStop(0.55, th.bg);
      g.addColorStop(1, th.water);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = 0.30;
      ctx.strokeStyle = th.waterEdge;
      ctx.lineWidth = 1;
      for (var y = 0; y < board.rows; y++) {
        for (var x = 0; x < board.cols; x++) {
          ctx.beginPath();
          ctx.arc(x * cell + cell / 2 + Math.sin(t * 0.8 + x * 0.7 + y) * 1.2,
                  y * cell + cell / 2 + Math.cos(t * 0.7 + y * 0.6) * 1.0,
                  cell * 0.055, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      // soft moving current bands
      ctx.save();
      ctx.globalAlpha = 0.10;
      ctx.strokeStyle = th.hot;
      ctx.lineWidth = Math.max(1, cell * 0.02);
      for (var b = 0; b < 3; b++) {
        var yy = ((t * 8 + b * H / 3) % H);
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.bezierCurveTo(W * 0.3, yy + cell * 0.18, W * 0.7, yy - cell * 0.18, W, yy);
        ctx.stroke();
      }
      ctx.restore();

      // ---- reefs
      for (var r = 0; r < board.reef.length; r++) {
        var rx = board.reef[r][0] * cell + cell / 2;
        var ry = board.reef[r][1] * cell + cell / 2;
        ctx.save();
        ctx.fillStyle = th.reef;
        ctx.strokeStyle = th.muted;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var s = 0; s < 5; s++) {
          var ang = -Math.PI / 2 + s * Math.PI * 2 / 5;
          var rad = cell * (s % 2 ? 0.14 : 0.24);
          var px = rx + Math.cos(ang) * rad, py = ry + Math.sin(ang) * rad;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.restore();
      }

      // ---- bridges
      ctx.save();
      ctx.lineCap = 'round';
      for (var e = 0; e < board.edges.length; e++) {
        var v = values[e];
        if (v <= 0) continue;
        var a = board.edges[e][0], c = board.edges[e][1];
        var pa = this.center(a, board), pc = this.center(c, board);
        var locked = board.locked[e] !== undefined;
        var isHint = (o.hintEdge === e);
        var dx = pc.x - pa.x, dy = pc.y - pa.y;
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var ux = dx / len, uy = dy / len;
        var nx = -uy, ny = ux;
        var ra = cell * 0.30 + cell * 0.05, rc = cell * 0.30 + cell * 0.05;
        var sx = pa.x + ux * ra, sy = pa.y + uy * ra;
        var ex = pc.x - ux * rc, ey = pc.y - uy * rc;
        var off = v === 2 ? cell * 0.085 : 0;
        var thick = Math.max(2, cell * 0.085);
        ctx.strokeStyle = locked ? th.gold : (isHint ? th.gold : th.hot);
        ctx.shadowColor = locked ? th.gold : th.hot;
        ctx.shadowBlur = locked ? 14 : 12;
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = thick;
        if (v === 2) {
          for (var k = -1; k <= 1; k += 2) {
            ctx.beginPath();
            ctx.moveTo(sx + nx * off * k, sy + ny * off * k);
            ctx.lineTo(ex + nx * off * k, ey + ny * off * k);
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        // energy pulse travelling down a freshly built bridge
        var at = this.pulseAt[e];
        if (at) {
          var age = t - at;
          if (age < 0.65) {
            var k2 = age / 0.65;
            var mx = sx + (ex - sx) * k2, my = sy + (ey - sy) * k2;
            ctx.save();
            ctx.globalAlpha = 1 - k2;
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = th.hot;
            ctx.shadowBlur = 16;
            ctx.beginPath();
            ctx.arc(mx, my, cell * 0.055 * (1 - k2 * 0.4), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            delete this.pulseAt[e];
          }
        }
      }
      ctx.restore();

      // ---- islands
      for (var i = 0; i < board.islands.length; i++) {
        var isle = board.islands[i];
        var c2 = this.center(i, board);
        var deg = degrees[i] || 0;
        var done = deg === isle.num;
        var over = deg > isle.num;
        var isSel = i === sel;
        var strait = board.strait.indexOf(i) >= 0;
        var pop = 1;
        if (done && !o.won) pop = 1 + 0.04 * Math.sin(t * 5 + i);
        var R = cell * 0.30 * pop;

        ctx.save();
        if (done || isSel) {
          ctx.globalAlpha = done ? 0.28 : 0.20;
          ctx.fillStyle = done ? th.gold : th.hot;
          ctx.shadowColor = done ? th.gold : th.hot;
          ctx.shadowBlur = 22;
          ctx.beginPath();
          ctx.arc(c2.x, c2.y, R * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.save();
        var grad = ctx.createRadialGradient(c2.x - R * 0.4, c2.y - R * 0.45, R * 0.15, c2.x, c2.y, R * 1.2);
        grad.addColorStop(0, th.isleEdge);
        grad.addColorStop(0.55, th.isle);
        grad.addColorStop(1, th.bg);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c2.x, c2.y, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = over ? '#ff5b6e' : (done ? th.gold : (isSel ? th.hot : th.isleEdge));
        ctx.lineWidth = Math.max(1.4, cell * (isSel ? 0.05 : 0.035));
        if (isSel) { ctx.shadowColor = th.hot; ctx.shadowBlur = 16; }
        ctx.stroke();
        ctx.restore();

        // strait channel mark
        if (strait) {
          ctx.save();
          ctx.strokeStyle = th.warm;
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = Math.max(1.2, cell * 0.028);
          ctx.setLineDash([cell * 0.07, cell * 0.07]);
          ctx.beginPath();
          ctx.arc(c2.x, c2.y, R * 1.24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // number
        ctx.save();
        ctx.fillStyle = done ? th.gold : (over ? '#ff5b6e' : th.text);
        ctx.font = '600 ' + Math.max(11, Math.round(cell * 0.33)) + 'px Fredoka, Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (done) { ctx.shadowColor = th.gold; ctx.shadowBlur = 10; }
        ctx.fillText(String(isle.num), c2.x, c2.y + cell * 0.012);
        ctx.restore();

        // hint ring
        if (o.hintIsland === i) {
          ctx.save();
          ctx.strokeStyle = th.gold;
          ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 7);
          ctx.lineWidth = Math.max(2, cell * 0.055);
          ctx.shadowColor = th.gold;
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(c2.x, c2.y, R * 1.55, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // check flash (underfilled / isolated)
        if (o.flashIslands && o.flashIslands.indexOf(i) >= 0) {
          ctx.save();
          ctx.strokeStyle = '#ff5b6e';
          ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 8);
          ctx.lineWidth = Math.max(2, cell * 0.05);
          ctx.beginPath();
          ctx.arc(c2.x, c2.y, R * 1.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // ---- particles
      var ps = this.particles;
      for (var q = 0; q < ps.length; q++) {
        var pp = ps[q];
        ctx.save();
        ctx.globalAlpha = Math.max(0, pp.life);
        ctx.fillStyle = pp.colour;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, Math.max(1, cell * 0.06 * pp.life * pp.size), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // ---- won wash
      if (o.won) {
        ctx.save();
        ctx.globalAlpha = 0.09 + 0.05 * Math.sin(t * 3);
        ctx.fillStyle = th.gold;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }
  };

  global.Render = Render;
  global.PB_SKINS = SKINS;
})(window);
