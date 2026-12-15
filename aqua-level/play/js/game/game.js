/* Aqua Level — the tank board: water, marks, valves, boosters, ripples. */
(function (global) {
  'use strict';

  var G = {
    stage: null, p: null, water: {}, mark: {}, mode: 'water',
    daily: false, startStamp: 0, elapsed: 0, timer: null,
    conflicts: 0, hintsUsed: 0, boostersUsed: 0, snapshots: [],
    solved: false, cells: [], auto: {}, audit: null, hintCell: null,
    frame: 0, phase: 0, combo: 0, bestCombo: 0, drag: false, lastCell: -1,
    ripples: [], bubbles: [], flash: 0, checkCells: {}
  };
  var el = {};

  function $(id) { return document.getElementById(id); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function cache() {
    el.board = $('board');
    el.canvas = $('water-canvas');
    el.wrap = $('board-wrap');
    el.time = $('hud-time');
    el.title = $('game-title');
    el.world = $('game-world');
    el.chip = $('stage-chip');
    el.hint = $('hint-banner');
    el.fever = $('fever');
    el.progress = $('hud-progress');
    el.rule = $('hud-rule');
    el.tank = $('hud-tanks');
    el.badge = { fill: $('badge-fill'), empty: $('badge-empty'), check: $('badge-check') };
    el.modeRow = $('mode-row');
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
    showHint.tid = setTimeout(function () { el.hint.classList.remove('on'); }, 2400);
  }

  function start(id, daily) {
    cache();
    var stage = Rules.get(id, daily);
    if (!stage) return false;
    G.stage = stage;
    G.p = Rules.parse(stage);
    G.water = {};
    G.mark = {};
    for (var gi = 0; gi < G.p.n; gi++) {
      var gv = G.p.given.charAt(gi);
      if (gv === '1') G.water[gi] = 1;
      else if (gv === '0') G.mark[gi] = 1;
    }
    G.mode = 'water';
    G.solved = false;
    G.daily = !!daily;
    G.conflicts = 0; G.hintsUsed = 0; G.boostersUsed = 0;
    G.snapshots = []; G.hintCell = null; G.checkCells = {};
    G.combo = 0; G.bestCombo = 0; G.ripples = []; G.bubbles = []; G.flash = 0;
    G.elapsed = 0;
    G.startStamp = Date.now();
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);

    el.title.textContent = daily ? t('daily_n', { n: (Rules.dailyIndex() + 1) }) : t('stage_n', { n: id });
    el.world.textContent = daily ? t('daily_title') : worldName(stage.world);
    el.chip.textContent = stage.size + '×' + stage.size + ' · ' + t('tanks_n', { n: tankCount() });
    el.time.textContent = '0:00';
    buildBoard();
    setMode('water');
    refresh();
    syncBadges();
    startPaint();
    return true;
  }

  function tankCount() {
    var seen = {};
    for (var i = 0; i < G.p.map.length; i++) seen[G.p.map.charAt(i)] = 1;
    return Object.keys(seen).length;
  }

  function worldName(wid) {
    var worlds = Rules.worlds();
    for (var i = 0; i < worlds.length; i++) if (worlds[i].id === wid) {
      return I18n.lang === 'ko' ? worlds[i].name_ko : worlds[i].name_en;
    }
    return '';
  }

  function tankHue(letter) {
    var code = letter.charCodeAt(0);
    var hues = [188, 206, 172, 258, 32, 150, 218, 96, 280, 44, 236, 130];
    return hues[code % hues.length];
  }

  /* ---------- board ---------- */
  function buildBoard() {
    var p = G.p, size = p.size;
    el.board.innerHTML = '';
    el.board.className = 'board size-' + size;
    el.board.style.gridTemplateColumns = 'repeat(' + (size + 1) + ', 1fr)';
    G.cells = new Array(p.n);
    var corner = document.createElement('div');
    corner.className = 'clue corner';
    corner.textContent = '';
    el.board.appendChild(corner);
    var c, r, i;
    for (c = 0; c < size; c++) {
      var cc = document.createElement('div');
      cc.className = 'clue clue-col';
      cc.dataset.col = c;
      cc.textContent = p.cc[c];
      el.board.appendChild(cc);
    }
    var valveSet = {};
    for (i = 0; i < (G.stage.valves || []).length; i++) {
      var a = G.stage.valves[i][0], b = G.stage.valves[i][1];
      valveSet[Math.min(a, b) + ':' + Math.max(a, b)] = 1;
    }
    G.valveSet = valveSet;
    for (r = 0; r < size; r++) {
      var rc = document.createElement('div');
      rc.className = 'clue clue-row';
      rc.dataset.row = r;
      rc.textContent = p.rc[r];
      el.board.appendChild(rc);
      for (c = 0; c < size; c++) {
        i = r * size + c;
        var d = document.createElement('button');
        d.type = 'button';
        d.className = 'cell';
        d.dataset.i = i;
        d.style.setProperty('--tank', tankHue(p.map.charAt(i)));
        var inner = document.createElement('span');
        inner.className = 'wash';
        d.appendChild(inner);
        var glyph = document.createElement('span');
        glyph.className = 'glyph';
        d.appendChild(glyph);
        edgeClasses(d, r, c);
        bindCell(d, i);
        el.board.appendChild(d);
        G.cells[i] = d;
      }
    }
    el.board.onpointermove = function (e) {
      if (!G.drag) return;
      var node = e.target && e.target.closest ? e.target.closest('.cell') : null;
      if (!node) return;
      var idx = parseInt(node.dataset.i, 10);
      if (isNaN(idx) || idx === G.lastCell) return;
      G.lastCell = idx;
      apply(idx);
    };
  }

  function edgeClasses(node, r, c) {
    var p = G.p, size = p.size, i = r * size + c, letter = p.map.charAt(i);
    function other(rr, cc2) {
      if (rr < 0 || rr >= size || cc2 < 0 || cc2 >= size) return null;
      return rr * size + cc2;
    }
    var up = other(r - 1, c), dn = other(r + 1, c), lf = other(r, c - 1), rt = other(r, c + 1);
    if (up === null || p.map.charAt(up) !== letter) node.className += ' bt';
    if (dn === null || p.map.charAt(dn) !== letter) node.className += ' bb';
    if (lf === null || p.map.charAt(lf) !== letter) node.className += ' bl';
    if (rt === null || p.map.charAt(rt) !== letter) node.className += ' br';
    if (up !== null && G.valveSet[i + ':' + up]) node.className += ' vt';
    if (dn !== null && G.valveSet[i + ':' + dn]) node.className += ' vb';
    if (lf !== null && G.valveSet[lf + ':' + i]) node.className += ' vl';
    if (rt !== null && G.valveSet[i + ':' + rt]) node.className += ' vr';
  }

  function givenOf(i) {
    var g = G.p.given.charAt(i);
    return g === '1' ? 1 : (g === '0' ? 0 : null);
  }

  function bindCell(node, i) {
    node.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      G.drag = true;
      G.lastCell = i;
      apply(i);
    });
    node.addEventListener('pointerup', function (e) {
      e.preventDefault();
      G.drag = false;
    });
    node.addEventListener('pointerenter', function () {
      if (!G.drag || G.lastCell === i) return;
      G.lastCell = i;
      apply(i);
    });
  }

  function endDrag() { G.drag = false; G.lastCell = -1; }

  function setMode(mode) {
    G.mode = mode;
    if (!el.modeRow) el.modeRow = $('mode-row');
    if (!el.modeRow) return;
    var btns = el.modeRow.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].dataset.id === mode);
    if (el.rule) el.rule.textContent = t('mode_' + mode + '_hint');
  }

  /* ---------- state ---------- */
  function cloneWater() { var o = {}; for (var k in G.water) if (has(G.water, k)) o[k] = 1; return o; }
  function cloneMark() { var o = {}; for (var k in G.mark) if (has(G.mark, k)) o[k] = 1; return o; }

  function snapshot() {
    G.snapshots.push({ water: cloneWater(), mark: cloneMark(), conflicts: G.conflicts, combo: G.combo });
    if (G.snapshots.length > 90) G.snapshots.shift();
  }

  function rowCellsOf(cell) {
    var p = G.p, ci = p.compOf[cell], r = Math.floor(cell / p.size);
    return p.rowCells[ci][r];
  }

  function fillRow(cell) {
    var cells = rowCellsOf(cell), changed = false;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (givenOf(c) === 0) return { changed: false, blocked: c };
      if (!G.water[c]) { G.water[c] = 1; changed = true; }
      delete G.mark[c];
    }
    return { changed: changed, blocked: -1 };
  }

  function clearRow(cell) {
    var cells = rowCellsOf(cell), changed = false;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (givenOf(c) !== null) continue;
      if (G.water[c]) { delete G.water[c]; changed = true; }
      if (G.mark[c]) { delete G.mark[c]; changed = true; }
    }
    return changed;
  }

  function apply(cell) {
    if (!G.p || G.solved) return;
    if (givenOf(cell) !== null) { showHint(t('locked_cell')); return; }
    snapshot();
    var changed = false;
    if (G.mode === 'water') {
      var res = fillRow(cell);
      if (res.blocked >= 0) { showHint(t('locked_cell')); return; }
      changed = res.changed;
      if (changed) { Sound.drop(G.phase); Sound.vibrate(8); ripple(cell); }
    } else if (G.mode === 'mark') {
      if (G.water[cell]) { showHint(t('already_water')); return; }
      if (G.mark[cell]) delete G.mark[cell]; else G.mark[cell] = 1;
      changed = true;
      Sound.mark();
      Sound.vibrate(6);
    } else {
      changed = clearRow(cell);
      if (G.mark[cell]) { delete G.mark[cell]; changed = true; }
      if (changed) Sound.erase();
    }
    if (!changed) return;
    refresh();
    auditFeedback();
    checkEnd();
  }

  function refresh() {
    if (!G.p) return;
    G.audit = Rules.check(G.stage, G.water, G.mark);
    computeAuto();
    for (var i = 0; i < G.p.n; i++) paint(i);
    paintClues();
    syncHud();
  }

  function computeAuto() {
    G.auto = {};
    if (!Store.data.settings.assist) return;
    var p = G.p, size = p.size, r, c, i;
    for (r = 0; r < size; r++) {
      if (G.audit.rowCount[r] !== p.rc[r]) continue;
      for (c = 0; c < size; c++) {
        i = r * size + c;
        if (!G.water[i] && !G.mark[i] && givenOf(i) === null) G.auto[i] = 1;
      }
    }
    for (c = 0; c < size; c++) {
      if (G.audit.colCount[c] !== p.cc[c]) continue;
      for (r = 0; r < size; r++) {
        i = r * size + c;
        if (!G.water[i] && !G.mark[i] && givenOf(i) === null) G.auto[i] = 1;
      }
    }
  }

  function isSurface(i) {
    var p = G.p, size = p.size, r = Math.floor(i / size);
    if (r === 0) return true;
    var up = i - size;
    return !G.water[up];
  }

  function paint(i) {
    var d = G.cells[i];
    if (!d) return;
    var p = G.p;
    var cls = 'cell';
    if (G.water[i]) cls += ' water';
    if (G.water[i] && isSurface(i)) cls += ' surface';
    if (G.mark[i]) cls += ' marked';
    if (G.auto[i]) cls += ' auto-mark';
    var g = givenOf(i);
    if (g !== null) cls += ' given' + (g === 1 ? ' given-water' : ' given-empty');
    if (G.hintCell === i) cls += ' hint-cell';
    if (G.checkCells[i]) cls += ' flagged';
    if (G.audit) {
      if (G.audit.floating.indexOf(p.compOf[i]) >= 0) cls += ' float-warn';
      if (G.audit.clash.indexOf(i) >= 0) cls += ' clash';
    }
    d.className = cls;
    var glyph = d.querySelector('.glyph');
    if (glyph) glyph.textContent = G.mark[i] ? '×' : (g === 0 ? '×' : (g === 1 ? '◇' : (G.auto[i] ? '·' : '')));
  }

  function paintClues() {
    var p = G.p, size = p.size;
    var rows = el.board.querySelectorAll('.clue-row');
    var cols = el.board.querySelectorAll('.clue-col');
    for (var r = 0; r < rows.length; r++) {
      var over = G.audit && G.audit.rowOver.indexOf(r) >= 0;
      var done = G.audit && G.audit.rowCount[r] === p.rc[r];
      rows[r].className = 'clue clue-row' + (over ? ' over' : done ? ' done' : '');
      rows[r].textContent = p.rc[r];
    }
    for (var c = 0; c < cols.length; c++) {
      var o2 = G.audit && G.audit.colOver.indexOf(c) >= 0;
      var d2 = G.audit && G.audit.colCount[c] === p.cc[c];
      cols[c].className = 'clue clue-col' + (o2 ? ' over' : d2 ? ' done' : '');
      cols[c].textContent = p.cc[c];
    }
  }

  function syncHud() {
    var wet = 0, marks = 0, i;
    for (i = 0; i < G.p.n; i++) { if (G.water[i]) wet++; if (G.mark[i]) marks++; }
    if (el.progress) el.progress.textContent = t('water_of', { a: wet, b: Rules.waterTotal(G.stage) });
    if (el.tank) el.tank.textContent = t('marks_n', { n: marks });
  }

  function syncBadges() {
    if (!el.badge) return;
    ['fill', 'empty', 'check'].forEach(function (k) {
      if (el.badge[k]) el.badge[k].textContent = Store.booster(k);
    });
  }

  function auditFeedback() {
    if (!G.audit) return;
    if (G.audit.rowOver.length || G.audit.colOver.length) {
      Sound.conflict();
      showHint(t('warn_over'));
      G.conflicts++;
    } else if (G.audit.floating.length || G.audit.partial.length) {
      Sound.conflict();
      showHint(t('warn_float'));
      G.conflicts++;
    } else if (G.audit.clash.length) {
      showHint(t('warn_clash'));
      G.conflicts++;
    } else {
      var p = G.p;
      var doneRow = G.audit.rowDone.length, doneCol = G.audit.colDone.length;
      if (doneRow + doneCol > 0) {
        G.combo++;
        G.bestCombo = Math.max(G.bestCombo, G.combo);
        if (G.combo >= 3) { Sound.fever(); fever(); }
      }
    }
  }

  function fever() {
    if (!el.fever) return;
    el.fever.classList.add('on');
    clearTimeout(fever.tid);
    fever.tid = setTimeout(function () { el.fever.classList.remove('on'); }, 1400);
  }

  function shake(i) {
    var node = G.cells[i];
    if (!node) return;
    node.classList.remove('shake');
    void node.offsetWidth;
    node.classList.add('shake');
    setTimeout(function () { node.classList.remove('shake'); }, 340);
  }

  function ripple(i) {
    var node = G.cells[i];
    if (!node) return;
    node.classList.remove('wave');
    void node.offsetWidth;
    node.classList.add('wave');
    setTimeout(function () { node.classList.remove('wave'); }, 520);
    G.ripples.push({ cell: i, t: 0 });
  }

  function tick() {
    if (G.solved) return;
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    if (el.time) el.time.textContent = fmt(G.elapsed);
  }

  function checkEnd() {
    if (G.solved || !G.p) return;
    if (!Rules.solved(G.stage, G.water)) return;
    win();
  }

  function win() {
    G.solved = true;
    if (G.timer) clearInterval(G.timer);
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    G.mark = {};
    refresh();
    Sound.win();
    Sound.vibrate(26);
    var par = G.stage.par || 100;
    var stars = 1;
    if (G.boostersUsed === 0 && G.elapsed <= par) stars = 3;
    if (G.elapsed <= par * 1.8 || G.boostersUsed <= 1) stars = Math.max(stars, 2);
    var coins = 18 + stars * 12 + (G.daily ? 20 : 0) + Math.min(14, G.bestCombo * 2);
    Store.addCoins(coins);
    var rec = Store.recordClear(G.stage.id, stars, G.elapsed, G.daily, G.hintsUsed);
    Store.addStat('clears', 1);
    Store.addStat('stars', stars);
    Store.addStat('water', Rules.waterTotal(G.stage));
    Store.addStat('tanks', len(G.stage.comps));
    if (G.conflicts === 0 && G.boostersUsed === 0) Store.addStat('perfect', 1);
    if (G.hintsUsed === 0) Store.addStat('hintless', 1);
    Store.noteQuest('clear', 1);
    Store.noteQuest('stars', stars);
    Store.noteQuest('water', Rules.waterTotal(G.stage));
    if (G.daily) Store.noteQuest('daily', 1);
    Store.save();
    if (global.UI && UI.onWin) {
      UI.onWin(G.stage, {
        stars: stars, time: G.elapsed, coins: coins, daily: G.daily,
        newBest: rec.best === G.elapsed, conflicts: G.conflicts,
        water: Rules.waterTotal(G.stage), combo: G.bestCombo
      });
    }
  }

  function len(a) { return a ? a.length : 0; }

  /* ---------- boosters ---------- */
  function preset() {
    var out = {}, i;
    for (i = 0; i < G.p.n; i++) {
      if (G.water[i]) out[i] = 1;
      else if (G.mark[i]) out[i] = 0;
    }
    return out;
  }

  function useBooster(kind) {
    if (G.solved || !G.p) return false;
    if (kind === 'fill') return useFill();
    if (kind === 'empty') return useEmpty();
    if (kind === 'check') return useCheck();
    return false;
  }

  function useFill() {
    var h = Rules.hint(G.stage, preset(), 1);
    if (!h) { showHint(t('hint_none')); return false; }
    if (!Store.useBooster('fill')) { askForBooster('fill'); return false; }
    G.boostersUsed++; G.hintsUsed++;
    snapshot();
    G.water[h.cell] = 1;
    delete G.mark[h.cell];
    G.hintCell = h.cell;
    Sound.hint();
    ripple(h.cell);
    refresh();
    showHint(t('fill_done'));
    setTimeout(function () { if (G.hintCell === h.cell) { G.hintCell = null; paint(h.cell); } }, 2200);
    syncBadges();
    checkEnd();
    return true;
  }

  function useEmpty() {
    var h = Rules.hint(G.stage, preset(), 0);
    if (!h) { showHint(t('hint_none')); return false; }
    if (!Store.useBooster('empty')) { askForBooster('empty'); return false; }
    G.boostersUsed++; G.hintsUsed++;
    snapshot();
    delete G.water[h.cell];
    G.mark[h.cell] = 1;
    G.hintCell = h.cell;
    Sound.mark();
    refresh();
    showHint(t('empty_done'));
    setTimeout(function () { if (G.hintCell === h.cell) { G.hintCell = null; paint(h.cell); } }, 2200);
    syncBadges();
    checkEnd();
    return true;
  }

  function useCheck() {
    if (!Store.useBooster('check')) { askForBooster('check'); return false; }
    G.boostersUsed++;
    G.checkCells = {};
    var a = G.audit || Rules.check(G.stage, G.water, G.mark);
    var p = G.p, size = p.size, i, r, c;
    if (a.rowOver.length || a.colOver.length) {
      for (i = 0; i < p.n; i++) {
        r = Math.floor(i / size); c = i % size;
        if (a.rowOver.indexOf(r) >= 0 || a.colOver.indexOf(c) >= 0) G.checkCells[i] = 1;
      }
      showHint(t('check_over'));
    } else if (a.floating.length || a.partial.length) {
      for (i = 0; i < p.n; i++) if (a.floating.indexOf(p.compOf[i]) >= 0 || a.partial.indexOf(p.compOf[i]) >= 0) G.checkCells[i] = 1;
      showHint(t('check_float'));
    } else {
      var target = -1;
      for (r = 0; r < size && target < 0; r++) {
        if (a.rowCount[r] === p.rc[r]) {
          for (c = 0; c < size; c++) { i = r * size + c; if (!G.water[i] && !G.mark[i] && givenOf(i) === null) { target = i; break; } }
        }
      }
      for (c = 0; c < size && target < 0; c++) {
        if (a.colCount[c] === p.cc[c]) {
          for (r = 0; r < size; r++) { i = r * size + c; if (!G.water[i] && !G.mark[i] && givenOf(i) === null) { target = i; break; } }
        }
      }
      if (target >= 0) {
        G.checkCells[target] = 1;
        showHint(t('check_open'));
      } else {
        showHint(t('check_clean'));
      }
    }
    Sound.scan();
    refresh();
    syncBadges();
    setTimeout(function () { G.checkCells = {}; refresh(); }, 4000);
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
    G.water = st.water;
    G.mark = st.mark;
    G.conflicts = st.conflicts;
    G.combo = st.combo || 0;
    refresh();
    Sound.back();
    return true;
  }

  /* ---------- water shimmer / bubbles ---------- */
  function centers() {
    var out = [], r;
    for (var i = 0; i < G.cells.length; i++) {
      var b = G.cells[i].getBoundingClientRect();
      out.push([b.left + b.width / 2, b.top + b.height / 2, b.width, b.left, b.top]);
      r = b;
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
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cs = centers();
    if (!cs.length) return;
    var cw = cs[0][2];
    var t0 = G.phase;

    // rising bubbles inside water cells
    if (G.bubbles.length < 26 && Math.random() < 0.30) {
      var pool = [];
      for (var i = 0; i < G.p.n; i++) if (G.water[i]) pool.push(i);
      if (pool.length) {
        var cell = pool[Math.floor(Math.random() * pool.length)];
        G.bubbles.push({ cell: cell, y: 1, r: 0.06 + Math.random() * 0.08, x: 0.2 + Math.random() * 0.6 });
      }
    }
    for (var b = G.bubbles.length - 1; b >= 0; b--) {
      var bb = G.bubbles[b];
      bb.y -= 0.008 + bb.r * 0.02;
      if (bb.y < 0.06) { G.bubbles.splice(b, 1); continue; }
      var c = cs[bb.cell];
      if (!c || !G.water[bb.cell]) { G.bubbles.splice(b, 1); continue; }
      ctx.globalAlpha = 0.42 * bb.y;
      ctx.fillStyle = '#dff6ff';
      ctx.beginPath();
      ctx.arc(c[3] + c[2] * bb.x, c[4] + c[2] * bb.y, Math.max(1, c[2] * bb.r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // surface shimmer on every top edge of a water cell
    var pulse = 0.55 + 0.45 * Math.sin(t0 / 9);
    for (var j = 0; j < G.p.n; j++) {
      if (!G.water[j] || !isSurface(j)) continue;
      var cc = cs[j];
      if (!cc) continue;
      ctx.globalAlpha = 0.35 * pulse;
      ctx.strokeStyle = '#bfefff';
      ctx.lineWidth = Math.max(1, cw * 0.05);
      ctx.beginPath();
      ctx.moveTo(cc[3] + cw * 0.08, cc[4] + cw * 0.09);
      ctx.lineTo(cc[3] + cw * 0.92, cc[4] + cw * 0.09);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // ripple rings after a fill
    for (var k = G.ripples.length - 1; k >= 0; k--) {
      var rp = G.ripples[k];
      rp.t += 0.06;
      var rc = cs[rp.cell];
      if (!rc) { G.ripples.splice(k, 1); continue; }
      if (rp.t > 1) { G.ripples.splice(k, 1); continue; }
      ctx.globalAlpha = (1 - rp.t) * 0.6;
      ctx.strokeStyle = '#a9ecff';
      ctx.lineWidth = Math.max(1, cw * 0.04);
      ctx.beginPath();
      ctx.arc(rc[0], rc[1], cw * (0.30 + rp.t * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }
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
    G.drag = false;
  }

  if (global.addEventListener) global.addEventListener('pointerup', endDrag);
  if (global.addEventListener) global.addEventListener('pointercancel', endDrag);

  global.Game = {
    state: G,
    start: start,
    stop: stop,
    apply: apply,
    setMode: setMode,
    useBooster: useBooster,
    undo: undo,
    syncBadges: syncBadges,
    syncHud: syncHud,
    refresh: refresh,
    draw: draw,
    fmt: fmt,
    preset: preset
  };
})(window);
