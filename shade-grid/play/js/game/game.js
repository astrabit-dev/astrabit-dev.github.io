/* Shade Grid — the board: digits, shades, kept cells, warnings, boosters. */
(function (global) {
  'use strict';

  var U = -1, K = 0, S = 1;
  var G = {
    stage: null, p: null, marks: [], mode: 'cycle',
    daily: false, startStamp: 0, elapsed: 0, timer: null,
    combo: 0, bestCombo: 0, feverUntil: 0, lastMove: 0,
    hintsUsed: 0, boostersUsed: 0, mistakes: 0, snapshots: [],
    solved: false, cells: [], warnShade: {}, warnDup: {}, warnCut: {},
    hintCell: null, resolved: 0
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
    el.progress = $('hud-progress');
    el.shades = $('hud-shades');
    el.badge = { shade: $('badge-shade'), keep: $('badge-keep'), check: $('badge-check') };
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
    G.marks = new Array(G.p.n).fill(U);
    G.solved = false;
    G.daily = !!daily;
    G.combo = 0; G.bestCombo = 0; G.feverUntil = 0;
    G.hintsUsed = 0; G.boostersUsed = 0; G.mistakes = 0;
    G.snapshots = []; G.hintCell = null; G.resolved = 0;
    G.elapsed = 0;
    G.startStamp = Date.now();
    G.lastMove = Date.now();
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);

    el.title.textContent = daily ? t('daily_n', { n: (Rules.dailyIndex() + 1) }) : t('stage_n', { n: id });
    el.world.textContent = daily ? t('daily_title') : worldName(stage.world);
    el.rule.textContent = t('rule_base');
    el.chip.textContent = stage.size + '×' + stage.size + ' · ' + t('digits_n', { n: stage.size });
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
      d.textContent = String(p.val[i]);
      d.setAttribute('aria-label', 'cell ' + p.val[i]);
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
    node.addEventListener('contextmenu', function (e) { e.preventDefault(); toggleKeep(i); });
  }

  /* ---------- board paint ---------- */
  function refresh() {
    var p = G.p;
    var shades = shadesOf(), keeps = keepsOf();
    G.warnShade = {}; G.warnDup = {}; G.warnCut = {};
    Rules.shadeConflicts(p, shades).forEach(function (pair) {
      G.warnShade[pair[0]] = true; G.warnShade[pair[1]] = true;
    });
    Rules.duplicateKeeps(p, keeps).forEach(function (bad) {
      bad.cells.forEach(function (c) { G.warnDup[c] = true; });
    });
    if (keeps.length > 1) {
      var comps = Rules.components(p, keeps);
      if (comps.length > 1) {
        comps.sort(function (a, b) { return b.length - a.length; });
        for (var ci = 1; ci < comps.length; ci++) {
          comps[ci].forEach(function (c) { G.warnCut[c] = true; });
        }
      }
    }
    for (var i = 0; i < p.n; i++) paint(i);
    syncHud();
  }

  function paint(i) {
    var d = G.cells[i];
    if (!d) return;
    var p = G.p, st = G.marks[i];
    d.className = 'cell';
    if (st === S) d.classList.add('shaded');
    else if (st === K) d.classList.add('kept');
    if (G.warnShade[i]) d.classList.add('warn-shade');
    if (G.warnDup[i] || G.warnCut[i]) d.classList.add('warn-dup');
    if (G.hintCell === i) d.classList.add('hint-cell');
  }

  /* ---------- actions ---------- */
  function shadesOf() {
    var out = [];
    for (var i = 0; i < G.marks.length; i++) if (G.marks[i] === S) out.push(i);
    return out;
  }
  function keepsOf() {
    var out = [];
    for (var i = 0; i < G.marks.length; i++) if (G.marks[i] === K) out.push(i);
    return out;
  }

  function snapshot() {
    G.snapshots.push({ marks: G.marks.slice(), mistakes: G.mistakes });
    if (G.snapshots.length > 80) G.snapshots.shift();
  }

  function setMode(mode) {
    G.mode = mode === 'shade' || mode === 'keep' ? mode : 'cycle';
    document.querySelectorAll('[data-action="mode"]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.id === G.mode);
    });
    return G.mode;
  }

  function tap(i) {
    if (!G.p || G.solved) return false;
    var cur = G.marks[i], next;
    if (G.mode === 'shade') next = cur === S ? U : S;
    else if (G.mode === 'keep') next = cur === K ? U : K;
    else next = cur === U ? S : (cur === S ? K : U);
    if (next === cur) return false;
    snapshot();
    G.marks[i] = next;
    if (next === S) { Sound.place(G.combo); Sound.vibrate(8); }
    else if (next === K) { Sound.mark(); Sound.vibrate(6); }
    else Sound.remove();
    afterChange(i, next);
    return true;
  }

  function toggleKeep(i) {
    if (!G.p || G.solved) return false;
    snapshot();
    G.marks[i] = G.marks[i] === K ? U : K;
    Sound.mark();
    afterChange(i, G.marks[i]);
    return true;
  }

  function groupStats() {
    var p = G.p, out = [];
    for (var li = 0; li < p.lines.length; li++) {
      var groups = p.groups[li];
      for (var g = 0; g < groups.length; g++) {
        var cells = groups[g].cells;
        if (cells.length < 2) continue;
        var keeps = 0, unknown = 0;
        for (var c = 0; c < cells.length; c++) {
          if (G.marks[cells[c]] === K) keeps++;
          else if (G.marks[cells[c]] === U) unknown++;
        }
        out.push({ line: li, v: groups[g].v, cells: cells, keeps: keeps, unknown: unknown,
                   done: unknown === 0 && keeps === 1 });
      }
    }
    return out;
  }

  function afterChange(i, value) {
    var p = G.p;
    var before = G.resolved;
    var all = groupStats();
    G.resolved = all.filter(function (g) { return g.done; }).length;
    refresh();
    var fresh = G.resolved - before;
    var shades = shadesOf(), keeps = keepsOf();
    var badShade = Rules.shadeConflicts(p, shades).length > 0;
    var badDup = Rules.duplicateKeeps(p, keeps).length > 0;
    if (value === S || value === K) {
      if (badShade || badDup) {
        G.mistakes++;
        G.combo = 0;
        Sound.conflict();
        Sound.vibrate(38);
        showHint(badShade ? t('warn_adjacent') : t('warn_duplicate'));
        var node = G.cells[i];
        if (node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
      } else if (fresh > 0) {
        G.combo += fresh;
        G.bestCombo = Math.max(G.bestCombo, G.combo);
        if (G.combo > 1) el.combo.textContent = t('combo_n', { n: G.combo });
        Sound.clue();
        Sound.chain(fresh);
        wave(i);
        if (G.combo >= 6 && Date.now() > G.feverUntil) enterFever();
      } else {
        wave(i);
      }
    }
    if (value === S) Store.noteQuest('shades', 1);
    checkEnd();
  }

  function wave(i) {
    var p = G.p;
    var cells = [i].concat(p.adj[i]);
    for (var k = 0; k < cells.length; k++) {
      (function (t) {
        var node = G.cells[t];
        if (!node) return;
        node.classList.remove('wave');
        void node.offsetWidth;
        node.classList.add('wave');
        setTimeout(function () { node.classList.remove('wave'); }, 520);
      })(cells[k]);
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
    if (G.combo && Date.now() - G.lastMove > 16000) { G.combo = 0; if (el.combo) el.combo.textContent = ''; }
  }

  function decidedCount() {
    var n = 0;
    for (var i = 0; i < G.marks.length; i++) if (G.marks[i] !== U) n++;
    return n;
  }

  function syncHud() {
    if (el.progress) el.progress.textContent = t('decided_of', { a: decidedCount(), b: G.p.n });
    if (el.shades) el.shades.textContent = shadesOf().length + ' ' + t('shaded_label');
  }

  function syncBadges() {
    if (!el.badge) return;
    ['shade', 'keep', 'check'].forEach(function (k) {
      if (el.badge[k]) el.badge[k].textContent = Store.booster(k);
    });
  }

  function checkEnd() {
    if (G.solved || !G.p) return;
    if (decidedCount() < G.p.n) return;
    if (!Rules.solved(G.p, keepsOf(), shadesOf())) return;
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
    var shaded = shadesOf().length;
    var coins = 16 + stars * 10 + (G.daily ? 18 : 0) + Math.min(10, Math.round(shaded / 3));
    if (Date.now() < G.feverUntil) coins = Math.round(coins * 1.5);
    Store.addCoins(coins);
    var rec = Store.recordClear(G.stage.id, stars, G.elapsed, G.daily, G.hintsUsed);
    Store.addStat('clears', 1);
    Store.addStat('stars', stars);
    Store.addStat('shades', shaded);
    if (G.mistakes === 0 && G.boostersUsed === 0) Store.addStat('perfect', 1);
    if (G.hintsUsed === 0) Store.addStat('hintless', 1);
    Store.noteQuest('clear', 1);
    Store.noteQuest('stars', stars);
    if (G.daily) Store.noteQuest('daily', 1);
    Store.save();
    if (global.UI && UI.onWin) {
      UI.onWin(G.stage, {
        stars: stars, time: G.elapsed, coins: coins, daily: G.daily,
        newBest: rec.best === G.elapsed, mistakes: G.mistakes, shades: shaded
      });
    }
  }

  /* ---------- boosters ---------- */
  function useBooster(kind) {
    if (G.solved || !G.p) return false;
    if (kind === 'shade') return useHintValue(S, kind);
    if (kind === 'keep') return useHintValue(K, kind);
    if (kind === 'check') return useCheck();
    return false;
  }

  function provable(value) {
    var p = G.p;
    var r = Rules.propagate(p, shadesOf(), keepsOf());
    if (!r.ok) return null;
    for (var i = 0; i < p.n; i++) {
      if (r.state[i] === value && G.marks[i] !== value) return i;
    }
    return null;
  }

  function useHintValue(value, kind) {
    var cell = provable(value);
    if (cell === null) { showHint(t('hint_none')); return false; }
    if (!Store.useBooster(kind)) { askForBooster(kind); return false; }
    G.boostersUsed++;
    G.hintsUsed++;
    snapshot();
    G.marks[cell] = value;
    G.lastMove = Date.now();
    Sound.hint();
    showHint((value === S ? '■ ' : '○ ') + t(value === S ? 'shade_done' : 'keep_done'));
    G.hintCell = cell;
    afterChange(cell, value);
    setTimeout(function () {
      if (G.hintCell === cell) { G.hintCell = null; paint(cell); }
    }, 2200);
    syncBadges();
    checkEnd();
    return true;
  }

  function useCheck() {
    var p = G.p, shades = shadesOf(), keeps = keepsOf();
    var badShade = Rules.shadeConflicts(p, shades);
    var badDup = Rules.duplicateKeeps(p, keeps);
    if (!badShade.length && !badDup.length) {
      Sound.clue();
      showHint('✓ ' + t('check_ok'));
      return true;
    }
    if (!Store.useBooster('check')) { askForBooster('check'); return false; }
    G.boostersUsed++;
    var marks = [];
    badShade.forEach(function (pair) { marks = marks.concat(pair); });
    badDup.forEach(function (bad) { marks = marks.concat(bad.cells); });
    marks.forEach(function (c) {
      var node = G.cells[c];
      if (node) { node.classList.remove('shake'); void node.offsetWidth; node.classList.add('shake'); }
    });
    G.hintCell = marks[0];
    paint(marks[0]);
    setTimeout(function () { G.hintCell = null; refresh(); }, 1800);
    showHint(badShade.length ? t('check_conflict') : t('check_duplicate'));
    Sound.conflict();
    syncBadges();
    return true;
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
    G.marks = st.marks;
    G.mistakes = st.mistakes;
    G.combo = 0;
    if (el.combo) el.combo.textContent = '';
    G.resolved = groupStats().filter(function (g) { return g.done; }).length;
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
    toggleKeep: toggleKeep,
    setMode: setMode,
    useBooster: useBooster,
    undo: undo,
    syncBadges: syncBadges,
    syncHud: syncHud,
    refresh: refresh,
    paint: paint,
    fmt: fmt,
    shadesOf: shadesOf,
    keepsOf: keepsOf
  };
})(window);
