/* Pulse Bridge — screens, modals, quests, attendance, awards, themes. */
(function (global) {
  'use strict';

  var STAGES = global.PB_STAGES;
  var CAMPAIGN = STAGES.stages;
  var DAILY = STAGES.daily;
  var t = global.t;

  var SKINS_SHOP = [
    { id: 'pulse', price: 0 },
    { id: 'coral', price: 180 },
    { id: 'abyss', price: 240 },
    { id: 'gold', price: 340 }
  ];

  function countRange(from, to) {
    var n = 0;
    for (var i = from; i <= to; i++) if (Store.stage(i)) n++;
    return n;
  }

  var AWARDS = [
    { id: 'first', key: 'award_first', coins: 30, test: function (d) { return d.stats.clears >= 1; } },
    { id: 'clear10', key: 'award_clear10', coins: 40, test: function (d) { return d.stats.clears >= 10; } },
    { id: 'clear50', key: 'award_clear50', coins: 80, test: function (d) { return d.stats.clears >= 50; } },
    { id: 'all180', key: 'award_all180', coins: 300, test: function () { return Store.clearedCount() >= 180; } },
    { id: 'stars40', key: 'award_stars40', coins: 50, test: function () { return Store.starsTotal() >= 40; } },
    { id: 'stars250', key: 'award_stars250', coins: 180, test: function () { return Store.starsTotal() >= 250; } },
    { id: 'world1', key: 'award_world1', coins: 60, test: function () { return countRange(1, 36) === 36; } },
    { id: 'world5', key: 'award_world5', coins: 220, test: function () { return countRange(145, 180) === 36; } },
    { id: 'islands300', key: 'award_islands300', coins: 40, test: function (d) { return d.stats.islands >= 300; } },
    { id: 'islands2000', key: 'award_islands2000', coins: 160, test: function (d) { return d.stats.islands >= 2000; } },
    { id: 'perfect20', key: 'award_perfect20', coins: 90, test: function (d) { return d.stats.noBooster >= 20; } },
    { id: 'stars3x30', key: 'award_stars3x30', coins: 110, test: function (d) { return d.stats.threeStars >= 30; } },
    { id: 'daily7', key: 'award_daily7', coins: 90, test: function (d) { return d.daily.streak >= 7; } },
    { id: 'daily30', key: 'award_daily30', coins: 250, test: function (d) { return d.daily.streak >= 30; } },
    { id: 'anchors50', key: 'award_anchors50', coins: 70, test: function (d) { return d.stats.anchors >= 50; } },
    { id: 'master', key: 'award_master', coins: 120, test: function () { return countRange(180, 180) === 1; } }
  ];

  var QUESTS = [
    { id: 'clear3', goal: 3, field: 'clear', reward: 40, key: 'quest_clear', arg: 3 },
    { id: 'bridges40', goal: 40, field: 'bridges', reward: 35, key: 'quest_bridges', arg: 40 },
    { id: 'daily1', goal: 1, field: 'daily', reward: 60, key: 'quest_daily' }
  ];

  var ATTENDANCE = [20, 30, 40, 50, 60, 80, 150];

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  var UI = {
    screen: 'home',
    world: 1,
    currentStage: null,
    currentMode: 'campaign',
    rewardedFor: null,
    lastWin: null,

    init: function () {
      this.bind();
      this.renderHome();
      this.renderLevels();
      this.renderShop();
      this.renderAwards();
      this.renderSettings();
      this.syncTop();
      if (!Store.data.tutorial) {
        var self = this;
        setTimeout(function () {
          if (!Store.data.tutorial && self.screen === 'home') self.tutorial();
        }, 700);
      }
      Sound.startMusic();
    },

    bind: function () {
      var self = this;
      document.addEventListener('click', function (ev) {
        var el = ev.target.closest('[data-action]');
        if (!el) return;
        self.action(el.getAttribute('data-action'), el.getAttribute('data-id'), el);
      });
      window.addEventListener('resize', function () {
        if (self.screen === 'game' && global.Game.board) Game.relayout();
      });
    },

    action: function (action, id, el) {
      Sound.unlock();
      if (action !== 'lang' && action !== 'toggle') Sound.tap();
      switch (action) {
        case 'home': this.show('home'); break;
        case 'levels': this.show('levels'); break;
        case 'shop': this.show('shop'); break;
        case 'awards': this.renderAwards(); this.show('awards'); break;
        case 'settings': this.show('settings'); break;
        case 'play': this.playNext(); break;
        case 'daily': this.playDaily(); break;
        case 'world': this.world = parseInt(id, 10); this.renderLevels(); break;
        case 'stage': this.playStage(parseInt(id, 10), 'campaign'); break;
        case 'leave': this.leaveGame(); break;
        case 'booster': this.useBooster(id); break;
        case 'next': this.nextStage(); break;
        case 'replay': this.playStage(this.currentStage.id, this.currentMode); break;
        case 'lang': I18n.setLang(id); break;
        case 'toggle': this.toggle(id); break;
        case 'privacy-options': Bridge.privacyOptions(); break;
        case 'privacy-policy': Bridge.openPrivacyPolicy(); break;
        case 'reset-progress': this.confirmReset(); break;
        case 'buy-skin': this.buySkin(id); break;
        case 'quest-claim': this.claimQuest(id); break;
        case 'attend-open': this.openAttendance(); break;
        case 'attend-claim': this.claimAttendance(); break;
        case 'rewarded': this.startRewarded(id); break;
        case 'close-modal': this.closeModal(); break;
        case 'tutorial': this.tutorial(); break;
        case 'tutorial-done': Store.data.tutorial = true; Store.save(); this.closeModal(); break;
        default: break;
      }
    },

    show: function (name) {
      this.screen = name;
      var screens = document.querySelectorAll('.screen');
      for (var i = 0; i < screens.length; i++) {
        screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
      }
      var tabs = document.querySelectorAll('.tabbar button');
      for (var j = 0; j < tabs.length; j++) {
        tabs[j].classList.toggle('on', tabs[j].getAttribute('data-action') === name);
      }
      Bridge.showBanner(name === 'game');
      if (name !== 'game' && global.Game.board) Game.stop();
      if (name === 'home') this.renderHome();
      if (name === 'levels') this.renderLevels();
      var sc = document.getElementById('screens');
      if (sc) sc.scrollTop = 0;
    },

    syncTop: function () {
      var coins = document.getElementById('coin-count');
      if (coins) coins.textContent = Store.data.coins;
      var stars = document.getElementById('home-stars');
      if (stars) stars.textContent = Store.starsTotal() + '/' + (CAMPAIGN.length * 3);
      var cleared = document.getElementById('home-cleared');
      if (cleared) cleared.textContent = Store.clearedCount() + '/' + CAMPAIGN.length;
      var streak = document.getElementById('home-streak');
      if (streak) streak.textContent = Store.data.daily.streak || 0;
      var dailyBtn = document.getElementById('daily-state');
      if (dailyBtn) dailyBtn.textContent = Store.dailySolvedToday() ? t('daily_done') : t('play_daily');
      var chip = document.getElementById('stage-chip');
      if (chip) chip.textContent = Store.clearedCount() + '/' + CAMPAIGN.length;
    },

    refreshText: function () {
      this.syncTop();
      this.renderHome();
      this.renderLevels();
      this.renderShop();
      this.renderAwards();
      this.renderSettings();
      if (this.screen === 'game') this.renderGameHud(null);
    },

    /* ---------------- home ---------------- */
    renderHome: function () {
      var list = document.getElementById('quest-list');
      if (!list) return;
      var q = Store.rollDay();
      list.innerHTML = '';
      QUESTS.forEach(function (quest) {
        var value = q[quest.field] || 0;
        var done = value >= quest.goal;
        var claimed = q.claimed.indexOf(quest.id) >= 0;
        var row = document.createElement('div');
        row.className = 'quest' + (done ? ' done' : '');
        row.innerHTML =
          '<span class="q-name">' + t(quest.key, { n: quest.arg }) + '</span>' +
          '<span class="q-count">' + Math.min(value, quest.goal) + '/' + quest.goal + '</span>';
        var btn = document.createElement('button');
        btn.className = 'btn tiny' + (claimed ? ' ghost' : done ? ' primary' : ' ghost');
        btn.textContent = claimed ? t('claimed') : t('claim');
        btn.setAttribute('data-action', 'quest-claim');
        btn.setAttribute('data-id', quest.id);
        if (!done || claimed) btn.disabled = true;
        row.appendChild(btn);
        list.appendChild(row);
      });

      var att = document.getElementById('attend-badge');
      if (att) {
        var claimedToday = Store.data.attendance.lastDate === todayISO();
        att.textContent = claimedToday ? '✓' : t('day') + ' ' + Store.attendanceDay();
      }
      this.syncTop();
    },

    claimQuest: function (id) {
      var quest = QUESTS.filter(function (x) { return x.id === id; })[0];
      if (!quest) return;
      var q = Store.rollDay();
      if ((q[quest.field] || 0) < quest.goal) return;
      if (!Store.claimQuest(id)) return;
      Store.addCoins(quest.reward);
      Sound.coin();
      this.toast('+' + quest.reward + ' ' + t('coins'));
      this.renderHome();
      this.syncTop();
    },

    openAttendance: function () {
      var day = Store.attendanceDay();
      var claimed = Store.data.attendance.lastDate === todayISO();
      var html = '<h3>' + t('attendance_title') + '</h3><p class="muted">' + t('attendance_body') + '</p><div class="attend-grid">';
      ATTENDANCE.forEach(function (reward, i) {
        var d = i + 1;
        var isToday = d === day && !claimed;
        var done = d < day || (d === day && claimed);
        html += '<div class="attend-cell' + (isToday ? ' today' : '') + (done ? ' done' : '') + '">' +
          '<span>' + t('day') + ' ' + d + '</span><b>' + reward + '</b><small>' + t('coins') + '</small></div>';
      });
      html += '</div>';
      html += claimed
        ? '<p class="center muted">' + t('reward_claimed') + '</p>'
        : '<button class="btn primary big" data-action="attend-claim">' + t('take_reward') + '</button>';
      html += '<button class="btn ghost" data-action="close-modal">' + t('close') + '</button>';
      this.modal(html);
    },

    claimAttendance: function () {
      var day = Store.claimAttendance();
      if (day === null) return;
      var reward = ATTENDANCE[day - 1];
      Store.addCoins(reward);
      Sound.coin();
      this.toast('+' + reward + ' ' + t('coins'));
      this.closeModal();
      this.renderHome();
      this.syncTop();
      this.checkAwards();
    },

    /* ---------------- levels ---------------- */
    renderLevels: function () {
      var tabs = document.getElementById('world-tabs');
      var grid = document.getElementById('stage-grid');
      if (!tabs || !grid) return;
      var self = this;
      tabs.innerHTML = '';
      STAGES.worlds.forEach(function (w) {
        var b = document.createElement('button');
        b.className = 'world-tab' + (self.world === w.id ? ' on' : '');
        b.textContent = w.cols + '×' + w.rows;
        b.setAttribute('data-action', 'world');
        b.setAttribute('data-id', w.id);
        tabs.appendChild(b);
      });
      var world = STAGES.worlds.filter(function (w) { return w.id === self.world; })[0] || STAGES.worlds[0];
      var title = document.getElementById('world-title');
      if (title) title.textContent = t('world', { n: world.id }) + ' · ' + (I18n.lang === 'ko' ? world.nameKo : world.name);
      var from = (world.id - 1) * 36 + 1;
      var to = world.id * 36;
      var wStars = 0;
      for (var i = from; i <= to; i++) {
        var p = Store.stage(i);
        if (p) wStars += p.stars || 0;
      }
      var starsEl = document.getElementById('world-stars');
      if (starsEl) starsEl.textContent = wStars + '/' + (36 * 3);
      grid.innerHTML = '';
      for (var k = from; k <= to; k++) {
        var cell = document.createElement('button');
        var prog = Store.stage(k);
        var unlocked = Store.isUnlocked(k);
        cell.className = 'stage-cell' + (prog ? ' cleared' : '') + (unlocked ? '' : ' locked');
        cell.setAttribute('data-action', unlocked ? 'stage' : 'locked');
        cell.setAttribute('data-id', k);
        cell.innerHTML = '<b>' + k + '</b><i>' + (prog ? '★'.repeat(prog.stars || 1) : '') + '</i>';
        grid.appendChild(cell);
      }
      this.syncTop();
    },

    playNext: function () {
      var id = Store.data.stats.maxStage || 1;
      while (id < CAMPAIGN.length && Store.stage(id)) id++;
      this.playStage(Math.min(id, CAMPAIGN.length), 'campaign');
    },

    playStage: function (id, mode) {
      this.closeModal();
      var stage = mode === 'daily'
        ? DAILY[Store.dailyIndex()]
        : CAMPAIGN.filter(function (s) { return s.id === id; })[0];
      if (!stage) return;
      this.currentStage = stage;
      this.currentMode = mode;
      this.show('game');
      document.getElementById('game-title').textContent =
        mode === 'daily' ? t('daily_title') : t('stage_label', { n: stage.id });
      var world = STAGES.worlds.filter(function (w) { return w.id === stage.w; })[0];
      document.getElementById('game-world').textContent = world
        ? (I18n.lang === 'ko' ? world.nameKo : world.name)
        : t('daily');
      this.renderRuleLine(stage);
      var self = this;
      Game.start(stage, mode, {
        onWin: function (summary) { self.win(summary); },
        onHud: function (deg) { self.renderGameHud(deg); }
      });
      this.renderGameHud(null);
      this.renderBoosters();
    },

    renderRuleLine: function (stage) {
      var el = document.getElementById('hud-rule');
      if (!el) return;
      var keytag = 'rule_plain';
      if ((stage.strait || []).length) keytag = 'rule_strait';
      else if ((stage.locked || []).length) keytag = 'rule_locked';
      else if ((stage.reef || []).length) keytag = 'rule_reef';
      el.textContent = t(keytag);
      el.setAttribute('data-rule', keytag);
    },

    playDaily: function () {
      this.playStage(0, 'daily');
    },

    leaveGame: function () {
      Game.stop();
      if (this.currentMode === 'daily') this.show('home');
      else this.show('levels');
    },

    renderGameHud: function (degrees) {
      var board = Game.board;
      if (!board) return;
      var deg = degrees || Game.degrees();
      var linked = 0;
      for (var i = 0; i < board.n; i++) if (deg[i] === board.islands[i].num) linked++;
      var islands = document.getElementById('hud-islands');
      if (islands) islands.textContent = linked + '/' + board.n;
      var time = document.getElementById('hud-time');
      if (time) time.textContent = Game.elapsed + 's';
      var combo = document.getElementById('hud-combo');
      if (combo) {
        var fever = Date.now() < Game.feverUntil;
        combo.textContent = fever ? t('fever') : (Game.streak > 2 ? t('combo') + ' ×' + Game.streak : '');
        combo.classList.toggle('fever', fever);
      }
    },

    renderBoosters: function () {
      ['hint', 'undo', 'check'].forEach(function (k) {
        var badge = document.querySelector('[data-action="booster"][data-id="' + k + '"] .badge');
        if (badge) badge.textContent = Store.booster(k);
      });
    },

    useBooster: function (kind) {
      if (!Game.board) return;
      if (Store.booster(kind) <= 0) {
        this.offerBooster(kind);
        return;
      }
      var ok = false;
      if (kind === 'hint') ok = Game.hint();
      else if (kind === 'undo') ok = Game.undo();
      else if (kind === 'check') {
        if (!Game.bridgesBuilt) { this.toast(t('check_empty')); return; }
        var n = Game.check();
        if (n < 0) return;
        this.toast(n === 0 ? t('check_ok') : t('check_bad', { n: n }));
        ok = n > 0;
        if (!ok) { this.renderGameHud(null); return; }
      }
      if (!ok) {
        if (kind === 'hint') this.toast(t('hint_empty'));
        else if (kind === 'undo') this.toast(t('undo_empty'));
        return;
      }
      Store.useBooster(kind);
      this.renderBoosters();
      this.renderGameHud(null);
      renderHudAfter();
    },

    offerBooster: function (kind) {
      var html = '<h3>' + t('boost_title') + '</h3><p class="muted">' + t('booster_none') + '</p>' +
        '<button class="btn primary big" data-action="rewarded" data-id="' + kind + '">' + t('watch_ad') + '</button>' +
        '<button class="btn ghost" data-action="buy-booster" data-id="' + kind + '">' + t('buy') + ' · 40 ' + t('coins') + '</button>' +
        '<button class="btn ghost" data-action="close-modal">' + t('no_thanks') + '</button>';
      this.modal(html);
      var self = this;
      var buy = document.querySelector('[data-action="buy-booster"]');
      if (buy) {
        buy.onclick = function () {
          if (Store.spend(40)) {
            Store.addBooster(kind, 1);
            self.closeModal();
            self.renderBoosters();
            Sound.coin();
          } else {
            self.toast(t('not_enough'));
          }
        };
      }
    },

    startRewarded: function (kind) {
      this.rewardedFor = kind;
      this.closeModal();
      Bridge.rewarded();
    },

    onRewarded: function (granted) {
      if (granted && this.rewardedFor) {
        Store.addBooster(this.rewardedFor, 1);
        this.toast('+1 ' + t(this.rewardedFor));
        Sound.coin();
      }
      this.rewardedFor = null;
      this.renderBoosters();
      this.renderGameHud(null);
    },

    onPrivacyClosed: function () { this.toast(t('settings_privacy')); },

    /* ---------------- win ---------------- */
    win: function (summary) {
      this.lastWin = summary;
      var d = Store.data;
      d.stats.clears++;
      d.stats.islands += summary.islands;
      d.stats.bestStreak = Math.max(d.stats.bestStreak || 0, summary.streak);
      d.stats.anchors = (d.stats.anchors || 0) + (summary.anchors || 0);
      if (summary.boosters === 0) d.stats.noBooster++;
      if (summary.perfect) d.stats.perfect++;
      if (summary.fever) d.stats.fever++;
      if (summary.stars === 3) d.stats.threeStars++;
      var before = Store.stage(summary.stageId) ? Store.stage(summary.stageId).stars : 0;
      if (summary.mode === 'campaign') {
        Store.recordClear(summary.stageId, summary.stars, summary.time);
        Store.noteQuest('clear');
      }
      Store.noteQuest('bridges', summary.bridges);
      var coins = summary.coins;
      if (summary.mode === 'daily') {
        var r = Store.solveDaily();
        Store.noteQuest('daily');
        coins += 25;
        if (!r.already && r.streak >= 2) coins += Math.min(50, r.streak * 4);
      }
      Store.addCoins(coins);
      Store.save();
      this.checkAwards();
      this.syncTop();
      Sound.coin();

      var html = '<div class="win-head">' + t('win_title') + '</div>' +
        '<div class="stars">' +
        '<span class="' + (summary.stars >= 1 ? 'on' : '') + '">★</span>' +
        '<span class="' + (summary.stars >= 2 ? 'on' : '') + '">★</span>' +
        '<span class="' + (summary.stars >= 3 ? 'on' : '') + '">★</span></div>' +
        '<p class="muted">' + t('win_sub') + '</p>' +
        '<div class="win-stats">' +
        '<div><b>' + summary.time + 's</b><span>' + t('time_label') + '</span></div>' +
        '<div><b>' + summary.islands + '</b><span>' + t('island_label') + '</span></div>' +
        '<div><b>' + summary.bridges + '</b><span>' + t('bridges_label') + '</span></div>' +
        '<div><b>+' + coins + '</b><span>' + t('coins') + '</span></div>' +
        '</div>';
      if (summary.fever) html += '<p class="combo-line">' + t('fever') + '</p>';
      if (summary.perfect) html += '<p class="combo-line">' + t('perfect') + '</p>';
      if (summary.stars > before) html += '<p class="muted small">' + t('new_best') + '</p>';
      var isLast = summary.mode === 'campaign' && summary.stageId >= CAMPAIGN.length;
      html += '<div class="row">';
      if (summary.mode === 'campaign' && !isLast) {
        html += '<button class="btn primary big" data-action="next">' + t('next_stage') + '</button>';
      } else {
        html += '<button class="btn primary big" data-action="home">' + t('home') + '</button>';
      }
      html += '<button class="btn ghost" data-action="replay">' + t('replay') + '</button>' +
        '<button class="btn ghost" data-action="leave">' + t('back') + '</button></div>';
      this.modal(html);
      Bridge.interstitial();
    },

    nextStage: function () {
      this.closeModal();
      if (this.currentMode === 'daily') { this.playDaily(); return; }
      var next = this.currentStage.id + 1;
      if (next > CAMPAIGN.length) { this.show('home'); return; }
      this.playStage(next, 'campaign');
    },

    /* ---------------- shop ---------------- */
    renderShop: function () {
      var grid = document.getElementById('shop-grid');
      if (!grid) return;
      grid.innerHTML = '';
      SKINS_SHOP.forEach(function (item) {
        var owned = Store.ownSkin(item.id);
        var active = Store.data.skin === item.id;
        var card = document.createElement('div');
        card.className = 'shop-card' + (active ? ' active' : '');
        var skin = global.PB_SKINS[item.id];
        var sw = [skin.hot, skin.warm, skin.gold].map(function (c) {
          return '<i style="background:' + c + '"></i>';
        }).join('');
        card.innerHTML = '<span class="swatches">' + sw + '</span><b>' + t('skin_' + item.id) + '</b>';
        var btn = document.createElement('button');
        btn.className = 'btn small' + (active ? ' ghost' : ' primary');
        if (active) { btn.textContent = t('equipped'); btn.disabled = true; }
        else if (owned) { btn.textContent = t('equip'); btn.setAttribute('data-action', 'buy-skin'); btn.setAttribute('data-id', item.id); }
        else { btn.textContent = t('buy') + ' ' + item.price; btn.setAttribute('data-action', 'buy-skin'); btn.setAttribute('data-id', item.id); }
        card.appendChild(btn);
        grid.appendChild(card);
      });
    },

    buySkin: function (id) {
      var item = SKINS_SHOP.filter(function (x) { return x.id === id; })[0];
      if (!item) return;
      if (Store.ownSkin(id)) {
        Store.equipSkin(id);
        Render.skin = id;
        this.renderShop();
        this.syncTop();
        return;
      }
      if (!Store.buySkin(id, item.price)) { this.toast(t('not_enough')); return; }
      Render.skin = id;
      Sound.coin();
      this.renderShop();
      this.syncTop();
      this.checkAwards();
    },

    /* ---------------- awards ---------------- */
    renderAwards: function () {
      var list = document.getElementById('award-list');
      if (!list) return;
      var d = Store.data;
      var unlocked = 0;
      list.innerHTML = '';
      AWARDS.forEach(function (a) {
        var got = !!d.awards[a.id];
        if (got) unlocked++;
        var row = document.createElement('div');
        row.className = 'award' + (got ? ' got' : '');
        row.innerHTML = '<span class="a-icon">' + (got ? '★' : '☆') + '</span>' +
          '<span class="a-name">' + t(a.key) + '</span>' +
          '<span class="a-coins">+' + a.coins + '</span>';
        list.appendChild(row);
      });
      var prog = document.getElementById('awards-progress');
      if (prog) prog.textContent = t('awards_progress', { n: unlocked, total: AWARDS.length });
    },

    checkAwards: function () {
      var d = Store.data;
      var newly = [];
      AWARDS.forEach(function (a) {
        if (d.awards[a.id]) return;
        var ok = false;
        try { ok = a.test(d); } catch (e) { ok = false; }
        if (ok && Store.unlockAward(a.id)) {
          Store.addCoins(a.coins);
          newly.push(a);
        }
      });
      if (newly.length) {
        this.toast(t('award_earned') + ' · ' + t(newly[0].key));
        Sound.coin();
        this.renderAwards();
        this.syncTop();
      }
    },

    /* ---------------- settings ---------------- */
    renderSettings: function () {
      var d = Store.data;
      ['sound', 'music', 'vibe'].forEach(function (k) {
        var el = document.querySelector('[data-action="toggle"][data-id="' + k + '"]');
        if (el) el.textContent = d.settings[k] === false ? t('sound_off') : t('sound_on');
      });
      var en = document.querySelector('[data-action="lang"][data-id="en"]');
      var ko = document.querySelector('[data-action="lang"][data-id="ko"]');
      if (en) en.classList.toggle('on', I18n.lang === 'en');
      if (ko) ko.classList.toggle('on', I18n.lang === 'ko');
      var ver = document.getElementById('version-line');
      if (ver) ver.textContent = 'v1.0.0 · com.astrabit.pulsebridge';
    },

    toggle: function (key) {
      var on = !(Store.data.settings[key] === false);
      Store.setSetting(key, on ? false : true);
      if (key === 'music') {
        if (Store.data.settings.music === false) Sound.stopMusic();
        else Sound.startMusic();
      }
      this.renderSettings();
    },

    confirmReset: function () {
      var self = this;
      this.modal('<h3>' + t('reset_confirm') + '</h3>' +
        '<div class="row"><button class="btn primary" id="reset-yes">' + t('yes') + '</button>' +
        '<button class="btn ghost" data-action="close-modal">' + t('no') + '</button></div>');
      var yes = document.getElementById('reset-yes');
      if (yes) {
        yes.onclick = function () {
          Store.reset();
          self.closeModal();
          self.refreshText();
          self.toast('OK');
        };
      }
    },

    tutorial: function () {
      this.modal('<h3>' + t('tutorial_title') + '</h3><p class="muted">' + t('tutorial_body') + '</p>' +
        '<div class="legend">' +
        '<span><i class="isle-sample">3</i>' + t('rule_plain') + '</span>' +
        '<span><i class="bridge-sample"></i>' + t('rule_strait') + '</span>' +
        '<span><i class="anchor-sample"></i>' + t('rule_locked') + '</span>' +
        '<span><i class="reef-sample"></i>' + t('rule_reef') + '</span></div>' +
        '<button class="btn primary big" data-action="tutorial-done">' + t('got_it') + '</button>');
    },

    /* ---------------- chrome ---------------- */
    modal: function (html) {
      var root = document.getElementById('modal-root');
      if (!root) return;
      root.innerHTML = '<div class="modal-back"><div class="modal">' + html + '</div></div>';
      root.classList.add('open');
    },

    closeModal: function () {
      var root = document.getElementById('modal-root');
      if (!root) return;
      root.classList.remove('open');
      root.innerHTML = '';
    },

    toast: function (msg) {
      var el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(this._toastT);
      this._toastT = setTimeout(function () { el.classList.remove('show'); }, 1600);
    },

    onBack: function () {
      var root = document.getElementById('modal-root');
      if (root && root.classList.contains('open')) { this.closeModal(); return true; }
      if (this.screen === 'game') { this.leaveGame(); return true; }
      if (this.screen !== 'home') { this.show('home'); return true; }
      return false;
    }
  };

  function renderHudAfter() {
    if (UI.screen === 'game') UI.renderGameHud(null);
  }

  global.UI = UI;
  global.PB_AWARDS = AWARDS;
})(window);
