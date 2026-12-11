/* Coral Tide — screens, HUD, rewards and modals. */
(function (global) {
  'use strict';

  var current = 'home';
  var world = 1;
  var lastSolved = null;
  var pendingBooster = null;
  var recentClears = [];

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function strip(stage) { return stage; }

  function gameStage(id, kind) {
    var list = (STAGES[kind] || []);
    for (var i = 0; i < list.length; i++) if (list[i].id === +id) return list[i];
    return null;
  }

  var App = {
    init: function () {
      Store.load();
      applyI18n();
      Render.init($('#board'));
      Game.attach($('#board'));
      App.bind();
      App.renderHome();
      App.renderLevels(1);
      App.renderShop();
      App.renderAwards();
      App.renderSettings();
      var v = $('#version-line');
      if (v) v.textContent = 'v' + Coral.version();
      App.show('home');
    },

    bind: function () {
      document.addEventListener('click', function (ev) {
        var target = ev.target.closest ? ev.target.closest('[data-action]') : null;
        if (!target) return;
        var action = target.getAttribute('data-action');
        var id = target.getAttribute('data-id');
        App.action(action, id, target);
      });
      window.addEventListener('resize', function () {
        if (current === 'game') Render.resize();
      });
    },

    show: function (name) {
      current = name;
      $all('.screen').forEach(function (s) { s.classList.remove('active'); });
      var sc = $('#screen-' + name);
      if (sc) sc.classList.add('active');
      $all('.tabbar button').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-action') === name);
      });
      if (name === 'game') { setTimeout(function () { Render.resize(); }, 16); }
    },

    action: function (action, id, node) {
      switch (action) {
        case 'home': App.renderHome(); App.show('home'); break;
        case 'levels': App.renderLevels(world); App.show('levels'); break;
        case 'shop': App.renderShop(); App.show('shop'); break;
        case 'awards': App.renderAwards(); App.show('awards'); break;
        case 'settings': App.renderSettings(); App.show('settings'); break;
        case 'play': App.continueGame(); break;
        case 'world': world = +id; App.renderLevels(world); break;
        case 'stage': App.openStage(+id); break;
        case 'daily': App.openDaily(); break;
        case 'leave': App.show('levels'); App.renderLevels(world); break;
        case 'undo': if (Game.undo()) App.syncHud(); break;
        case 'wipe': Game.clearBoard(); App.syncHud(); break;
        case 'booster': App.useBooster(id); break;
        case 'gift-claim': App.claimGift(); break;
        case 'lang': Store.data.lang = id; Store.save(); applyI18n(); App.refreshAll(); break;
        case 'toggle': App.toggle(id); break;
        case 'privacy-policy': App.privacyModal(); break;
        case 'privacy-options': App.privacyOptions(); break;
        case 'reset-progress': App.resetModal(); break;
        case 'close-modal': App.closeModal(); break;
        case 'modal-yes': if (App.modalYes) { var f = App.modalYes; App.closeModal(); f(); } break;
        case 'next-stage': App.nextStage(); break;
        case 'replay': App.replay(); break;
        case 'theme-buy': App.buyTheme(id); break;
        case 'theme-use': App.useTheme(id); break;
        case 'tutorial': App.tutorial(); break;
        case 'claim-quest': App.claimQuest(id); break;
        default: break;
      }
    },

    refreshAll: function () {
      App.renderHome(); App.renderLevels(world); App.renderShop(); App.renderAwards();
      App.renderSettings();
      if (current === 'game') App.syncHud();
    },

    /* ------------------------------- home ------------------------------- */
    renderHome: function () {
      var st = Store.data.stats;
      $('#home-stars').textContent = Store.stars() + '/' + (180 * 3);
      $('#home-cleared').textContent = Store.clearedCount() + '/180';
      $('#home-streak').textContent = String(Store.data.daily.streak || 0);
      $('#coin-count').textContent = String(Store.data.coins);

      var today = Store.today();
      var dailyCta = $('#daily-cta');
      var done = Store.data.daily.done && Store.data.daily.done[today];
      dailyCta.textContent = done ? t('daily_done') : t('play_daily');

      var row = $('#gift-row');
      row.innerHTML = '';
      var a = Store.data.attendance;
      for (var i = 0; i < 7; i++) {
        var cell = el('div', 'gift-cell');
        var claimed = a.last === today ? i <= a.cycle : i < a.cycle;
        if (claimed) cell.classList.add('done');
        if (a.last === today && i === a.cycle) cell.classList.add('today');
        cell.innerHTML = '<b>+' + (META.gifts[i] || 50) + '</b><span>' + t('gift_day', { n: i + 1 }) + '</span>';
        row.appendChild(cell);
      }
      var giftBtn = $('#gift-btn');
      giftBtn.disabled = a.last === today;
      giftBtn.textContent = a.last === today ? t('gift_claimed') : t('claim');

      var ql = $('#quest-list');
      ql.innerHTML = '';
      var q = Store.data.quests;
      var defs = [
        { id: 'clear', goal: 3, reward: 60, value: q.clear, label: t('quest_clear', { n: 3 }) },
        { id: 'mark', goal: 45, reward: 50, value: q.mark, label: t('quest_mark', { n: 45 }) },
        { id: 'daily', goal: 1, reward: 90, value: q.daily, label: t('quest_daily') }
      ];
      defs.forEach(function (d) {
        var row2 = el('div', 'quest-row');
        var doneQ = d.value >= d.goal;
        var claimed = q.claimed[d.id];
        row2.innerHTML = '<span class="q-label">' +
          '<b>' + d.label + '</b><small>' + Math.min(d.value, d.goal) + '/' + d.goal +
          ' · +' + d.reward + '</small></span>';
        var btn = el('button', 'btn small' + (doneQ && !claimed ? ' primary' : ''), claimed ? t('gift_claimed') : (doneQ ? t('claim') : ''));
        btn.setAttribute('data-action', 'claim-quest');
        btn.setAttribute('data-id', d.id);
        btn.disabled = !doneQ || claimed;
        row2.appendChild(btn);
        ql.appendChild(row2);
      });

      var tut = $('#tutorial-btn');
      if (tut) tut.textContent = t('tutorial_title');
    },

    claimGift: function () {
      var got = Store.attend();
      if (!got) return;
      Sound.coin();
      App.toast('+' + got.reward + ' ' + t('coins'));
      App.renderHome();
    },

    claimQuest: function (id) {
      var q = Store.data.quests;
      var defs = { clear: { goal: 3, reward: 60, value: q.clear }, mark: { goal: 45, reward: 50, value: q.mark }, daily: { goal: 1, reward: 90, value: q.daily } };
      var d = defs[id];
      if (!d || q.claimed[id] || d.value < d.goal) return;
      q.claimed[id] = true;
      Store.addCoins(d.reward);
      Sound.coin();
      App.toast('+' + d.reward + ' ' + t('coins'));
      App.renderHome();
    },

    /* ------------------------------ stages ------------------------------ */
    renderLevels: function (w) {
      world = w || world;
      var tabs = $('#world-tabs');
      tabs.innerHTML = '';
      META.worlds.forEach(function (meta) {
        var b = el('button', 'btn small' + (meta.id === world ? ' primary' : ''));
        b.textContent = meta.id + '. ' + (Store.data.lang === 'ko' ? meta.ko : meta.en);
        b.setAttribute('data-action', 'world');
        b.setAttribute('data-id', meta.id);
        tabs.appendChild(b);
      });
      var meta = META.worlds[world - 1];
      $('#world-title').textContent = (Store.data.lang === 'ko' ? meta.ko : meta.en);
      $('#world-gimmick').textContent = t('gimmick_' + meta.gimmick);
      var stars = 0, total = 0;
      var grid = $('#stage-grid');
      grid.innerHTML = '';
      STAGES.campaign.filter(function (s) { return s.world === world; }).forEach(function (s) {
        var rec = Store.stage(s.id);
        stars += rec ? rec.stars : 0;
        total += 3;
        var unlocked = Store.isUnlocked(s.id);
        var card = el('button', 'stage-card' + (unlocked ? '' : ' locked') + (rec ? ' done' : ''));
        card.setAttribute('data-action', 'stage');
        card.setAttribute('data-id', s.id);
        card.disabled = !unlocked;
        card.innerHTML = '<span class="stage-no">' + s.id + '</span>' +
          '<span class="stage-stars">' + (rec ? '★'.repeat(rec.stars) : (unlocked ? '' : '·')) + '</span>' +
          '<span class="stage-size">' + s.size + '×' + s.size + '</span>';
        grid.appendChild(card);
      });
      $('#world-stars').textContent = t('world_stars', { a: stars, b: total });
    },

    continueGame: function () {
      var next = 1;
      for (var i = 1; i <= 180; i++) {
        var rec = Store.stage(i);
        if (!rec || !rec.stars) { next = i; break; }
        next = i;
      }
      App.openStage(next);
    },

    openStage: function (id) {
      var stage = gameStage(id, 'campaign');
      if (!stage) return;
      Game.open(stage, 'campaign');
      App.show('game');
      App.prepareGame(stage);
      Coral.banner(false);
    },

    openDaily: function () {
      var today = Store.today();
      var day = (new Date().getDate() - 1) % STAGES.daily.length;
      var stage = STAGES.daily[day];
      Game.open(stage, 'daily');
      App.show('game');
      App.prepareGame(stage);
      Coral.banner(false);
    },

    prepareGame: function (stage) {
      var meta = META.worlds[(stage.world || 1) - 1];
      $('#game-title').textContent = (Game.kind === 'daily')
        ? t('daily_title') + ' · ' + stage.size + '×' + stage.size
        : t('world') + ' ' + stage.world + ' · ' + t('stage') + ' ' + stage.id;
      $('#game-world').textContent = Game.kind === 'daily' ? t('daily') : (Store.data.lang === 'ko' ? meta.ko : meta.en);
      $('#game-target').textContent = t('target_line');
      Render.resize();
      App.syncHud();
    },

    syncHud: function () {
      var c = Game.counts();
      $('#hud-ocean').textContent = t('remaining_ocean') + ' ' + c.oceanLeft;
      $('#hud-island').textContent = t('remaining_island') + ' ' + c.islandLeft;
      $('#hud-moves').textContent = t('moves') + ' ' + Game.moves;
      ['hint', 'rim', 'check'].forEach(function (id) {
        var b = $('[data-action="booster"][data-id="' + id + '"] .badge');
        if (b) b.textContent = String(Store.booster(id));
      });
      var n = stage2boosterName();
      var o = $('#hud-ocean');
      if (o) o.classList.toggle('warn', Game.poolCells().length > 0);
    },

    useBooster: function (id) {
      if (!Game.stage) return;
      if (Store.booster(id) <= 0) {
        pendingBooster = id;
        App.modal(
          '<h3>' + t('hint') + '</h3><p>' + t('booster_empty') + '</p>' +
          '<div class="modal-actions"><button class="btn" data-action="close-modal">' + t('no') + '</button>' +
          '<button class="btn primary" data-action="modal-ad">' + t('booster_ad') + '</button></div>'
        );
        var adBtn = $('#modal-root [data-action="modal-ad"]');
        if (adBtn) adBtn.addEventListener('click', function () { App.watchAd(); });
        return;
      }
      var used = false, msg = '';
      if (id === 'hint') {
        var cell = Game.useHint();
        used = cell !== null;
        msg = used ? '' : t('hint_none');
      } else if (id === 'rim') {
        var n = Game.useRim();
        used = n > 0;
        msg = used ? '' : t('rim_none');
      } else if (id === 'check') {
        Store.spendBooster('check');
        var bad = Game.checkErrors();
        used = true;
        msg = bad > 0 ? t('check_found', { n: bad }) : t('check_ok');
        if (bad) Sound.wrong();
      }
      if (used && id !== 'check') Store.spendBooster(id);
      if (msg) App.toast(msg);
      if (used) Sound.seal();
      App.syncHud();
    },

    watchAd: function () {
      App.closeModal();
      if (!Coral.rewarded()) { App.toast(t('reward_failed')); App.grantBooster(); return; }
    },

    grantBooster: function () {
      if (!pendingBooster) return;
      Store.addBooster(pendingBooster, 1);
      App.toast(t('reward_granted'));
      pendingBooster = null;
      App.syncHud();
    },

    onRewarded: function (granted) {
      if (granted) App.grantBooster();
      else { App.toast(t('reward_failed')); pendingBooster = null; }
    },

    /* ------------------------------- solve ------------------------------ */
    onSolved: function () {
      var stage = Game.stage;
      var kind = Game.kind;
      var boosters = 0;
      ['hint', 'rim', 'check'].forEach(function (b) { boosters += 0; });
      var stars = Game.boostersUsed ? 2 : 3;
      var coins = 30 + stars * 15;
      Store.data.stats.marks += 0;
      Store.recordClear(stage.id, stars, Game.moves, kind, {
        noBooster: !Game.boostersUsed,
        atoll: (stage.clues || []).some(function (c) { return c.n >= 7; }),
        reef: (stage.reefs || []).length > 0
      });
      if (kind === 'daily') Store.markDaily(Store.today());
      Store.addCoins(coins);
      Sound.win();
      App.checkAwards();
      lastSolved = { stage: stage, kind: kind, stars: stars, coins: coins };
      App.winModal();
      Coral.vibrate(24);
      if (kind === 'campaign') {
        recentClears.push(stage.id);
        if (recentClears.length % 3 === 0) Coral.interstitial();
      }
    },

    winModal: function () {
      var w = lastSolved;
      if (!w) return;
      var hasNext = w.kind === 'campaign' && w.stage.id < 180;
      App.modal(
        '<div class="win">' +
        '<div class="win-stars">' + '★'.repeat(w.stars) + '<span>' + '☆'.repeat(3 - w.stars) + '</span></div>' +
        '<h3>' + t('win_title') + '</h3>' +
        '<p class="muted">' + t('win_body') + '</p>' +
        '<p class="win-coins">+' + w.coins + ' ' + t('coins') + ' · ' + Game.moves + ' ' + t('moves') + '</p>' +
        '<div class="modal-actions">' +
        '<button class="btn" data-action="replay">' + t('replay') + '</button>' +
        (hasNext ? '<button class="btn primary" data-action="next-stage">' + t('next') + '</button>' : '') +
        '<button class="btn ghost" data-action="leave">' + t('levels') + '</button>' +
        '</div></div>'
      );
    },

    nextStage: function () {
      var w = lastSolved;
      App.closeModal();
      if (!w) return;
      if (w.stage.id >= 180) { App.show('levels'); return; }
      App.openStage(w.stage.id + 1);
    },

    replay: function () {
      var w = lastSolved;
      App.closeModal();
      if (!w) return;
      if (w.kind === 'campaign') App.openStage(w.stage.id);
      else App.openDaily();
    },

    /* ------------------------------- awards ----------------------------- */
    checkAwards: function () {
      var st = Store.data.stats;
      var earned = [];
      function give(id, cond) { if (cond && Store.award(id)) earned.push(id); }
      give('first_clear', st.clears >= 1);
      give('clear_10', st.clears >= 10);
      give('clear_50', st.clears >= 50);
      give('clear_100', st.clears >= 100);
      give('all_180', Store.clearedCount() >= 180);
      give('star_30', Store.stars() >= 30);
      give('star_100', Store.stars() >= 100);
      give('perfect_10', st.perfect >= 10);
      give('perfect_50', st.perfect >= 50);
      give('mark_400', st.marks >= 400);
      give('mark_2000', st.marks >= 2000);
      give('daily_1', st.daily >= 1);
      give('daily_7', st.dailyStreak >= 7);
      give('no_booster_5', st.noBooster >= 5);
      give('atoll_5', st.atoll >= 5);
      give('reef_20', st.reef >= 20);
      return earned;
    },

    renderAwards: function () {
      var list = $('#award-list');
      list.innerHTML = '';
      var got = 0;
      META.awards.forEach(function (a) {
        var has = Store.hasAward(a.id);
        if (has) got++;
        var row = el('div', 'award' + (has ? ' got' : ''));
        var ko = Store.data.lang === 'ko';
        var title = (ko ? a.ko : a.en) || a.en || a.id;
        var desc = (ko ? a.dKo : a.dEn) || a.dEn || '';
        row.innerHTML = '<span class="medal">' + (has ? '★' : '☆') + '</span>' +
          '<span><b>' + title + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</span>';
        list.appendChild(row);
      });
      $('#awards-progress').textContent = t('awards_progress', { a: got, b: META.awards.length });
    },

    /* -------------------------------- shop ------------------------------ */
    renderShop: function () {
      var grid = $('#shop-grid');
      grid.innerHTML = '';
      var ko = Store.data.lang === 'ko';
      META.themes.forEach(function (th) {
        var owned = Store.data.themes.indexOf(th.id) >= 0;
        var active = Store.data.theme === th.id;
        var card = el('div', 'theme-card' + (active ? ' active' : ''));
        card.style.background = 'linear-gradient(135deg,' + th.bg + ',' + th.bg2 + ')';
        card.innerHTML = '<span class="theme-swatch" style="background:' + th.sand + '"></span>' +
          '<b>' + (ko ? th.ko : th.en) + '</b>' +
          '<small>' + (th.price ? th.price + ' ' + t('coins') : '') + '</small>';
        var btn = el('button', 'btn small' + (active ? ' primary' : ''),
          active ? t('theme_owned') : (owned ? t('theme_use') : t('theme_buy')));
        btn.setAttribute('data-action', owned ? 'theme-use' : 'theme-buy');
        btn.setAttribute('data-id', th.id);
        btn.disabled = active;
        card.appendChild(btn);
        grid.appendChild(card);
      });
      $('#coin-count').textContent = String(Store.data.coins);
    },

    buyTheme: function (id) {
      var th = null;
      META.themes.forEach(function (x) { if (x.id === id) th = x; });
      if (!th) return;
      if (!Store.spend(th.price)) { App.toast(t('not_enough_coins')); return; }
      Store.data.themes.push(id);
      Store.data.theme = id;
      Store.save();
      Sound.coin();
      App.renderShop();
      Render.draw();
    },

    useTheme: function (id) {
      Store.data.theme = id;
      Store.save();
      App.renderShop();
      Render.draw();
    },

    /* ------------------------------ settings ---------------------------- */
    renderSettings: function () {
      var ko = Store.data.lang === 'ko';
      $all('[data-action="lang"]').forEach(function (b) {
        b.classList.toggle('primary', b.getAttribute('data-id') === Store.data.lang);
      });
      var s = $('[data-action="toggle"][data-id="sound"]');
      if (s) { s.textContent = Store.data.sound ? 'On' : 'Off'; s.classList.toggle('on', Store.data.sound); }
      var v = $('[data-action="toggle"][data-id="vibe"]');
      if (v) { v.textContent = Store.data.vibe ? 'On' : 'Off'; v.classList.toggle('on', Store.data.vibe); }
      $('#version-line').textContent = 'v' + Coral.version() + ' · ' + (ko ? '오프라인' : 'offline');
    },

    toggle: function (id) {
      if (id === 'sound') Store.data.sound = !Store.data.sound;
      if (id === 'vibe') Store.data.vibe = !Store.data.vibe;
      Store.save();
      App.renderSettings();
    },

    privacyOptions: function () {
      if (!Coral.privacyOptions()) App.toast(t('privacy_body'));
    },

    privacyModal: function () {
      App.modal('<h3>' + t('privacy_title') + '</h3><p>' + t('privacy_body') + '</p>' +
        '<p class="muted">' + t('privacy_contact') + '</p>' +
        '<div class="modal-actions"><button class="btn primary" data-action="close-modal">' + t('close') + '</button></div>');
    },

    tutorial: function () {
      App.modal('<h3>' + t('tutorial_title') + '</h3><ol class="rules">' +
        '<li>' + t('tutorial_1') + '</li><li>' + t('tutorial_2') + '</li>' +
        '<li>' + t('tutorial_3') + '</li><li>' + t('tutorial_4') + '</li></ol>' +
        '<div class="modal-actions"><button class="btn primary" data-action="close-modal">' + t('tutorial_ok') + '</button></div>');
    },

    resetModal: function () {
      App.modal('<h3>' + t('settings_reset') + '</h3><p>' + t('reset_ask') + '</p>' +
        '<div class="modal-actions"><button class="btn" data-action="close-modal">' + t('no') + '</button>' +
        '<button class="btn danger" data-action="modal-yes">' + t('yes') + '</button></div>');
      App.modalYes = function () {
        Store.reset();
        applyI18n();
        App.refreshAll();
        App.show('home');
      };
    },

    /* ------------------------------- modals ----------------------------- */
    modal: function (html) {
      var root = $('#modal-root');
      root.innerHTML = '<div class="sheet">' + html + '</div>';
      root.classList.add('on');
    },

    closeModal: function () { $('#modal-root').classList.remove('on'); $('#modal-root').innerHTML = ''; },

    toast: function (msg) {
      var box = $('#toast');
      if (!msg) { box.classList.remove('on'); return; }
      box.textContent = msg;
      box.classList.add('on');
      clearTimeout(App._toastTimer);
      App._toastTimer = setTimeout(function () { box.classList.remove('on'); }, 1900);
    },

    onBack: function () {
      if ($('#modal-root').classList.contains('on')) { App.closeModal(); return true; }
      if (current === 'game') { App.show('levels'); App.renderLevels(world); return true; }
      if (current !== 'home') { App.renderHome(); App.show('home'); return true; }
      return false;
    }
  };

  function stage2boosterName() { return ''; }

  global.App = App;
})(this);
