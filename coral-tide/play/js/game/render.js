/* Coral Tide — canvas board renderer. */
(function (global) {
  'use strict';

  var canvas = null, ctx = null, dpr = 1;
  var m = { cell: 40, pad: 10, n: 5, size: 240 };
  var pulse = 0, highlight = null, flash = 0;

  function theme() {
    var id = (global.Store && Store.data && Store.data.theme) || 'reef';
    var list = (global.META && META.themes) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0] || { bg: '#04141c', bg2: '#08242e', board: '#0b2f3d', cell: '#0a2734',
      accent: '#4fe3d0', accent2: '#ff8a5c', sand: '#f6dcb0', deep: '#062028', ink: '#04202a' };
  }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function metrics() {
    return { cell: m.cell, pad: m.pad, n: m.n };
  }

  function point(x, y) {
    return [m.pad + (x + 0.5) * m.cell, m.pad + (y + 0.5) * m.cell];
  }

  function resize() {
    if (!canvas) return;
    var host = canvas.parentElement;
    var w = host.clientWidth || 320;
    var h = host.clientHeight || w;
    var side = Math.min(w, h);
    var board = Math.max(160, Math.min(side, 620));
    m.n = (global.Game && Game.stage && Game.stage.size) || 5;
    m.pad = Math.max(6, Math.round(board * 0.035));
    m.cell = Math.floor((board - m.pad * 2) / m.n);
    m.size = m.cell * m.n + m.pad * 2;
    dpr = Math.min(global.devicePixelRatio || 1, 3);
    canvas.style.width = m.size + 'px';
    canvas.style.height = m.size + 'px';
    canvas.width = Math.round(m.size * dpr);
    canvas.height = Math.round(m.size * dpr);
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function draw() {
    if (!ctx || !global.Game || !Game.stage) return;
    var t = theme();
    var n = m.n, c = m.cell, pad = m.pad;
    ctx.clearRect(0, 0, m.size, m.size);

    // board plate
    var g = ctx.createLinearGradient(0, 0, m.size, m.size);
    g.addColorStop(0, t.board);
    g.addColorStop(1, t.bg2);
    ctx.fillStyle = g;
    roundRect(ctx, 0, 0, m.size, m.size, Math.max(10, c * 0.24));
    ctx.fill();

    var v = Game.values;
    var comps = Game.islandRims();
    var pools = Game.poolCells();
    var now = (global.performance ? performance.now() : Date.now());
    pulse = (now % 1600) / 1600;

    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var i = y * n + x;
        var px = pad + x * c, py = pad + y * c;
        var inset = Math.max(1.5, c * 0.055);
        var state = v[i];
        var locked = Game.isLocked(i);
        var fill, stroke = null;

        if (state === Rules.OCEAN) {
          fill = t.deep;
        } else if (state === Rules.ISLAND) {
          fill = t.sand;
        } else {
          fill = t.cell;
        }
        ctx.fillStyle = fill;
        roundRect(ctx, px + inset, py + inset, c - inset * 2, c - inset * 2, Math.max(3, c * 0.18));
        ctx.fill();

        if (state === Rules.UNKNOWN && !locked) {
          ctx.strokeStyle = 'rgba(255,255,255,0.05)';
          ctx.lineWidth = 1;
          roundRect(ctx, px + inset + 0.5, py + inset + 0.5, c - inset * 2 - 1, c - inset * 2 - 1, Math.max(3, c * 0.18));
          ctx.stroke();
        }

        // water stripples
        if (state === Rules.OCEAN) {
          ctx.strokeStyle = 'rgba(120,220,235,' + (locked ? 0.16 : 0.10) + ')';
          ctx.lineWidth = Math.max(1, c * 0.03);
          ctx.beginPath();
          for (var w2 = 0; w2 < 2; w2++) {
            var wy = py + c * (0.38 + w2 * 0.26);
            ctx.moveTo(px + c * 0.24, wy);
            ctx.quadraticCurveTo(px + c * 0.5, wy - c * 0.08, px + c * 0.76, wy);
          }
          ctx.stroke();
        }

        if (locked) {
          ctx.strokeStyle = state === Rules.OCEAN ? 'rgba(140,200,215,0.35)' : 'rgba(255,180,120,0.5)';
          ctx.lineWidth = Math.max(1, c * 0.035);
          ctx.beginPath();
          for (var hh = -1; hh <= 1; hh++) {
            ctx.moveTo(px + inset + hh * c * 0.5, py + c - inset);
            ctx.lineTo(px + c - inset + hh * c * 0.5, py + inset);
          }
          ctx.save();
          ctx.beginPath();
          roundRect(ctx, px + inset, py + inset, c - inset * 2, c - inset * 2, Math.max(3, c * 0.18));
          ctx.clip();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // completed island rims
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var ci = 0; ci < comps.length; ci++) {
      var comp = comps[ci];
      ctx.strokeStyle = comp.done ? t.accent : 'rgba(255,255,255,0.10)';
      ctx.lineWidth = comp.done ? Math.max(2, c * 0.075) : 1;
      ctx.globalAlpha = comp.done ? (0.55 + 0.35 * Math.sin(pulse * Math.PI * 2)) : 1;
      for (var k = 0; k < comp.edges.length; k++) {
        var e = comp.edges[k];
        ctx.beginPath();
        ctx.moveTo(e[0], e[1]);
        ctx.lineTo(e[2], e[3]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // coral dots on island cells without clues
    for (var di = 0; di < v.length; di++) {
      if (v[di] !== Rules.ISLAND || Game.isClue(di)) continue;
      var dx = pad + (di % n) * c + c / 2, dy = pad + Math.floor(di / n) * c + c / 2;
      ctx.fillStyle = t.accent2;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(1.8, c * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // pearls
    for (var qi = 0; qi < Game.stage.clues.length; qi++) {
      var clue = Game.stage.clues[qi];
      var cx2 = pad + clue.x * c + c / 2, cy2 = pad + clue.y * c + c / 2;
      var rr = c * 0.30;
      var grd = ctx.createRadialGradient(cx2 - rr * 0.4, cy2 - rr * 0.5, rr * 0.2, cx2, cy2, rr);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(1, Game.clueDone(clue) ? '#bff4ea' : '#e9f2f7');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(cx2, cy2, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = Game.clueDone(clue) ? t.accent : 'rgba(6,40,52,0.35)';
      ctx.lineWidth = Math.max(1.5, c * 0.05);
      ctx.stroke();
      ctx.fillStyle = t.ink || '#04202a';
      ctx.font = '600 ' + Math.round(c * 0.40) + 'px Fredoka, Pretendard, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(clue.n), cx2, cy2 + c * 0.015);
    }

    // 2x2 pool warning
    if (pools.length) {
      var a2 = 0.30 + 0.45 * Math.sin(pulse * Math.PI * 2);
      for (var pi = 0; pi < pools.length; pi++) {
        var pc2 = pools[pi];
        var pxx = pad + pc2.x * c, pyy = pad + pc2.y * c;
        ctx.strokeStyle = 'rgba(255,90,110,' + a2.toFixed(3) + ')';
        ctx.lineWidth = Math.max(2, c * 0.06);
        roundRect(ctx, pxx + c * 0.06, pyy + c * 0.06, c * 1.88, c * 1.88, Math.max(4, c * 0.2));
        ctx.stroke();
      }
    }

    // hint marker
    if (highlight) {
      var hx = pad + (highlight % n) * c, hy = pad + Math.floor(highlight / n) * c;
      ctx.strokeStyle = t.accent;
      ctx.globalAlpha = 0.45 + 0.45 * Math.sin(pulse * Math.PI * 2);
      ctx.lineWidth = Math.max(2, c * 0.09);
      roundRect(ctx, hx + 2, hy + 2, c - 4, c - 4, Math.max(4, c * 0.2));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function setHighlight(i) {
    highlight = i;
    draw();
  }

  global.Render = {
    init: function (el) { canvas = el; resize(); },
    resize: resize,
    draw: draw,
    metrics: metrics,
    point: point,
    setHighlight: setHighlight,
    get canvas() { return canvas; }
  };
})(this);
