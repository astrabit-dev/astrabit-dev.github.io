/* Trace Pulse — canvas renderer (neon one-line board). */
(function (global) {
  'use strict';

  var SKINS = {
    pulse: {
      bg: '#050914', tile: '#0b1226', tileEdge: '#1b2b52', blocked: '#070c18',
      hot: '#33e6ff', warm: '#ff4fa3', gold: '#ffd166', text: '#e9f3ff', trail: '#7ef9ff'
    },
    ember: {
      bg: '#150709', tile: '#241014', tileEdge: '#52222c', blocked: '#120608',
      hot: '#ff7a45', warm: '#ff3d6e', gold: '#ffcf5c', text: '#fff0e8', trail: '#ffb07a'
    },
    frost: {
      bg: '#04101a', tile: '#0a1c2a', tileEdge: '#1c3f5c', blocked: '#050d14',
      hot: '#7fdcff', warm: '#b48cff', gold: '#e8f7ff', text: '#eaf8ff', trail: '#c9f2ff'
    },
    gold: {
      bg: '#0d0a03', tile: '#1c1505', tileEdge: '#4a3708', blocked: '#0a0702',
      hot: '#ffd166', warm: '#ff9d3d', gold: '#fff2c2', text: '#fff8e2', trail: '#ffe9a8'
    }
  };

  var Render = {
    skin: 'pulse',
    layout: { cell: 40, cols: 5, rows: 5 },
    particles: [],
    pulse: 0,
    hint: [],

    def: function () { return SKINS[this.skin] || SKINS.pulse; },

    resize: function (canvas, puz) {
      var wrap = canvas.parentElement;
      var rect = wrap.getBoundingClientRect();
      var dpr = Math.min(2.5, global.devicePixelRatio || 1);
      var padX = 8, padY = 8;
      var w = Math.max(180, rect.width - padX * 2);
      var h = Math.max(180, rect.height - padY * 2);
      var cell = Math.floor(Math.min(w / puz.cols, h / puz.rows));
      var bw = cell * puz.cols, bh = cell * puz.rows;
      canvas.width = Math.floor(bw * dpr);
      canvas.height = Math.floor(bh * dpr);
      canvas.style.width = bw + 'px';
      canvas.style.height = bh + 'px';
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.layout = { cell: cell, cols: puz.cols, rows: puz.rows };
      return ctx;
    },

    cellAt: function (px, py, puz) {
      var L = this.layout;
      var x = Math.floor(px / L.cell), y = Math.floor(py / L.cell);
      if (x < 0 || y < 0 || x >= puz.cols || y >= puz.rows) return -1;
      return y * puz.cols + x;
    },

    center: function (i, puz) {
      var L = this.layout;
      return {
        x: (i % puz.cols) * L.cell + L.cell / 2,
        y: ((i / puz.cols) | 0) * L.cell + L.cell / 2
      };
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

    burst: function (i, puz, colour, n) {
      var c = this.center(i, puz);
      for (var k = 0; k < (n || 8); k++) {
        var a = Math.random() * Math.PI * 2, sp = 0.5 + Math.random() * 2.0;
        this.particles.push({
          x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, colour: colour
        });
      }
    },

    tick: function (dt) {
      this.pulse += dt;
      var p = this.particles;
      for (var i = p.length - 1; i >= 0; i--) {
        var q = p[i];
        q.x += q.vx * dt * 60;
        q.y += q.vy * dt * 60;
        q.vy += 0.05;
        q.life -= dt * 1.5;
        if (q.life <= 0) p.splice(i, 1);
      }
    },

    arrowPath: function (ctx, cx, cy, d, size) {
      var s = size;
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.55);
      ctx.lineTo(cx, cy - s * 0.5);
      ctx.moveTo(cx - s * 0.45, cy - s * 0.05);
      ctx.lineTo(cx, cy - s * 0.55);
      ctx.lineTo(cx + s * 0.45, cy - s * 0.05);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(d * Math.PI / 2);
      ctx.translate(-cx, -cy);
      ctx.stroke();
      ctx.restore();
    },

    draw: function (ctx, puz, st, opts) {
      var th = this.def();
      var L = this.layout, cell = L.cell;
      var o = opts || {};
      var t = this.pulse;
      var head = st.path[st.path.length - 1];
      ctx.clearRect(0, 0, cell * puz.cols, cell * puz.rows);

      ctx.clearRect(0, 0, cell * puz.cols, cell * puz.rows);
      for (var j = 0; j < puz.n; j++) {
        var cx0 = (j % puz.cols) * cell, cy0 = ((j / puz.cols) | 0) * cell;
        var ins = Math.max(1.5, cell * 0.035), rr = cell * 0.24;
        if (puz.blocked[j]) {
          ctx.fillStyle = th.blocked;
          ctx.beginPath();
          ctx.arc(cx0 + cell / 2, cy0 + cell / 2, cell * 0.10, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        var counts = st.counts[j];
        ctx.save();
        if (counts > 0) {
          var g = ctx.createLinearGradient(cx0, cy0, cx0 + cell, cy0 + cell);
          g.addColorStop(0, th.hot);
          g.addColorStop(1, th.warm);
          ctx.fillStyle = g;
          ctx.globalAlpha = 0.16 + 0.10 * Math.min(2, counts);
          this.roundRect(ctx, cx0 + ins, cy0 + ins, cell - ins * 2, cell - ins * 2, rr);
          ctx.fill();
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = j === head ? th.trail : th.hot;
          ctx.lineWidth = j === head ? Math.max(2, cell * 0.055) : Math.max(1, cell * 0.028);
          ctx.shadowColor = th.hot;
          ctx.shadowBlur = j === head ? 18 : 8;
          this.roundRect(ctx, cx0 + ins, cy0 + ins, cell - ins * 2, cell - ins * 2, rr);
          ctx.stroke();
        } else {
          ctx.fillStyle = th.tile;
          this.roundRect(ctx, cx0 + ins, cy0 + ins, cell - ins * 2, cell - ins * 2, rr);
          ctx.fill();
          ctx.strokeStyle = th.tileEdge;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // hint flashes
      for (var h = 0; h < this.hint.length; h++) {
        var hi = this.hint[h];
        var hc = this.center(hi, puz);
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 6 + h);
        ctx.strokeStyle = th.gold;
        ctx.lineWidth = Math.max(2, cell * 0.06);
        ctx.shadowColor = th.gold;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(hc.x, hc.y, cell * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // the line itself
      var path = st.path;
      if (path.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = th.trail;
        ctx.shadowColor = th.hot;
        ctx.shadowBlur = 18;
        ctx.lineWidth = Math.max(3, cell * 0.26);
        ctx.beginPath();
        var started = false;
        for (var k = 0; k < path.length; k++) {
          var p = this.center(path[k], puz);
          if (k > 0) {
            var prev = path[k - 1];
            if (puz.portal[prev] === path[k]) {
              // jump: a short stub out of the portal, then a dotted link
              started = false;
              var pp = this.center(prev, puz);
              var ang = Math.atan2(p.y - pp.y, p.x - pp.x);
              ctx.moveTo(pp.x + Math.cos(ang) * cell * 0.22, pp.y + Math.sin(ang) * cell * 0.22);
              ctx.lineTo(pp.x + Math.cos(ang) * cell * 0.34, pp.y + Math.sin(ang) * cell * 0.34);
              ctx.stroke();
              ctx.save();
              ctx.setLineDash([cell * 0.09, cell * 0.14]);
              ctx.globalAlpha = 0.55;
              ctx.lineWidth = Math.max(1.5, cell * 0.09);
              ctx.beginPath();
              ctx.moveTo(pp.x, pp.y);
              ctx.lineTo(p.x, p.y);
              ctx.stroke();
              ctx.restore();
              ctx.beginPath();
              ctx.moveTo(p.x - Math.cos(ang) * cell * 0.20, p.y - Math.sin(ang) * cell * 0.20);
              continue;
            }
          }
          if (!started) { ctx.moveTo(p.x, p.y); started = true; }
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.restore();

        // head marker
        var hp = this.center(head, puz);
        ctx.save();
        ctx.fillStyle = th.text;
        ctx.shadowColor = th.hot;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(hp.x, hp.y, Math.max(2.5, cell * 0.09), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // portals
      for (var pi = 0; pi < puz.portals.length; pi++) {
        var pair = puz.portals[pi];
        for (var s = 0; s < 2; s++) {
          var c1 = this.center(pair[s], puz);
          ctx.save();
          ctx.strokeStyle = th.warm;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = Math.max(1.5, cell * 0.05);
          var rad = cell * (0.24 + 0.05 * Math.sin(t * 3 + s * Math.PI));
          ctx.beginPath();
          ctx.arc(c1.x, c1.y, rad, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.arc(c1.x, c1.y, rad * 1.45, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2x tiles
      for (var di = 0; di < puz.double.length; di++) {
        var dcell = puz.double[di];
        var dc = this.center(dcell, puz);
        var full = st.counts[dcell] >= 2;
        ctx.save();
        ctx.strokeStyle = full ? th.gold : th.text;
        ctx.globalAlpha = full ? 0.95 : 0.45;
        ctx.lineWidth = Math.max(1.2, cell * 0.035);
        ctx.beginPath();
        ctx.arc(dc.x, dc.y, cell * 0.30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(dc.x, dc.y, cell * 0.20, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // waypoints
      for (var wi = 0; wi < puz.waypoints.length; wi++) {
        var w = puz.waypoints[wi];
        var wc = this.center(w.i, puz);
        var done = st.progress >= w.n;
        ctx.save();
        ctx.fillStyle = done ? th.gold : th.text;
        ctx.globalAlpha = done ? 0.95 : 0.8;
        ctx.font = '600 ' + Math.round(cell * 0.34) + 'px Fredoka, Pretendard, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(w.n), wc.x, wc.y + cell * 0.01);
        ctx.restore();
      }

      // arrows
      for (var ai = 0; ai < puz.arrows.length; ai++) {
        var ar = puz.arrows[ai];
        var ac = this.center(ar.i, puz);
        ctx.save();
        ctx.strokeStyle = st.counts[ar.i] > 0 ? th.bg : th.text;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = Math.max(2, cell * 0.05);
        ctx.lineCap = 'round';
        this.arrowPath(ctx, ac.x, ac.y, ar.d, cell * 0.55);
        ctx.restore();
      }

      // start tile
      var sc = this.center(puz.start, puz);
      ctx.save();
      var glow = 0.55 + 0.25 * Math.sin(t * 4);
      ctx.strokeStyle = th.hot;
      ctx.globalAlpha = glow;
      ctx.lineWidth = Math.max(1.5, cell * 0.05);
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, cell * 0.34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = th.hot;
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, cell * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // particles
      var ps = this.particles;
      for (var qi = 0; qi < ps.length; qi++) {
        var q = ps[qi];
        ctx.save();
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = q.colour;
        ctx.beginPath();
        ctx.arc(q.x, q.y, Math.max(1, cell * 0.055 * q.life), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // "won" wash
      if (o.won) {
        ctx.save();
        ctx.globalAlpha = 0.10 + 0.06 * Math.sin(t * 3);
        ctx.fillStyle = th.hot;
        ctx.fillRect(0, 0, cell * puz.cols, cell * puz.rows);
        ctx.restore();
      }
    }
  };

  global.Render = Render;
  global.TP_SKINS = SKINS;
})(window);
