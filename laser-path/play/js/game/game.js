/* Laser Path — the board: mirrors, rocks, crystals, the beam, boosters. */
(function (global) {
  'use strict';

  var G = {
    stage: null, p: null, state: {}, mode: 'mirror',
    daily: false, startStamp: 0, elapsed: 0, timer: null,
    conflicts: 0, hintsUsed: 0, boostersUsed: 0, snapshots: [],
    solved: false, cells: [], res: null, ghost: null, ghostUntil: 0,
    hintCell: null, frame: 0, phase: 0
  };
  var el = {};

  function $(id) { return document.getElementById(id); }

  function cache() {
    el.board = $('board');
    el.canvas = $('beam-canvas');
    el.wrap = $('board-wrap');
    el.time = $('hud-time');
    el.title = $('game-title');
    el.world = $('game-world');
    el.chip = $('stage-chip');
    el.hint = $('hint-banner');
    el.fever = $('fever');
    el.progress = $('hud-progress');
    el.crystals = $('hud-crystals');
    el.badge = { guide: $('badge-guide'), scan: $('badge-scan'), warp: $('badge-warp') };
  }

  function fmt(sec) {
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function showHint(text) {
    if (!el.hint) return;
    el.hint.textContent = text;
    el.hint.classList.add('on');
    clearTimeout(showHint.tid);
    showHint.tid = setTimeout(function () { el.hint.classList.remove('on'); }, 2200);
  }

  function start(id, daily) {
    cache();
    var stage = Rules.get(id, daily);
    if (!stage) return false;
    G.stage = stage;
    G.p = Rules.parse(stage);
    G.state = {};
    G.solved = false;
    G.daily = !!daily;
    G.conflicts = 0; G.hintsUsed = 0; G.boostersUsed = 0;
    G.snapshots = []; G.hintCell = null; G.ghost = null; G.ghostUntil = 0;
    G.elapsed = 0;
    G.startStamp = Date.now();
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);

    el.title.textContent = daily ? t('daily_n', { n: (Rules.dailyIndex() + 1) }) : t('stage_n', { n: id });
    el.world.textContent = daily ? t('daily_title') : worldName(stage.world);
    el.chip.textContent = stage.size + '×' + stage.size + ' · ' + t('slots_n', { n: G.p.slots.length });
    el.time.textContent = '0:00';
    buildBoard();
    refresh();
    syncBadges();
    startPaint();
    return true;
  }

  function worldName(wid) {
    var worlds = Rules.worlds();
    for (var i = 0; i < worlds.length; i++) if (worlds[i].id === wid) {
      return I18n.lang === 'ko' ? worlds[i].name_ko : worlds[i].name_en;
    }
    return '';
  }

  function glyphFor(i) {
    var c = G.p.map.charAt(i);
    if (c === '#') return '';
    if (c === '*') return '◆';
    if (c === 'G') return '◇';
    if (c === '?') return G.state[i] ? G.state[i] : '·';
    if (c === '/' || c === '\\') return c;
    if (Rules.emit[c]) return { N: '▲', S: '▼', E: '▶', W: '◀' }[Rules.emit[c]];
    return '';
  }

  function buildBoard() {
    var p = G.p, size = p.size;
    el.board.innerHTML = '';
    el.board.style.gridTemplateColumns = 'repeat(' + size + ',1fr)';
    el.board.className = 'board size-' + size;
    G.cells = [];
    for (var i = 0; i < p.n; i++) {
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'cell';
      d.dataset.i = i;
      d.textContent = glyphFor(i);
      bindCell(d, i);
      el.board.appendChild(d);
      G.cells.push(d);
    }
  }

  function bindCell(node, i) {
    node.addEventListener('pointerup', function (e) {
      e.preventDefault();
      tap(i);
    });
  }

  function typeOf(i) {
    var c = G.p.map.charAt(i);
    if (c === '?') return 'slot';
    if (c === '#') return 'rock';
    if (c === '*') return 'crystal';
    if (c === 'G') return 'gate';
    if (c === '/' || c === '\\') return 'mirror';
    if (Rules.emit[c]) return 'emitter';
    return 'floor';
  }

  /* ---------- board paint ---------- */
  function refresh() {
    if (!G.p) return;
    G.res = Rules.trace(G.stage, G.state, true);
    for (var i = 0; i < G.p.n; i++) paint(i);
    syncHud();
  }

  function paint(i) {
    var d = G.cells[i];
    if (!d) return;
    var t0 = typeOf(i);
    var cls = 'cell ' + t0;
    if (t0 === 'slot') cls += G.state[i] ? ' set' : ' open';
    if (t0 === 'crystal' && G.res && G.res.lit[i]) cls += ' lit';
    if (G.hintCell === i) cls += ' hint-cell';
    d.className = cls;
    d.textContent = glyphFor(i);
  }

  function syncHud() {
    var set = 0, i;
    for (i = 0; i < G.p.slots.length; i++) if (G.state[G.p.slots[i]]) set++;
    var lit = 0;
    for (i = 0; i < G.p.crystals.length; i++) if (G.res.lit[G.p.crystals[i]]) lit++;
    if (el.progress) el.progress.textContent = t('mirrors_of', { a: set, b: G.p.slots.length });
    if (el.crystals) el.crystals.textContent = t('crystals_of', { a: lit, b: G.p.crystals.length });
  }

  function syncBadges() {
    if (!el.badge) return;
    ['guide', 'scan', 'warp'].forEach(function (k) {
      if (el.badge[k]) el.badge[k].textContent = Store.booster(k);
    });
  }

  /* ---------- snapping a wrong mirror ---------- */
  function alive() {
    return Rules.countSolutions(G.stage, G.state, 1).length > 0;
  }

  function tap(i) {
    if (!G.p || G.solved) return false;
    if (typeOf(i) !== 'slot') return false;
    var prev = G.state[i];
    G.snapshots.push({ state: cloneState(), conflicts: G.conflicts });
    if (G.snapshots.length > 90) G.snapshots.shift();
    var next = prev === '/' ? '\\' : '/';
    G.state[i] = next;
    Sound.mirror(G.phase);
    Sound.vibrate(8);
    refresh();
    if (!alive()) {
      G.conflicts++;
      Sound.conflict();
      Sound.vibrate(36);
      showHint(t('warn_dead'));
      shake(i);
    } else if (G.res.openAt < 0 && G.res.visited[i]) {
      Sound.beam();
      wave(i);
    }
    checkEnd();
    return true;
  }

  function cloneState() {
    var out = {};
    for (var k in G.state) if (Object.prototype.hasOwnProperty.call(G.state, k)) out[k] = G.state[k];
    return out;
  }

  function shake(i) {
    var node = G.cells[i];
    if (!node) return;
    node.classList.remove('shake');
    void node.offsetWidth;
    node.classList.add('shake');
    setTimeout(function () { node.classList.remove('shake'); }, 340);
  }

  function wave(i) {
    var node = G.cells[i];
    if (!node) return;
    node.classList.remove('wave');
    void node.offsetWidth;
    node.classList.add('wave');
    setTimeout(function () { node.classList.remove('wave'); }, 520);
  }

  function tick() {
    if (G.solved) return;
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    if (el.time) el.time.textContent = fmt(G.elapsed);
    if (G.ghostUntil && Date.now() > G.ghostUntil) { G.ghost = null; G.ghostUntil = 0; }
  }

  function checkEnd() {
    if (G.solved || !G.p) return;
    var set = 0;
    for (var i = 0; i < G.p.slots.length; i++) if (G.state[G.p.slots[i]]) set++;
    if (set < G.p.slots.length) return;
    if (!Rules.solved(G.stage, G.state)) return;
    win();
  }

  function win() {
    G.solved = true;
    if (G.timer) clearInterval(G.timer);
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    Sound.win();
    Sound.vibrate(24);
    var par = G.stage.par || 100;
    var stars = 1;
    if (G.boostersUsed === 0 && G.elapsed <= par) stars = 3;
    if (G.elapsed <= par * 1.8 || G.boostersUsed <= 1) stars = Math.max(stars, 2);
    var coins = 18 + stars * 12 + (G.daily ? 20 : 0) + Math.min(12, Math.round(G.p.slots.length * 1.5));
    Store.addCoins(coins);
    var rec = Store.recordClear(G.stage.id, stars, G.elapsed, G.daily, G.hintsUsed);
    Store.addStat('clears', 1);
    Store.addStat('stars', stars);
    Store.addStat('mirrors', G.p.slots.length);
    if (G.conflicts === 0 && G.boostersUsed === 0) Store.addStat('perfect', 1);
    if (G.hintsUsed === 0) Store.addStat('hintless', 1);
    Store.noteQuest('clear', 1);
    Store.noteQuest('stars', stars);
    Store.noteQuest('mirrors', G.p.slots.length);
    if (G.daily) Store.noteQuest('daily', 1);
    Store.save();
    setTimeout(function () { refresh(); }, 30);
    if (global.UI && UI.onWin) {
      UI.onWin(G.stage, {
        stars: stars, time: G.elapsed, coins: coins, daily: G.daily,
        newBest: rec.best === G.elapsed, conflicts: G.conflicts,
        mirrors: G.p.slots.length
      });
    }
  }

  /* ---------- boosters ---------- */
  function useBooster(kind) {
    if (G.solved || !G.p) return false;
    if (kind === 'guide') return useGuide();
    if (kind === 'scan') return useScan();
    if (kind === 'warp') return useWarp();
    return false;
  }

  function useGuide() {
    var h = Rules.hint(G.stage, G.state);
    if (!h) { showHint(t('hint_none')); return false; }
    if (!Store.useBooster('guide')) { askForBooster('guide'); return false; }
    G.boostersUsed++;
    G.hintsUsed++;
    G.snapshots.push({ state: cloneState(), conflicts: G.conflicts });
    G.state[h.cell] = h.value;
    G.hintCell = h.cell;
    Sound.hint();
    refresh();
    showHint(t('guide_done'));
    setTimeout(function () { if (G.hintCell === h.cell) { G.hintCell = null; paint(h.cell); } }, 2200);
    syncBadges();
    checkEnd();
    return true;
  }

  function useScan() {
    if (!Store.useBooster('scan')) { askForBooster('scan'); return false; }
    G.boostersUsed++;
    var res = G.res;
    G.ghost = res.openAt >= 0 ? res.openAt : null;
    G.ghostUntil = Date.now() + 4000;
    Sound.scan();
    showHint(G.ghost !== null ? t('scan_done') : t('scan_full'));
    syncBadges();
    return true;
  }

  function useWarp() {
    if (!Store.useBooster('warp')) { askForBooster('warp'); return false; }
    G.boostersUsed++;
    G.snapshots.push({ state: cloneState(), conflicts: G.conflicts });
    G.state = {};
    refresh();
    Sound.back();
    showHint(t('warp_done'));
    syncBadges();
    return true;
  }

  function askForBooster(kind) {
    if (!global.UI || !UI.askBooster) return;
    UI.askBooster(kind, function () {
      Store.addBooster(kind, 1);
      syncBadges();
      useBooster(kind);
    });
  }

  function undo() {
    var st = G.snapshots.pop();
    if (!st) { showHint(t('no_actions')); return false; }
    G.state = st.state;
    G.conflicts = st.conflicts;
    refresh();
    Sound.back();
    return true;
  }

  /* ---------- the beam, drawn on a canvas over the cells ---------- */
  function centers() {
    var out = [];
    for (var i = 0; i < G.cells.length; i++) {
      var r = G.cells[i].getBoundingClientRect();
      out.push([r.left + r.width / 2, r.top + r.height / 2, r.width]);
    }
    return out;
  }

  function draw() {
    var cv = el.canvas;
    if (!cv || !G.p) return;
    var rect = el.wrap.getBoundingClientRect();
    var dpr = global.devicePixelRatio || 1;
    var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!G.res) return;
    var cs = centers();
    if (!cs.length) return;
    var cw = cs[0][2];
    var pulse = 0.72 + 0.28 * Math.sin(G.phase / 6);
    var accent = getComputedStyle(document.getElementById('app')).getPropertyValue('--accent').trim() || '#5ef2d6';

    function stroke(path, width, alpha, color) {
      if (!path || path.length < 2) return;
      ctx.beginPath();
      for (var k = 0; k < path.length; k++) {
        var x = path[k][0] - rect.left, y = path[k][1] - rect.top;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color || accent;
      ctx.lineWidth = width;
      ctx.shadowColor = color || accent;
      ctx.shadowBlur = 14 * pulse;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    var beams = (G.res.beams || []).map(function (b) {
      return b.map(function (pt) { return cs[pt[0]]; });
    });
    beams.forEach(function (path) {
      stroke(path, Math.max(3, cw * 0.20), 0.22);
      stroke(path, Math.max(1.4, cw * 0.075), 0.95);
      stroke(path, Math.max(0.7, cw * 0.028), 1, '#ffffff');
    });

    // ghost preview: the two ways the blocked mirror could send the beam
    if (G.ghost !== null && G.ghost !== undefined && Date.now() < G.ghostUntil) {
      var idx = G.ghost;
      ['/', '\\'].forEach(function (v, n) {
        var trial = cloneState();
        trial[idx] = v;
        var r2 = Rules.trace(G.stage, trial, true);
        (r2.beams || []).forEach(function (b) {
          stroke(b.map(function (pt) { return cs[pt[0]]; }), Math.max(1.2, cw * 0.06), 0.35,
                 n === 0 ? '#ffd166' : '#7aa8ff');
        });
      });
    }

    // light the emitter and the gate a little
    ctx.globalAlpha = 1;
  }

  function startPaint() {
    if (G.frame) return;
    function loop() {
      G.frame = 0;
      if (UI && UI.screen !== 'game') return;
      G.phase++;
      draw();
      G.frame = global.requestAnimationFrame(loop);
    }
    G.frame = global.requestAnimationFrame(loop);
  }

  function stopPaint() {
    if (G.frame) { global.cancelAnimationFrame(G.frame); G.frame = 0; }
  }

  function stop() {
    if (G.timer) clearInterval(G.timer);
    G.timer = null;
    stopPaint();
  }

  global.Game = {
    state: G,
    start: start,
    stop: stop,
    tap: tap,
    useBooster: useBooster,
    undo: undo,
    syncBadges: syncBadges,
    syncHud: syncHud,
    refresh: refresh,
    paint: paint,
    draw: draw,
    fmt: fmt,
    typeOf: typeOf
  };
})(window);
