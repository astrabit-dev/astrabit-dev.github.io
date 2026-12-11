/* Beacon Grid — the board: beacons, light beams, marks, boosters, combo. */
(function (global) {
  'use strict';

  var G = {
    stage: null, p: null, bulbs: [], marks: [], fixedSet: {},
    daily: false, startStamp: 0, elapsed: 0, timer: null,
    combo: 0, bestCombo: 0, feverUntil: 0, lastPlace: 0,
    hintsUsed: 0, boostersUsed: 0, mistakes: 0, snapshots: [],
    solved: false, cells: [], L: null, conflictSet: {}, clueGot: {},
    hintCell: null
  };
  var el = {};

  function $(id) { return document.getElementById(id); }

  function cache() {
    el.board = $('board');
    el.time = $('hud-time');
    el.combo = $('hud-combo');
    el.title = $('game-title');
    el.world = $('game-world');
    el.rule = $('hud-rule');
    el.chip = $('stage-chip');
    el.hint = $('hint-banner');
    el.fever = $('fever');
    el.lit = $('hud-lit');
    el.bulbsN = $('hud-beacons');
    el.badge = { hint: $('badge-hint'), check: $('badge-check'), autoX: $('badge-autoX') };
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
    G.bulbs = [];
    G.marks = [];
    G.solved = false;
    G.daily = !!daily;
    G.combo = 0; G.bestCombo = 0; G.feverUntil = 0;
    G.hintsUsed = 0; G.boostersUsed = 0; G.mistakes = 0;
    G.snapshots = [];
    G.hintCell = null;
    G.fixedSet = {};
    G.p.fixed.forEach(function (f) { G.fixedSet[f] = true; G.bulbs.push(f); });
    G.elapsed = 0;
    G.startStamp = Date.now();
    G.lastPlace = Date.now();
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);

    el.title.textContent = daily ? t('daily_n', { n: (Rules.dailyIndex() + 1) }) : t('stage_n', { n: id });
    el.world.textContent = daily ? t('daily_title') : worldName(stage.world);
    el.rule.textContent = G.p.glass.some(function (g) { return g; }) ? t('rule_glass')
      : (G.p.fixed.length ? t('rule_anchor') : t('rule_base'));
    el.chip.textContent = stage.size + '×' + stage.size + ' · ' + G.p.placeable.length;
    el.combo.textContent = '';
    el.fever.classList.remove('on');
    el.time.textContent = '0:00';
    buildBoard();
    refresh();
    syncBadges();
    return true;
  }

  function worldName(wid) {
    var worlds = Rules.worlds();
    for (var i = 0; i < worlds.length; i++) if (worlds[i].id === wid) {
      return I18n.lang === 'ko' ? worlds[i].name_ko : worlds[i].name_en;
    }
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
      d.setAttribute('aria-label', 'cell');
      bindCell(d, i);
      el.board.appendChild(d);
      G.cells.push(d);
    }
  }

  function bindCell(node, i) {
    var pressTimer = null, longPressed = false;
    node.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      longPressed = false;
      pressTimer = setTimeout(function () { longPressed = true; toggleMark(i); }, 430);
    });
    function clear() { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } }
    node.addEventListener('pointerup', function (e) {
      clear();
      if (longPressed) return;
      e.preventDefault();
      tap(i);
    });
    node.addEventListener('pointerleave', clear);
    node.addEventListener('pointercancel', clear);
    node.addEventListener('contextmenu', function (e) { e.preventDefault(); toggleMark(i); });
  }

  /* ---------- board paint ---------- */
  function refresh() {
    var p = G.p;
    G.L = Rules.litMap(p, G.bulbs);
    var bad = Rules.conflicts(p, G.bulbs);
    G.conflictSet = {};
    bad.forEach(function (pair) { G.conflictSet[pair[0]] = true; G.conflictSet[pair[1]] = true; });
    G.clueGot = {};
    Object.keys(p.clue).forEach(function (w) {
      var got = Rules.adjacent(p, Number(w)).filter(function (j) { return G.L.set[j]; }).length;
      G.clueGot[w] = got;
    });
    for (var i = 0; i < p.n; i++) paint(i);
    syncHud();
  }

  function paint(i) {
    var d = G.cells[i];
    if (!d) return;
    var p = G.p;
    d.className = 'cell';
    d.innerHTML = '';
    if (p.wall[i]) {
      d.classList.add('pillar');
      if (p.clue[i] !== undefined) {
        d.classList.add('clue');
        var got = G.clueGot[i] || 0;
        if (got === p.clue[i]) d.classList.add('ok');
        else if (got > p.clue[i]) d.classList.add('over');
        var s = document.createElement('span');
        s.className = 'num';
        s.textContent = String(p.clue[i]);
        d.appendChild(s);
      } else {
        d.classList.add('blank');
      }
      if (G.hintCell === i) d.classList.add('hint-cell');
      return;
    }
    if (p.glass[i]) d.classList.add('glass');
    var isBulb = G.L && G.L.set[i];
    if (isBulb) {
      d.classList.add('bulb');
      if (G.fixedSet[i]) d.classList.add('fixed');
      if (G.conflictSet[i]) d.classList.add('conflict');
      var b = document.createElement('span');
      b.className = 'lamp';
      d.appendChild(b);
    } else {
      if (G.L && G.L.lit[i]) d.classList.add('lit');
      if (G.L && G.L.hray[i]) d.classList.add('beam-h');
      if (G.L && G.L.vray[i]) d.classList.add('beam-v');
      if (G.marks[i]) {
        d.classList.add('marked');
        var x = document.createElement('span');
        x.className = 'xmark';
        x.textContent = '×';
        d.appendChild(x);
      }
    }
    if (G.hintCell === i) d.classList.add('hint-cell');
  }

  /* ---------- actions ---------- */
  function snapshot() {
    G.snapshots.push({ bulbs: G.bulbs.slice(), marks: G.marks.slice(), mistakes: G.mistakes });
    if (G.snapshots.length > 80) G.snapshots.shift();
  }

  function tap(i) {
    if (!G.p || G.solved) return false;
    var p = G.p;
    if (p.wall[i]) {
      if (p.clue[i] !== undefined) { Sound.mark(); G.hintCell = i; paint(i); setTimeout(function () { G.hintCell = null; paint(i); }, 500); }
      return false;
    }
    if (p.glass[i]) { showHint(t('glass_locked')); Sound.conflict(); return false; }
    if (G.fixedSet[i]) { showHint(t('fixed_locked')); Sound.mark(); return false; }

    var at = G.bulbs.indexOf(i);
    snapshot();
    if (at >= 0) {
      G.bulbs.splice(at, 1);
      Sound.remove();
      Sound.vibrate(6);
    } else {
      G.bulbs.push(i);
      if (G.marks[i]) G.marks[i] = 0;
      Sound.place(G.combo);
      Sound.vibrate(8);
    }
    afterChange(i, at < 0);
    return true;
  }

  function toggleMark(i) {
    if (!G.p || G.solved) return false;
    var p = G.p;
    if (p.wall[i] || p.glass[i] || G.fixedSet[i]) return false;
    if (G.bulbs.indexOf(i) >= 0) return false;
    snapshot();
    G.marks[i] = G.marks[i] ? 0 : 1;
    Sound.mark();
    Sound.vibrate(4);
    paint(i);
    syncHud();
    checkEnd();
    return true;
  }

  function afterChange(i, placed) {
    var p = G.p;
    var beforeOk = {};
    Object.keys(G.clueGot).forEach(function (w) { beforeOk[w] = G.clueGot[w] === p.clue[w]; });
    refresh();
    var fresh = 0;
    Object.keys(p.clue).forEach(function (w) {
      var ok = G.clueGot[w] === p.clue[w];
      if (ok && !beforeOk[w]) fresh++;
    });
    if (placed) {
      if (G.conflictSet[i]) {
        G.mistakes++;
        G.combo = 0;
        Sound.conflict();
        Sound.vibrate(40);
        showHint(t('check_conflict'));
        var node = G.cells[i];
        if (node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
      } else if (fresh) {
        G.combo += fresh;
        G.bestCombo = Math.max(G.bestCombo, G.combo);
        if (G.combo > 1) el.combo.textContent = t('combo_n', { n: G.combo });
        Sound.clue();
        Sound.chain(fresh);
        if (G.combo >= 6 && Date.now() > G.feverUntil) enterFever();
      }
      wave(i);
    }
    Store.noteQuest('beacons', placed ? 1 : 0);
    checkEnd();
  }

  function wave(i) {
    var p = G.p, r0 = p.row[i], c0 = p.col[i];
    var cells = Rules.rayCells(p, i);
    for (var k = 0; k < cells.length; k++) {
      (function (t, dist) {
        var node = G.cells[t];
        if (!node) return;
        node.classList.remove('wave');
        void node.offsetWidth;
        node.style.animationDelay = (dist * 26) + 'ms';
        node.classList.add('wave');
        setTimeout(function () { node.classList.remove('wave'); node.style.animationDelay = ''; }, dist * 26 + 520);
      })(cells[k], Math.abs(p.row[cells[k]] - r0) + Math.abs(p.col[cells[k]] - c0));
    }
  }

  function enterFever() {
    G.feverUntil = Date.now() + 8000;
    el.fever.classList.add('on');
    Sound.fever();
    if (global.UI) UI.toast(t('fever_on'));
    setTimeout(function () { if (Date.now() >= G.feverUntil) el.fever.classList.remove('on'); }, 8100);
  }

  function tick() {
    if (G.solved) return;
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    if (el.time) el.time.textContent = fmt(G.elapsed);
    if (G.feverUntil && Date.now() > G.feverUntil) { G.feverUntil = 0; el.fever.classList.remove('on'); }
    if (G.combo && Date.now() - G.lastPlace > 14000) { G.combo = 0; if (el.combo) el.combo.textContent = ''; }
  }

  function litCount() {
    if (!G.L) return 0;
    var p = G.p, n = 0;
    for (var i = 0; i < p.n; i++) if (!p.wall[i] && G.L.lit[i]) n++;
    return n;
  }

  function syncHud() {
    var p = G.p;
    if (el.lit) el.lit.textContent = t('puzzle_of', { a: litCount(), b: Rules.litTotal(p) });
    if (el.bulbsN) el.bulbsN.textContent = G.bulbs.length + ' ' + t('beacons_label');
  }

  function syncBadges() {
    if (!el.badge) return;
    ['hint', 'check', 'autoX'].forEach(function (k) {
      if (el.badge[k]) el.badge[k].textContent = Store.booster(k);
    });
  }

  function checkEnd() {
    if (G.solved || !G.p) return;
    if (!Rules.solved(G.p, G.bulbs)) return;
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
    if (G.mistakes === 0 && G.boostersUsed === 0 && G.elapsed <= par) stars = 3;
    if (G.elapsed <= par * 1.8 || G.mistakes <= 1) stars = Math.max(stars, 2);
    var glassLit = G.p.glass.filter(function (g, idx) { return g && G.L.lit[idx]; }).length;
    var coins = 16 + stars * 10 + (G.daily ? 18 : 0) + Math.min(8, glassLit * 2);
    if (Date.now() < G.feverUntil) coins = Math.round(coins * 1.5);
    Store.addCoins(coins);
    var rec = Store.recordClear(G.stage.id, stars, G.elapsed, G.daily, G.hintsUsed);
    Store.addStat('clears', 1);
    Store.addStat('stars', stars);
    Store.addStat('beacons', G.bulbs.length);
    Store.addStat('glass', glassLit);
    if (G.mistakes === 0 && G.boostersUsed === 0) Store.addStat('perfect', 1);
    if (G.hintsUsed === 0) Store.addStat('hintless', 1);
    Store.noteQuest('clear', 1);
    Store.noteQuest('stars', stars);
    if (G.daily) Store.noteQuest('daily', 1);
    Store.save();
    if (global.UI && UI.onWin) {
      UI.onWin(G.stage, {
        stars: stars, time: G.elapsed, coins: coins, daily: G.daily,
        newBest: rec.best === G.elapsed, mistakes: G.mistakes, beacons: G.bulbs.length
      });
    }
  }

  /* ---------- boosters ---------- */
  function useBooster(kind) {
    if (G.solved || !G.p) return false;
    if (kind === 'hint') return useHint();
    if (kind === 'check') return useCheck();
    if (kind === 'autoX') return useAutoX();
    return false;
  }

  function useHint() {
    var h = Rules.hint(G.stage, G.bulbs, markedCells());
    if (!h) { showHint(t('hint_none')); return false; }
    if (!Store.useBooster('hint')) { askForBooster('hint'); return false; }
    G.boostersUsed++;
    G.hintsUsed++;
    snapshot();
    if (h.value === 1) {
      G.bulbs.push(h.cell);
      G.marks[h.cell] = 0;
      G.lastPlace = Date.now();
      Sound.hint();
      showHint('★ ' + t('beacon_placed'));
      refresh();
      wave(h.cell);
    } else {
      G.marks[h.cell] = 1;
      Sound.hint();
      showHint('× ' + t('auto_x_done'));
      refresh();
    }
    G.hintCell = h.cell;
    setTimeout(function () {
      if (G.hintCell === h.cell) { G.hintCell = null; paint(h.cell); }
    }, 2200);
    syncBadges();
    checkEnd();
    return true;
  }

  function useCheck() {
    var p = G.p;
    var bad = Rules.conflicts(p, G.bulbs);
    var errs = Rules.clueErrors(p, G.bulbs);
    var logic = Rules.propagate(p, G.bulbs, markedCells());
    if (!logic.ok) {
      Sound.conflict();
      Sound.vibrate(30);
      showHint('× ' + t('check_bad'));
      return true;
    }
    if (bad.length || errs.length) {
      if (!Store.useBooster('check')) { askForBooster('check'); return false; }
      G.boostersUsed++;
      bad.forEach(function (pair) {
        pair.forEach(function (c) {
          var node = G.cells[c];
          if (node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
        });
      });
      errs.forEach(function (e) { G.hintCell = e.wall; paint(e.wall); });
      setTimeout(function () { G.hintCell = null; refresh(); }, 1800);
      showHint(bad.length ? t('check_conflict') : t('check_clue'));
      Sound.conflict();
      syncBadges();
      return true;
    }
    Sound.clue();
    showHint('✓ ' + t('check_ok'));
    return true;
  }

  function useAutoX() {
    var p = G.p;
    var r = Rules.propagate(p, G.bulbs, markedCells());
    if (!r.ok) { showHint(t('check_bad')); return false; }
    var todo = [];
    for (var i = 0; i < p.n; i++) {
      if (p.placeable.indexOf(i) >= 0 && r.state[i] === 0 && !G.marks[i]) todo.push(i);
    }
    if (!todo.length) { showHint(t('hint_none')); return false; }
    if (!Store.useBooster('autoX')) { askForBooster('autoX'); return false; }
    G.boostersUsed++;
    snapshot();
    todo.forEach(function (i) { G.marks[i] = 1; });
    Sound.scanX ? Sound.scanX() : Sound.mark();
    showHint('× ' + t('auto_x_done'));
    refresh();
    syncBadges();
    checkEnd();
    return true;
  }

  function markedCells() {
    var out = [];
    for (var i = 0; i < G.marks.length; i++) if (G.marks[i]) out.push(i);
    return out;
  }

  function askForBooster(kind) {
    if (!global.UI || !UI.askBooster) return;
    UI.askBooster(kind, function (granted) {
      Store.addBooster(kind, 1);
      syncBadges();
      if (granted) useBooster(kind);
    });
  }

  function undo() {
    var st = G.snapshots.pop();
    if (!st) { showHint(t('no_actions')); return false; }
    G.bulbs = st.bulbs;
    G.marks = st.marks;
    G.mistakes = st.mistakes;
    G.combo = 0;
    if (el.combo) el.combo.textContent = '';
    refresh();
    Sound.back();
    return true;
  }

  function stop() {
    if (G.timer) clearInterval(G.timer);
    G.timer = null;
  }

  global.Game = {
    state: G,
    start: start,
    stop: stop,
    tap: tap,
    toggleMark: toggleMark,
    useBooster: useBooster,
    undo: undo,
    syncBadges: syncBadges,
    syncHud: syncHud,
    refresh: refresh,
    paint: paint,
    fmt: fmt,
    litCount: litCount
  };
})(window);
