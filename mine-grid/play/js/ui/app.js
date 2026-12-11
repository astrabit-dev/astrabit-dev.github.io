/* Mine Grid — screens, meta (quests, attendance, awards, themes), modals. */
(function (global) {
  'use strict';

  var UI = { screen: 'home', world: 1, modal: null };

  var SKINS = [
    { id: 'radar', price: 0 },
    { id: 'amber', price: 240 },
    { id: 'ion', price: 480 },
    { id: 'void', price: 720 }
  ];
  var SKIN_COLORS = {
    radar: 'linear-gradient(140deg,#0f2a22,#1f6b52)',
    amber: 'linear-gradient(140deg,#3a2410,#b3762a)',
    ion: 'linear-gradient(140deg,#0f2136,#2b6ea8)',
    void: 'linear-gradient(140deg,#1d1630,#5b3fa0)'
  };
  var AWARDS = [
    { id: 'first', ico: '◆' }, { id: 'clear10', ico: '10' }, { id: 'clear50', ico: '50' },
    { id: 'all180', ico: '★' }, { id: 'stars90', ico: '★' }, { id: 'stars250', ico: '☆' },
    { id: 'stars540', ico: '◆' }, { id: 'world1', ico: 'Ⅰ' }, { id: 'worldall', ico: 'Ⅵ' },
    { id: 'mines100', ico: '★' }, { id: 'mines1000', ico: '★☆' }, { id: 'twins50', ico: '×2' },
    { id: 'perfect10', ico: '✓' }, { id: 'hintless20', ico: '■' }, { id: 'daily7', ico: '7' },
    { id: 'daily30', ico: '30' }, { id: 'master', ico: '❖' }
  ];
  var QUESTS = [
    { id: 'clear', key: 'quest_clear', need: 3, reward: 40 },
    { id: 'cells', key: 'quest_cells', need: 45, reward: 45 },
    { id: 'stars', key: 'quest_stars', need: 6, reward: 35 },
    { id: 'daily', key: 'quest_daily', need: 1, reward: 60 }
  ];

  function $(id) { return document.getElementById(id); }
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function nav(name) {
    if (name !== 'game') Game.stop();
    currentSkin();
    UI.screen = name;
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
    var tabs = document.querySelectorAll('.tabbar button');
    for (var j = 0; j < tabs.length; j++) tabs[j].classList.toggle('on', tabs[j].dataset.action === name);
    if (name === 'home') { renderHome(); Bridge.showBanner(false); }
    if (name === 'levels') renderLevels();
    if (name === 'shop') renderShop();
    if (name === 'awards') renderAwards();
    if (name === 'settings') renderSettings();
    if (name === 'game') Bridge.showBanner(false);
    window.scrollTo(0, 0);
  }

  function currentSkin() {
    var s = Store.data.skin || 'radar';
    var app = $('app');
    app.className = app.className.replace(/skin-\w+/g, '').trim() + ' skin-' + s;
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    currentSkin();
    $('home-stars').textContent = Store.starsTotal() + '/540';
    $('home-cleared').textContent = Store.clearedCount() + '/180';
    $('home-streak').textContent = Store.data.daily.streak || 0;
    $('coin-count').textContent = Store.data.coins;
    $('daily-state').textContent = Store.dailySolvedToday()
      ? t('daily_solved', { n: Store.data.daily.streak || 1 })
      : t('daily_body');
    var day = Store.attendanceDay();
    $('attend-badge').textContent = t('day_n', { n: day });
    renderQuests();
    var next = nextStageId();
    var btn = document.querySelector('[data-action="play"]');
    if (btn) btn.textContent = t('continue') + ' · ' + next;
  }

  function nextStageId() {
    return Math.min(180, Store.clearedCount() + 1);
  }

  function renderQuests() {
    var box = $('quest-list');
    if (!box) return;
    box.innerHTML = '';
    var q = Store.rollDay();
    QUESTS.forEach(function (def) {
      var prog = q[def.id] || 0;
      var done = prog >= def.need;
      var claimed = (q.claimed || []).indexOf(def.id) >= 0;
      var row = h('div', 'quest' + (done ? ' done' : ''));
      row.appendChild(h('span', '', t(def.key, { n: def.need })));
      var bar = h('span', 'bar');
      var fill = h('i');
      fill.style.width = Math.min(100, Math.round(prog / def.need * 100)) + '%';
      bar.appendChild(fill);
      row.appendChild(bar);
      var btn = h('button', 'claim', claimed ? t('claimed') : (done ? t('claim') + ' +' + def.reward : prog + '/' + def.need));
      btn.disabled = claimed || !done;
      btn.addEventListener('click', function () {
        if (claimed || !done) return;
        if (Store.claimQuest(def.id)) {
          Store.addCoins(def.reward);
          Sound.coin();
          $('coin-count').textContent = Store.data.coins;
          renderQuests();
          refreshAwards();
        }
      });
      row.appendChild(btn);
      box.appendChild(row);
    });
  }

  /* ---------------- levels ---------------- */
  function renderLevels() {
    var tabs = $('world-tabs');
    tabs.innerHTML = '';
    var worlds = Rules.worlds() || [];
    worlds.forEach(function (w) {
      var b = h('button', w.id === UI.world ? 'on' : '', I18n.lang === 'ko' ? w.name_ko : w.name_en);
      b.addEventListener('click', function () { UI.world = w.id; renderLevels(); });
      tabs.appendChild(b);
    });
    var w = worlds.filter(function (x) { return x.id === UI.world; })[0] || worlds[0];
    if (!w) return;
    $('world-title').textContent = (I18n.lang === 'ko' ? w.name_ko : w.name_en);
    var stars = 0;
    for (var id = w.from; id <= w.to; id++) {
      var rec = Store.stage(id, false);
      if (rec) stars += rec.stars;
    }
    $('world-stars').textContent = stars + '/' + ((w.to - w.from + 1) * 3);
    var grid = $('stage-grid');
    grid.innerHTML = '';
    for (var sid = w.from; sid <= w.to; sid++) {
      (function (sid) {
        var rec = Store.stage(sid, false);
        var unlocked = Store.isUnlocked(sid);
        var cur = nextStageId() === sid;
        var cell = h('button', 'stage' + (unlocked ? '' : ' locked') + (cur ? ' current' : ''));
        cell.appendChild(h('span', '', String(sid)));
        cell.appendChild(h('small', '', String((Rules.get(sid, false) || {}).mines || '')));
        if (rec) cell.appendChild(h('span', 'st', '★'.repeat(rec.stars || 0)));
        cell.addEventListener('click', function () {
          if (!unlocked) { toast(t('locked_stage')); return; }
          startStage(sid, false);
        });
        grid.appendChild(cell);
      })(sid);
    }
  }

  /* ---------------- shop ---------------- */
  function renderShop() {
    var box = $('shop-grid');
    box.innerHTML = '';
    SKINS.forEach(function (s) {
      var owned = Store.ownSkin(s.id);
      var on = Store.data.skin === s.id;
      var item = h('div', 'shop-item' + (on ? ' on' : ''));
      var sw = h('div', 'swatch');
      sw.style.background = SKIN_COLORS[s.id] || '#333';
      item.appendChild(sw);
      item.appendChild(h('b', '', t('skin_' + s.id)));
      item.appendChild(h('span', '', on ? t('equipped') : owned ? t('owned') : s.price + ' ●'));
      item.addEventListener('click', function () {
        if (on) return;
        if (owned) { Store.equipSkin(s.id); Sound.coin(); currentSkin(); renderShop(); }
        else if (Store.buySkin(s.id, s.price)) { Sound.win(); currentSkin(); renderShop(); }
        else toast(t('need_coins'));
        $('coin-count').textContent = Store.data.coins;
      });
      box.appendChild(item);
    });
    $('coin-count').textContent = Store.data.coins;
  }

  /* ---------------- awards ---------------- */
  function renderAwards() {
    var box = $('award-list');
    box.innerHTML = '';
    var got = 0;
    AWARDS.forEach(function (a) {
      var has = !!Store.data.awards[a.id];
      if (has) got++;
      var row = h('div', 'award' + (has ? ' got' : ''));
      row.appendChild(h('div', 'ico', a.ico));
      var txt = h('div');
      txt.appendChild(h('b', '', t('award_' + a.id)));
      txt.appendChild(h('span', '', t('award_' + a.id + '_d')));
      row.appendChild(txt);
      box.appendChild(row);
    });
    $('awards-progress').textContent = t('awards_progress', { a: got, b: AWARDS.length });
  }

  function refreshAwards() {
    var st = Store.data.stats;
    var cleared = Store.clearedCount();
    var stars = Store.starsTotal();
    var got = [];
    if (cleared >= 1) got.push('first');
    if (cleared >= 10) got.push('clear10');
    if (cleared >= 50) got.push('clear50');
    if (cleared >= 180) got.push('all180');
    if (stars >= 90) got.push('stars90');
    if (stars >= 250) got.push('stars250');
    if (stars >= 540) got.push('stars540');
    if (worldCleared(1)) got.push('world1');
    if (worldCleared(6)) got.push('worldall');
    if ((st.mines || 0) >= 100) got.push('mines100');
    if ((st.mines || 0) >= 1000) got.push('mines1000');
    if ((st.twins || 0) >= 50) got.push('twins50');
    if ((st.perfect || 0) >= 10) got.push('perfect10');
    if ((st.hintless || 0) >= 20) got.push('hintless20');
    if (Store.dailyCount() >= 7) got.push('daily7');
    if (Store.dailyCount() >= 30) got.push('daily30');
    if (cleared >= 179 && stars >= 400) got.push('master');
    got.forEach(function (id) { if (Store.unlockAward(id)) Sound.coin(); });
  }

  function worldCleared(w) {
    for (var id = (w - 1) * 30 + 1; id <= w * 30; id++) if (!Store.stage(id, false)) return false;
    return true;
  }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    $('version-line').textContent = 'v1.0.0 · ' + (I18n.lang === 'en' ? 'English' : '한국어');
    document.querySelectorAll('[data-action="toggle"]').forEach(function (b) {
      var key = b.dataset.id;
      var on = Store.data.settings[key] !== false;
      b.textContent = on ? t('on') : t('off');
      b.classList.toggle('on', on);
    });
    document.querySelectorAll('[data-action="lang"]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.id === I18n.lang);
    });
  }

  /* ---------------- stage flow ---------------- */
  function startStage(id, daily) {
    if (!daily && !Store.isUnlocked(id)) { toast(t('locked_stage')); return; }
    if (daily) id = Rules.data.daily[Store.dailyIndex() % Rules.data.daily.length].id;
    nav('game');
    if (!Game.start(id, daily)) { toast('stage missing'); nav('home'); return; }
    Game.syncBadges();
  }

  function onWin(stage, res) {
    refreshAwards();
    if (res.daily) Store.solveDaily();
    var mk = h('div', 'backdrop');
    var box = h('div', 'modal win');
    box.appendChild(h('h2', '', t('win_title')));
    var st = h('div', 'starline');
    ['★', '★', '★'].forEach(function (s, i) {
      var e = h('i', i < res.stars ? 'on' : '', s);
      e.style.animationDelay = (i * 110 + 60) + 'ms';
      st.appendChild(e);
    });
    box.appendChild(st);
    box.appendChild(h('p', '', t('win_body', { time: Game.fmt(res.time) })));
    var reward = h('div', 'reward', '+' + res.coins + ' ●');
    box.appendChild(reward);
    var row = h('div', 'row');
    var nextBtn = h('button', 'btn primary', res.daily ? t('home_btn') : t('next'));
    nextBtn.addEventListener('click', function () {
      closeModal();
      if (res.daily) { nav('home'); return; }
      var nid = stage.id + 1;
      if (nid > 180) { nav('home'); return; }
      startStage(nid, false);
    });
    var homeBtn = h('button', 'btn', t('home_btn'));
    homeBtn.addEventListener('click', function () { closeModal(); nav('home'); });
    row.appendChild(homeBtn);
    row.appendChild(nextBtn);
    box.appendChild(row);
    mk.appendChild(box);
    showModal(mk);
    Bridge.interstitial();
  }

  function onBoom() {
    var mk = h('div', 'backdrop');
    var box = h('div', 'modal boom');
    box.appendChild(h('h2', '', t('boom_title')));
    box.appendChild(h('p', '', t('boom_body', { name: '▲' })));
    var row = h('div', 'row');
    var retry = h('button', 'btn', t('retry'));
    retry.addEventListener('click', function () {
      closeModal();
      startStage(Game.state.stage.id, Game.state.daily);
    });
    var rescue = h('button', 'btn primary', t('rescue'));
    rescue.addEventListener('click', function () {
      if (!Game.state.undoStack.length) { closeModal(); return; }
      if (Store.booster('undo') > 0) { closeModal(); Game.rescue(); Store.useBooster('undo'); Game.syncBadges(); return; }
      closeModal();
      askBooster('undo', function (granted) {
        if (granted) { Game.rescue(); Store.useBooster('undo'); Game.syncBadges(); }
      });
    });
    var home = h('button', 'btn ghost', t('home_btn'));
    home.addEventListener('click', function () { closeModal(); nav('home'); });
    row.appendChild(home);
    row.appendChild(rescue);
    box.appendChild(row);
    box.appendChild(retry);
    mk.appendChild(box);
    showModal(mk);
  }

  /* ---------------- modals ---------------- */
  function showModal(node) {
    var root = $('modal-root');
    root.innerHTML = '';
    root.appendChild(node);
    UI.modal = node;
  }
  function closeModal() {
    $('modal-root').innerHTML = '';
    UI.modal = null;
  }

  function tutorial() {
    var mk = h('div', 'backdrop');
    var box = h('div', 'modal');
    box.appendChild(h('h2', '', t('tutorial_title')));
    box.appendChild(h('p', '', t('tutorial_body')));
    ['tutorial_1', 'tutorial_2', 'tutorial_3', 'tutorial_4'].forEach(function (k) {
      box.appendChild(h('p', '', '• ' + t(k)));
    });
    var b = h('button', 'btn primary', 'OK');
    b.addEventListener('click', function () { Store.data.tutorial = true; Store.save(); closeModal(); });
    box.appendChild(b);
    mk.appendChild(box);
    showModal(mk);
  }

  function attendance() {
    var mk = h('div', 'backdrop');
    var box = h('div', 'modal');
    box.appendChild(h('h2', '', t('attendance')));
    var day = Store.attendanceDay();
    var reward = [20, 30, 40, 50, 60, 80, 120][day - 1] || 20;
    box.appendChild(h('p', '', day + ' / 7'));
    box.appendChild(h('div', 'reward', '+' + reward + ' ●'));
    var b = h('button', 'btn primary', t('claim'));
    var claimed = Store.data.attendance.lastDate === new Date().toISOString().slice(0, 10);
    if (claimed) { b.textContent = t('claimed'); b.disabled = true; }
    b.addEventListener('click', function () {
      var got = Store.claimAttendance();
      if (got) {
        Store.addCoins(reward);
        Sound.win();
        $('coin-count').textContent = Store.data.coins;
        renderHome();
      }
      closeModal();
    });
    box.appendChild(b);
    var c = h('button', 'btn ghost', t('no_thanks'));
    c.addEventListener('click', closeModal);
    box.appendChild(c);
    mk.appendChild(box);
    showModal(mk);
  }

  function askBooster(kind, cb) {
    var mk = h('div', 'backdrop');
    var box = h('div', 'modal');
    box.appendChild(h('h2', '', t('no_boosters')));
    var row = h('div', 'row');
    var later = h('button', 'btn', t('no_thanks'));
    later.addEventListener('click', function () { closeModal(); cb(false); });
    var watch = h('button', 'btn primary', t('watch_ad'));
    watch.addEventListener('click', function () {
      closeModal();
      if (Bridge.rewarded()) UI._boosterCb = cb;
      else cb(false);
    });
    row.appendChild(later);
    row.appendChild(watch);
    box.appendChild(row);
    mk.appendChild(box);
    showModal(mk);
  }

  function onRewarded(granted) {
    var cb = UI._boosterCb;
    UI._boosterCb = null;
    if (cb) cb(!!granted);
  }

  function toast(text) {
    var tEl = $('toast');
    if (!tEl) return;
    tEl.textContent = text;
    tEl.classList.add('on');
    clearTimeout(toast.tid);
    toast.tid = setTimeout(function () { tEl.classList.remove('on'); }, 1700);
  }

  /* ---------------- wiring ---------------- */
  function bind() {
    document.body.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      var a = btn.dataset.action;
      if (a === 'play') startStage(nextStageId(), false);
      else if (a === 'daily') startStage(null, true);
      else if (a === 'home' || a === 'levels' || a === 'shop' || a === 'awards' || a === 'settings') nav(a);
      else if (a === 'leave') nav('home');
      else if (a === 'booster') Game.useBooster(btn.dataset.id);
      else if (a === 'mode') Game.setMode(Game.state.mode === 'flag' ? 'dig' : 'flag');
      else if (a === 'lang') { I18n.setLang(btn.dataset.id); currentSkin(); nav(UI.screen); }
      else if (a === 'toggle') {
        var k = btn.dataset.id;
        Store.setSetting(k, Store.data.settings[k] === false);
        if (k === 'music') Store.data.settings.music === false ? Sound.stopMusic() : Sound.startMusic();
        renderSettings();
      }
      else if (a === 'privacy-options') Bridge.privacyOptions();
      else if (a === 'privacy-policy') Bridge.openPrivacyPolicy();
      else if (a === 'reset-progress') confirmReset();
      else if (a === 'tutorial') tutorial();
      else if (a === 'attend-open') attendance();
    });
  }

  function confirmReset() {
    var mk = h('div', 'backdrop');
    var box = h('div', 'modal');
    box.appendChild(h('h2', '', t('settings_reset')));
    box.appendChild(h('p', '', t('reset_confirm')));
    var row = h('div', 'row');
    var no = h('button', 'btn', t('reset_no'));
    no.addEventListener('click', closeModal);
    var yes = h('button', 'btn danger', t('reset_yes'));
    yes.addEventListener('click', function () {
      Store.reset();
      closeModal();
      currentSkin();
      nav('home');
    });
    row.appendChild(no);
    row.appendChild(yes);
    box.appendChild(row);
    mk.appendChild(box);
    showModal(mk);
  }

  UI.init = function () {
    bind();
    currentSkin();
    if (!Store.data.tutorial) setTimeout(function () { if (!UI.modal) tutorial(); }, 600);
    nav('home');
  };

  UI.initDeferred = function () {
    refreshAwards();
    var line = $('version-line');
    if (line && typeof MineGridAndroid !== 'undefined') line.textContent = 'v' + MineGridAndroid.getVersion();
  };

  UI.refreshText = function () {
    I18n.apply();
    nav(UI.screen);
    if (Game.state.stage) {
      $('game-title').textContent = Game.state.daily
        ? t('daily_n', { n: Game.dailyIndex() + 1 })
        : t('stage_n', { n: Game.state.stage.id });
    }
  };

  UI.onWin = onWin;
  UI.onBoom = onBoom;
  UI.onRewarded = onRewarded;
  UI.askBooster = askBooster;
  UI.toast = toast;
  UI.nav = nav;
  UI.closeModal = closeModal;
  UI.startStage = startStage;
  UI.onBack = function () {
    if (UI.modal) { closeModal(); return true; }
    if (UI.screen === 'game') { nav('home'); return true; }
    if (UI.screen !== 'home') { nav('home'); return true; }
    return false;
  };
  UI.renderHome = renderHome;
  UI.renderShop = renderShop;
  UI.renderLevels = renderLevels;
  UI.renderAwards = renderAwards;
  UI.renderSettings = renderSettings;
  UI.tutorial = tutorial;
  UI.attendance = attendance;
  UI.syncTop = function () { $('coin-count').textContent = Store.data.coins; };

  global.UI = UI;
})(window);
