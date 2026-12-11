/* Mine Grid — the board: dig, flag, chord, boosters, combo/fever, timer. */
(function (global) {
  'use strict';

  var G = {
    stage: null, b: null, opened: null, flags: null,
    daily: false, mode: 'dig', startStamp: 0, elapsed: 0, timer: null,
    combo: 0, bestCombo: 0, feverUntil: 0, misses: 0, hintsUsed: 0, boostersUsed: 0,
    undoStack: [], solved: false, dead: false, openedCount: 0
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
    el.left = $('hud-left');
    el.badge = { scan: $('badge-scan'), hint: $('badge-hint'), undo: $('badge-undo') };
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
    G.b = Rules.board(stage);
    G.opened = new Array(G.b.n).fill(false);
    G.flags = new Array(G.b.n).fill(0);
    G.daily = !!daily;
    G.mode = 'dig';
    G.misses = 0; G.hintsUsed = 0; G.boostersUsed = 0;
    G.combo = 0; G.bestCombo = 0; G.feverUntil = 0;
    G.undoStack = [];
    G.solved = false; G.dead = false; G.openedCount = 0;
    G.elapsed = 0;
    G.startStamp = Date.now();
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);

    (stage.open || []).forEach(function (i) { G.opened[i] = true; G.openedCount++; });
    // the opening's zero cascade: a 0 clue reveals its whole neighbourhood
    var flood = (stage.open || []).slice();
    while (flood.length) {
      var fc = flood.pop();
      if (G.b.num[fc] !== 0) continue;
      for (var fk = 0; fk < G.b.nb[fc].length; fk++) {
        var fn = G.b.nb[fc][fk];
        if (!G.opened[fn]) { G.opened[fn] = true; G.openedCount++; flood.push(fn); }
      }
    }

    el.title.textContent = daily ? t('daily_n', { n: dailyIndex() + 1 }) : t('stage_n', { n: id });
    el.world.textContent = daily ? t('daily_title') : worldName(stage.world);
    el.rule.textContent = (stage.dbl && stage.dbl.length) ? t('rule_twin') : t('rule_line');
    el.chip.textContent = stage.size + '×' + stage.size + ' · ' + stage.mines;
    el.combo.textContent = '';
    el.fever.classList.remove('on');
    el.time.textContent = '0:00';
    setMode('dig');
    buildBoard();
    syncHud();
    syncBadges();
    return true;
  }

  function dailyIndex() {
    var d = new Date();
    var day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return day % 30;
  }

  function worldName(wid) {
    var worlds = Rules.worlds();
    for (var i = 0; i < worlds.length; i++) if (worlds[i].id === wid) {
      return I18n.lang === 'ko' ? worlds[i].name_ko : worlds[i].name_en;
    }
    return '';
  }

  function buildBoard() {
    var b = G.b, size = b.size;
    el.board.innerHTML = '';
    el.board.style.gridTemplateColumns = 'repeat(' + size + ',1fr)';
    el.board.className = 'board size-' + size;
    el.cells = [];
    for (var i = 0; i < b.n; i++) {
      var d = document.createElement('button');
      d.className = 'cell';
      d.dataset.i = i;
      d.type = 'button';
      d.setAttribute('aria-label', 'tile');
      if (b.dbl[i]) {
        var tw = document.createElement('span');
        tw.className = 'twin';
        tw.textContent = '×2';
        d.appendChild(tw);
      }
      bindCell(d, i);
      el.board.appendChild(d);
      el.cells.push(d);
      paint(i);
    }
  }

  function bindCell(node, i) {
    var pressTimer = null, longPressed = false;
    node.addEventListener('pointerdown', function () {
      longPressed = false;
      pressTimer = setTimeout(function () { longPressed = true; toggleFlag(i); }, 420);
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
    node.addEventListener('contextmenu', function (e) { e.preventDefault(); toggleFlag(i); });
  }

  function setMode(mode) {
    G.mode = mode;
    var btn = $('mode-btn');
    if (btn) btn.innerHTML = mode === 'flag' ? '<span class="flagicon"></span>' : '<span class="doticon"></span>';
    if (btn) btn.classList.toggle('flagging', mode === 'flag');
  }

  function paint(i) {
    var d = el.cells && el.cells[i];
    if (!d) return;
    var b = G.b;
    d.className = 'cell';
    if (b.dbl[i]) d.classList.add('twin-cell');
    var twin = d.querySelector('.twin');
    var old = d.querySelector('.face');
    if (old) old.remove();
    var face = document.createElement('span');
    face.className = 'face';
    if (G.opened[i]) {
      d.classList.add('open');
      if (b.num[i] === 0) d.classList.add('zero');
      if (b.num[i] > 0) {
        face.textContent = String(b.num[i]);
        face.className += ' n' + Math.min(8, b.num[i]);
      }
    } else {
      var f = G.flags[i] || 0;
      if (f > 0) {
        d.classList.add('flagged');
        if (b.dbl[i]) d.classList.add('half');
        var fi = document.createElement('i');
        fi.className = 'flagicon';
        face.appendChild(fi);
        if (b.dbl[i] && f < 2) {
          var half = document.createElement('i');
          half.className = 'halfmark';
          half.textContent = '1';
          d.appendChild(half);
        }
      }
      if (G.dead && b.sol[i] && !(G.flags[i] >= (b.dbl[i] ? 2 : 1))) d.classList.add('reveal-mine');
    }
    if (twin) d.appendChild(twin); else if (b.dbl[i]) { var t2 = document.createElement('span'); t2.className = 'twin'; t2.textContent = '×2'; d.appendChild(t2); }
    d.appendChild(face);
    if (G.hintCell === i) d.classList.add('hint-cell');
    if (G.hintFrom && G.hintFrom.indexOf(i) >= 0) d.classList.add('hint-from');
  }

  function tap(i) {
    if (G.solved || G.dead) return;
    if (G.mode === 'flag') { toggleFlag(i); return; }
    if (G.opened[i]) { chord(i); return; }
    if ((G.flags[i] || 0) > 0) { if (G.b.dbl[i]) { toggleFlag(i); return; } toggleFlag(i); return; }
    dig(i);
  }

  function snapshot() {
    G.undoStack.push({ opened: G.opened.slice(), flags: G.flags.slice(), openedCount: G.openedCount, misses: G.misses });
    if (G.undoStack.length > 60) G.undoStack.shift();
  }

  function toggleFlag(i) {
    if (G.solved || G.dead || G.opened[i]) return;
    snapshot();
    var b = G.b;
    var max = b.dbl[i] ? 2 : 1;
    G.flags[i] = ((G.flags[i] || 0) + 1) % (max + 1);
    Sound.flag(G.flags[i]);
    Sound.vibrate(8);
    paint(i);
    syncHud();
    if (G.flags[i] === 2) {
      var d = el.cells[i];
      if (d) { d.classList.remove('pop'); void d.offsetWidth; d.classList.add('pop'); }
    }
    checkEnd();
  }

  function dig(i) {
    var b = G.b;
    if (b.sol[i]) return boom(i);
    snapshot();
    var batch = reveal(i);
    G.openedCount += batch.length;
    G.combo += 1;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    if (G.combo > 1) { el.combo.textContent = t('combo_n', { n: G.combo }); }
    if (G.combo >= 8 && Date.now() > G.feverUntil) enterFever();
    Sound.open(batch.length);
    Sound.vibrate(6);
    animate(batch);
    Store.noteQuest('cells', batch.length);
    syncHud();
    checkEnd();
  }

  function reveal(start) {
    var b = G.b, out = [], stack = [start];
    var seen = {};
    while (stack.length) {
      var i = stack.pop();
      if (seen[i] || G.opened[i]) continue;
      seen[i] = true;
      if (b.sol[i]) continue;
      G.opened[i] = true;
      G.flags[i] = 0;
      out.push(i);
      if (b.num[i] === 0) {
        for (var k = 0; k < b.nb[i].length; k++) if (!G.opened[b.nb[i][k]]) stack.push(b.nb[i][k]);
      }
    }
    return out;
  }

  function animate(batch) {
    for (var k = 0; k < batch.length; k++) {
      (function (i, k) {
        var d = el.cells[i];
        if (!d) return;
        paint(i);
        d.style.animationDelay = (k * 16) + 'ms';
        d.classList.add('trail');
        setTimeout(function () { d.style.animationDelay = ''; }, k * 16 + 320);
      })(batch[k], k);
    }
    if (batch.length > 3) Sound.chain(batch.length);
  }

  function chord(i) {
    var b = G.b;
    if (b.sol[i]) return;
    var num = b.num[i];
    var flagged = 0, rest = [];
    for (var k = 0; k < b.nb[i].length; k++) {
      var j = b.nb[i][k];
      if (G.opened[j]) continue;
      var full = b.dbl[j] ? 2 : 1;
      if ((G.flags[j] || 0) >= full) flagged += b.w[j];
      else rest.push(j);
    }
    if (flagged !== num || !rest.length) return;
    snapshot();
    var opened = [];
    for (var r = 0; r < rest.length; r++) {
      var c = rest[r];
      if (b.sol[c]) { return boom(c); }
      var batch = reveal(c);
      opened = opened.concat(batch);
      G.openedCount += batch.length;
    }
    if (!opened.length) return;
    G.combo += 2;
    G.bestCombo = Math.max(G.bestCombo, G.combo);
    if (G.combo > 1) el.combo.textContent = t('combo_n', { n: G.combo });
    if (G.combo >= 8 && Date.now() > G.feverUntil) enterFever();
    Sound.chain(opened.length);
    Sound.vibrate(10);
    animate(opened);
    Store.noteQuest('cells', opened.length);
    syncHud();
    checkEnd();
  }

  function boom(i) {
    G.dead = true;
    if (G.timer) clearInterval(G.timer);
    G.combo = 0;
    el.combo.textContent = '';
    G.flags[i] = G.b.dbl[i] ? 2 : 1;
    paint(i);
    var d = el.cells[i];
    if (d) { d.classList.add('boom'); }
    Sound.boom();
    Sound.vibrate(60);
    if (global.UI && UI.onBoom) UI.onBoom(i);
    return false;
  }

  function enterFever() {
    G.feverUntil = Date.now() + 6000;
    el.fever.classList.add('on');
    Sound.fever();
    if (global.UI) UI.toast(t('fever_on'));
    setTimeout(function () { if (Date.now() >= G.feverUntil) el.fever.classList.remove('on'); }, 6100);
  }

  function tick() {
    if (G.solved || G.dead) return;
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    if (el.time) el.time.textContent = fmt(G.elapsed);
    if (G.feverUntil && Date.now() > G.feverUntil) { G.feverUntil = 0; el.fever.classList.remove('on'); }
  }

  function syncHud() {
    var b = G.b, flagged = 0;
    for (var i = 0; i < b.n; i++) flagged += (G.flags[i] || 0);
    if (el.left) el.left.textContent = t('mines_left', { n: Math.max(0, b.total - flagged) });
  }

  function syncBadges() {
    if (!el.badge) return;
    ['scan', 'hint', 'undo'].forEach(function (k) {
      if (el.badge[k]) el.badge[k].textContent = Store.booster(k);
    });
  }

  function checkEnd() {
    if (G.solved || G.dead) return;
    var b = G.b;
    var flagsOk = true;
    for (var i = 0; i < b.n; i++) {
      if (b.sol[i] && (G.flags[i] || 0) < (b.dbl[i] ? 2 : 1)) { flagsOk = false; break; }
    }
    if (!flagsOk) {
      // everything safe open but flags missing: show the gap instead of winning
      if (G.openedCount >= Rules.safeOpenCount(G.stage) && !G.warnedFlags) {
        G.warnedFlags = true;
        showHint(t('wrong_flags'));
      }
      return;
    }
    if (!Rules.solved(G.stage, G.opened, G.flags)) return;
    win();
  }

  function win() {
    G.solved = true;
    if (G.timer) clearInterval(G.timer);
    G.elapsed = Math.floor((Date.now() - G.startStamp) / 1000);
    Sound.win();
    Sound.vibrate(20);
    var par = G.stage.par || 90;
    var stars = 1;
    if (G.misses === 0 && G.boostersUsed === 0 && G.elapsed <= par) stars = 3;
    if (G.elapsed <= par * 1.8 || G.misses <= 2) stars = Math.max(stars, 2);
    var coins = 16 + stars * 10 + (G.daily ? 18 : 0) + (G.stage.dbl && G.stage.dbl.length ? 6 : 0);
    if (Date.now() < G.feverUntil) coins = Math.round(coins * 1.5);
    Store.addCoins(coins);
    var rec = Store.recordClear(G.stage.id, stars, G.elapsed, G.daily, G.hintsUsed);
    Store.addStat('clears', 1);
    Store.addStat('mines', G.b.total);
    Store.addStat('twins', (G.stage.dbl || []).length);
    if (G.misses === 0 && G.boostersUsed === 0) Store.addStat('perfect', 1);
    if (G.hintsUsed === 0) Store.addStat('hintless', 1);
    Store.noteQuest('clear', 1);
    Store.noteQuest('stars', stars);
    if (G.daily) Store.noteQuest('daily', 1);
    Store.save();
    if (global.UI && UI.onWin) {
      UI.onWin(G.stage, { stars: stars, time: G.elapsed, coins: coins, daily: G.daily,
                          newBest: rec.best === G.elapsed, misses: G.misses });
    }
  }

  /* ---- boosters ---- */
  function useBooster(kind) {
    if (G.solved || G.dead) return false;
    if (kind === 'hint') return useHint();
    if (kind === 'scan') return useScan();
    if (kind === 'undo') return useUndo();
    return false;
  }

  function useScan() {
    var b = G.b;
    var target = -1, bestScore = -1;
    for (var i = 0; i < b.n; i++) {
      if (G.opened[i] || b.sol[i]) continue;
      var score = 0;
      for (var k = 0; k < b.nb[i].length; k++) if (G.opened[b.nb[i][k]]) score++;
      if (score > bestScore) { bestScore = score; target = i; }
    }
    if (target < 0) return false;
    if (!Store.useBooster('scan')) { askForBooster('scan'); return false; }
    G.boostersUsed++;
    snapshot();
    var batch = reveal(target);
    G.openedCount += batch.length;
    animate(batch);
    Sound.scan();
    showHint('❖ ' + t('scan'));
    syncBadges(); syncHud();
    checkEnd();
    return true;
  }

  function useHint() {
    var b = G.b;
    var hint = Rules.hint(G.stage, G.opened, G.flags);
    if (!hint) { showHint(t('all_clear')); return false; }
    if (!Store.useBooster('hint')) { askForBooster('hint'); return false; }
    G.boostersUsed++;
    G.hintsUsed += 1;
    G.hintCell = hint.cell;
    var from = [];
    // highlight the clue tiles that prove it
    for (var k = 0; k < b.nb[hint.cell].length; k++) {
      var j = b.nb[hint.cell][k];
      if (G.opened[j]) from.push(j);
    }
    G.hintFrom = from;
    paint(hint.cell);
    from.forEach(paint);
    Sound.hint();
    var msg = hint.value === 1 ? '★ ' + t('hint') : '■ ' + t('hint');
    showHint(msg);
    setTimeout(function () {
      if (G.hintCell !== undefined) { var p = G.hintCell; G.hintCell = null; G.hintFrom = null; paint(p); from.forEach(paint); }
    }, 2400);
    syncBadges();
    return true;
  }

  function useUndo() {
    var st = G.undoStack.pop();
    if (!st) { showHint(t('no_boosters')); return false; }
    if (!Store.useBooster('undo')) { askForBooster('undo'); return false; }
    G.boostersUsed++;
    G.opened = st.opened;
    G.flags = st.flags;
    G.openedCount = st.openedCount;
    G.misses = st.misses;
    G.dead = false;
    G.warnedFlags = false;
    G.combo = 0;
    el.combo.textContent = '';
    for (var i = 0; i < G.b.n; i++) paint(i);
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);
    if (global.UI) UI.closeModal();
    Sound.back();
    syncBadges(); syncHud();
    return true;
  }

  function rescue() {
    // from the boom modal: undo the fatal dig
    var st = G.undoStack.pop();
    if (!st) return false;
    G.opened = st.opened;
    G.flags = st.flags;
    G.openedCount = st.openedCount;
    G.misses = st.misses;
    G.dead = false;
    G.warnedFlags = false;
    for (var i = 0; i < G.b.n; i++) paint(i);
    if (G.timer) clearInterval(G.timer);
    G.timer = setInterval(tick, 500);
    if (global.UI) UI.closeModal();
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

  function stop() {
    if (G.timer) clearInterval(G.timer);
    G.timer = null;
  }

  global.Game = {
    state: G,
    start: start,
    stop: stop,
    tap: tap,
    dig: dig,
    toggleFlag: toggleFlag,
    chord: chord,
    setMode: setMode,
    useBooster: useBooster,
    rescue: rescue,
    syncBadges: syncBadges,
    syncHud: syncHud,
    dailyIndex: dailyIndex,
    fmt: fmt,
    paint: paint
  };
})(window);
