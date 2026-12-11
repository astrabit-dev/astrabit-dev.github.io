/* Glow Flow — screens, modals, quests, attendance, awards, shop. */
(function (global) {
  'use strict';

  const STAGES = global.GF_STAGES;
  const CAMPAIGN = STAGES.stages;
  const DAILY = STAGES.daily;
  const t = global.t;

  const THEMES_SHOP = [
    { id: 'neon', price: 0 },
    { id: 'sunset', price: 150 },
    { id: 'ice', price: 200 },
    { id: 'gold', price: 300 }
  ];

  const AWARDS = [
    { id: 'first', key: 'award_first', coins: 30, test: function (d) { return d.stats.clears >= 1; } },
    { id: 'clear10', key: 'award_clear10', coins: 40, test: function (d) { return d.stats.clears >= 10; } },
    { id: 'clear50', key: 'award_clear50', coins: 80, test: function (d) { return d.stats.clears >= 50; } },
    { id: 'clear180', key: 'award_clear180', coins: 300, test: function (d) { return Store.clearedCount() >= 180; } },
    { id: 'stars30', key: 'award_stars30', coins: 50, test: function (d) { return Store.starsTotal() >= 30; } },
    { id: 'stars200', key: 'award_stars200', coins: 180, test: function (d) { return Store.starsTotal() >= 200; } },
    { id: 'world1', key: 'award_world1', coins: 60, test: function (d) { return countRange(1, 36) === 36; } },
    { id: 'worldall', key: 'award_worldall', coins: 400, test: function (d) { return countRange(1, 180) === 180; } },
    { id: 'pairs100', key: 'award_pairs100', coins: 40, test: function (d) { return d.stats.pairs >= 100; } },
    { id: 'pairs1000', key: 'award_pairs1000', coins: 160, test: function (d) { return d.stats.pairs >= 1000; } },
    { id: 'combo4', key: 'award_combo4', coins: 50, test: function (d) { return d.stats.bestCombo >= 4; } },
    { id: 'fever10', key: 'award_fever10', coins: 70, test: function (d) { return d.stats.fever >= 10; } },
    { id: 'daily7', key: 'award_daily7', coins: 90, test: function (d) { return d.daily.streak >= 7; } },
    { id: 'daily30', key: 'award_daily30', coins: 250, test: function (d) { return d.daily.streak >= 30; } },
    { id: 'nobooster10', key: 'award_nobooster10', coins: 80, test: function (d) { return d.stats.noBooster >= 10; } },
    { id: 'perfect5', key: 'award_perfect5', coins: 120, test: function (d) { return d.stats.perfect >= 5; } },
    { id: 'theme3', key: 'award_theme3', coins: 60, test: function (d) { return (d.stats.themesPlayed || []).length >= 3; } },
    { id: 'big9', key: 'award_big9', coins: 100, test: function (d) { return countRange(145, 180) >= 1; } }
  ];

  const AWARD_TEXT = {
    en: {
      award_first: 'First glow', award_clear10: '10 boards cleared', award_clear50: '50 boards cleared',
      award_clear180: 'All 180 boards', award_stars30: '30 stars earned', award_stars200: '200 stars earned',
      award_world1: 'World 1 complete', award_worldall: 'Every world complete', award_pairs100: '100 pairs joined',
      award_pairs1000: '1000 pairs joined', award_combo4: '4 combos in a row', award_fever10: 'Fever 10 times',
      award_daily7: '7 day daily streak', award_daily30: '30 day daily streak', award_nobooster10: '10 clean clears',
      award_perfect5: '5 perfect fills', award_theme3: '3 themes played', award_big9: 'A 9x9 board cleared'
    },
    ko: {
      award_first: '첫 글로우', award_clear10: '보드 10개 클리어', award_clear50: '보드 50개 클리어',
      award_clear180: '180개 보드 전부', award_stars30: '별 30개', award_stars200: '별 200개',
      award_world1: '월드 1 완료', award_worldall: '모든 월드 완료', award_pairs100: '쌍 100개 연결',
      award_pairs1000: '쌍 1000개 연결', award_combo4: '4콤보 달성', award_fever10: '피버 10회',
      award_daily7: '7일 연속 데일리', award_daily30: '30일 연속 데일리', award_nobooster10: '노부스터 10회',
      award_perfect5: '완벽한 채움 5회', award_theme3: '테마 3종 플레이', award_big9: '9x9 보드 클리어'
    }
  };

  function countRange(from, to) {
    let n = 0;
    for (let i = from; i <= to; i++) if (Store.stage(i)) n++;
    return n;
  }

  const QUESTS = [
    { id: 'clear3', goal: 3, field: 'clear', reward: 40, key: 'quest_clear', arg: 3 },
    { id: 'pairs12', goal: 12, field: 'pairs', reward: 30, key: 'quest_pairs', arg: 12 },
    { id: 'daily1', goal: 1, field: 'daily', reward: 60, key: 'quest_daily' }
  ];

  const ATTENDANCE = [20, 30, 40, 50, 60, 80, 150];

  const UI = {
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
        const self0 = this;
        setTimeout(function () { if (!Store.data.tutorial && self0.screen === 'home') self0.tutorial(); }, 700);
      }
      Sound.startMusic();
    },

    bind: function () {
      const self = this;
      document.addEventListener('click', function (ev) {
        const el = ev.target.closest('[data-action]');
        if (!el) return;
        const action = el.getAttribute('data-action');
        const id = el.getAttribute('data-id');
        self.action(action, id, el);
      });
      window.addEventListener('resize', function () {
        if (self.screen === 'game' && global.Game.puz) Game.relayout();
      });
    },

    action: function (action, id, el) {
      Sound.unlock();
      Sound.tap();
      switch (action) {
        case 'home': this.show('home'); break;
        case 'levels': Store.data.stats.maxStage = Store.data.stats.maxStage || 1; this.show('levels'); break;
        case 'shop': this.show('shop'); break;
        case 'awards': this.renderAwards(); this.show('awards'); break;
        case 'settings': this.show('settings'); break;
        case 'play': this.playNext(); break;
        case 'daily': this.playDaily(); break;
        case 'world': this.world = +id; this.renderLevels(); break;
        case 'stage': this.playStage(+id, 'campaign'); break;
        case 'back': this.show('levels'); this.renderLevels(); break;
        case 'leave': this.leaveGame(); break;
        case 'booster': this.useBooster(id, el); break;
        case 'next': this.nextStage(); break;
        case 'replay': this.playStage(this.currentStage.id, this.currentMode); break;
        case 'lang': I18n.setLang(id); this.renderLevels(); this.renderShop(); this.renderAwards(); this.renderSettings(); this.syncTop(); break;
        case 'toggle': this.toggle(id, el); break;
        case 'privacy-options': Bridge.privacyOptions(); break;
        case 'privacy-policy': Bridge.openPrivacyPolicy(); break;
        case 'reset-progress': this.confirmReset(); break;
        case 'buy-theme': this.buyTheme(id); break;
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
      const screens = document.querySelectorAll('.screen');
      for (let i = 0; i < screens.length; i++) {
        screens[i].classList.toggle('active', screens[i].id === 'screen-' + name);
      }
      const tabs = document.querySelectorAll('.tabbar button');
      for (let i = 0; i < tabs.length; i++) {
        tabs[i].classList.toggle('on', tabs[i].getAttribute('data-action') === name);
      }
      Bridge.showBanner(name === 'game');
      if (name !== 'game' && global.Game.puz) Game.stop();
      if (name === 'home') this.renderHome();
      if (name === 'levels') this.renderLevels();
    },

    syncTop: function () {
      const coins = document.getElementById('coin-count');
      if (coins) coins.textContent = Store.data.coins;
      const stars = document.getElementById('home-stars');
      if (stars) stars.textContent = Store.starsTotal() + '/' + (CAMPAIGN.length * 3);
      const cleared = document.getElementById('home-cleared');
      if (cleared) cleared.textContent = Store.clearedCount() + '/' + CAMPAIGN.length;
      const streak = document.getElementById('home-streak');
      if (streak) streak.textContent = Store.data.daily.streak || 0;
      const dailyBtn = document.getElementById('daily-state');
      if (dailyBtn) {
        dailyBtn.textContent = Store.dailySolvedToday() ? t('daily_done') : t('play_daily');
      }
      const scoreChip = document.getElementById('stage-chip');
      if (scoreChip) scoreChip.textContent = Store.clearedCount() + '/' + CAMPAIGN.length;
    },

    refreshText: function () {
      this.syncTop();
      this.renderHome();
      this.renderLevels();
      this.renderShop();
      this.renderAwards();
      this.renderSettings();
      if (this.screen === 'game' && global.Game.puz) this.renderGameHud();
    },

    /* ---------------- home ---------------- */
    renderHome: function () {
      const list = document.getElementById('quest-list');
      if (!list) return;
      const q = Store.rollDay();
      list.innerHTML = '';
      QUESTS.forEach(function (quest) {
        const done = (q[quest.field] || 0) >= quest.goal;
        const claimed = q.claimed.indexOf(quest.id) >= 0;
        const row = document.createElement('div');
        row.className = 'quest' + (done ? ' done' : '');
        const label = t(quest.key, { n: quest.arg });
        row.innerHTML =
          '<span class="q-name">' + label + '</span>' +
          '<span class="q-bar"><i style="width:' + Math.min(100, ((q[quest.field] || 0) / quest.goal) * 100) + '%"></i></span>' +
          '<span class="q-count">' + Math.min(q[quest.field] || 0, quest.goal) + '/' + quest.goal + '</span>';
        const btn = document.createElement('button');
        btn.className = 'btn tiny' + (claimed ? ' ghost' : done ? ' primary' : ' ghost');
        btn.textContent = claimed ? t('claimed') : t('claim');
        btn.setAttribute('data-action', 'quest-claim');
        btn.setAttribute('data-id', quest.id);
        if (!done || claimed) btn.disabled = true;
        row.appendChild(btn);
        list.appendChild(row);
      });

      const att = document.getElementById('attend-badge');
      if (att) {
        const day = Store.data.attendance.lastDate === new Date().toISOString().slice(0, 10)
          ? '✓' : t('day') + ' ' + Store.attendanceDay();
        att.textContent = day;
      }
      this.syncTop();
    },

    claimQuest: function (id) {
      const quest = QUESTS.filter(function (q) { return q.id === id; })[0];
      if (!quest) return;
      const q = Store.rollDay();
      if ((q[quest.field] || 0) < quest.goal) return;
      if (!Store.claimQuest(id)) return;
      Store.addCoins(quest.reward);
      Sound.coin();
      this.toast('+' + quest.reward + ' ' + t('coins'));
      this.renderHome();
      this.syncTop();
    },

    openAttendance: function () {
      const day = Store.attendanceDay();
      const claimed = Store.data.attendance.lastDate === new Date().toISOString().slice(0, 10);
      let html = '<h3>' + t('attendance_title') + '</h3><p class="muted">' + t('attendance_body') + '</p><div class="attend-grid">';
      ATTENDANCE.forEach(function (reward, i) {
        const d = i + 1;
        const isToday = d === day && !claimed;
        const done = d < day || (d === day && claimed);
        html += '<div class="attend-cell' + (isToday ? ' today' : '') + (done ? ' done' : '') + '">' +
          '<span>' + t('day') + ' ' + d + '</span><b>' + reward + '</b>' +
          '<small>' + t('coins') + '</small></div>';
      });
      html += '</div>';
      if (!claimed) {
        html += '<button class="btn primary big" data-action="attend-claim">' + t('take_reward') + '</button>';
      } else {
        html += '<p class="center muted">' + t('reward_claimed') + '</p>';
      }
      html += '<button class="btn ghost" data-action="close-modal">' + t('close') + '</button>';
      this.modal(html);
    },

    claimAttendance: function () {
      const day = Store.claimAttendance();
      if (day === null) return;
      const reward = ATTENDANCE[day - 1];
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
      const tabs = document.getElementById('world-tabs');
      const grid = document.getElementById('stage-grid');
      if (!tabs || !grid) return;
      const self = this;
      tabs.innerHTML = '';
      STAGES.worlds.forEach(function (w) {
        const b = document.createElement('button');
        b.className = 'world-tab' + (self.world === w.id ? ' on' : '');
        b.textContent = w.cols + '×' + w.rows;
        b.setAttribute('data-action', 'world');
        b.setAttribute('data-id', w.id);
        tabs.appendChild(b);
      });
      const world = STAGES.worlds.filter(function (w) { return w.id === self.world; })[0] || STAGES.worlds[0];
      const title = document.getElementById('world-title');
      const name = I18n.lang === 'ko' ? world.nameKo : world.name;
      if (title) title.textContent = t('world') + ' ' + world.id + ' · ' + name;
      const starsEl = document.getElementById('world-stars');
      let wStars = 0;
      const from = (world.id - 1) * 36 + 1, to = world.id * 36;
      for (let i = from; i <= to; i++) {
        const p = Store.stage(i);
        if (p) wStars += p.stars || 0;
      }
      if (starsEl) starsEl.textContent = wStars + '/' + (36 * 3);
      grid.innerHTML = '';
      for (let i = from; i <= to; i++) {
        const cell = document.createElement('button');
        const prog = Store.stage(i);
        const unlocked = Store.isUnlocked(i);
        cell.className = 'stage-cell' + (prog ? ' cleared' : '') + (unlocked ? '' : ' locked');
        cell.setAttribute('data-action', unlocked ? 'stage' : 'locked');
        cell.setAttribute('data-id', i);
        cell.innerHTML = '<b>' + i + '</b><i>' + (prog ? '★'.repeat(prog.stars || 1) : '') + '</i>';
        grid.appendChild(cell);
      }
      this.syncTop();
    },

    playNext: function () {
      let id = Store.data.stats.maxStage || 1;
      while (id < CAMPAIGN.length && Store.stage(id)) id++;
      this.playStage(Math.min(id, CAMPAIGN.length), 'campaign');
    },

    playStage: function (id, mode) {
      this.closeModal();
      const stage = mode === 'daily'
        ? DAILY[Store.dailyIndex()]
        : CAMPAIGN.filter(function (s) { return s.id === id; })[0];
      if (!stage) return;
      this.currentStage = stage;
      this.currentMode = mode;
      this.show('game');
      document.getElementById('game-title').textContent =
        mode === 'daily' ? t('daily_title') : t('stage_label', { n: stage.id });
      const world = STAGES.worlds.filter(function (w) { return w.id === stage.w; })[0];
      document.getElementById('game-world').textContent = world
        ? (I18n.lang === 'ko' ? world.nameKo : world.name)
        : t('daily');
      const self = this;
      Game.start(stage, mode, {
        onWin: function (summary) { self.win(summary); },
        onPair: function (colour, combo) { self.renderGameHud(); self.flashCombo(combo); }
      });
      Game.onTick = function () { self.renderGameHud(); };
      this.renderGameHud();
      this.renderBoosters();
      document.getElementById('board-wrap').classList.toggle('bridge-board', stage.bridges.length > 0);
    },

    playDaily: function () {
      this.playStage(0, 'daily');
    },

    leaveGame: function () {
      Game.stop();
      if (this.currentMode === 'daily') this.show('home');
      else this.show('levels');
    },

    renderGameHud: function () {
      const pairs = document.getElementById('hud-pairs');
      if (!pairs || !Game.puz) return;
      pairs.textContent = Game.countPairs() + '/' + Game.puz.pairs.length;
      const cells = document.getElementById('hud-cells');
      if (cells) cells.textContent = Game.state.covered + '/' + Game.puz.validCount;
      const time = document.getElementById('hud-time');
      if (time) time.textContent = Game.elapsed + 's';
      const combo = document.getElementById('hud-combo');
      if (combo) {
        const fever = Date.now() < Game.feverUntil;
        combo.textContent = fever ? t('fever') : (Game.combo > 1 ? t('combo') + ' ×' + Game.combo : '');
        combo.classList.toggle('fever', fever);
      }
    },

    flashCombo: function (combo) {
      const el = document.getElementById('hud-combo');
      if (!el || combo < 2) return;
      el.classList.add('pop');
      setTimeout(function () { el.classList.remove('pop'); }, 320);
    },

    renderBoosters: function () {
      const map = { hint: 'hint', undo: 'undo', preview: 'preview' };
      Object.keys(map).forEach(function (k) {
        const badge = document.querySelector('[data-action="booster"][data-id="' + k + '"] .badge');
        if (badge) badge.textContent = Store.booster(k);
      });
    },

    useBooster: function (kind) {
      if (!Game.puz) return;
      if (Store.booster(kind) <= 0) {
        this.offerBooster(kind);
        return;
      }
      let ok = false;
      if (kind === 'hint') ok = Game.hint();
      else if (kind === 'undo') ok = Game.clearPath();
      else if (kind === 'preview') ok = Game.preview();
      if (!ok) return;
      Store.useBooster(kind);
      this.renderBoosters();
      this.renderGameHud();
    },

    offerBooster: function (kind) {
      const html = '<h3>' + t('boost_title') + '</h3><p class="muted">' + t('booster_none') + '</p>' +
        '<button class="btn primary big" data-action="rewarded" data-id="' + kind + '">' + t('watch_ad') + '</button>' +
        '<button class="btn ghost" data-action="buy-booster" data-id="' + kind + '">' + t('buy') + ' · 40 ' + t('coins') + '</button>' +
        '<button class="btn ghost" data-action="close-modal">' + t('no_thanks') + '</button>';
      this.modal(html);
      const self = this;
      const buy = document.querySelector('[data-action="buy-booster"]');
      if (buy) buy.onclick = function () {
        if (Store.spend(40)) {
          Store.addBooster(kind, 1);
          self.closeModal();
          self.renderBoosters();
          Sound.coin();
        } else {
          self.toast(t('not_enough'));
        }
      };
    },

    startRewarded: function (kind) {
      this.rewardedFor = kind;
      this.closeModal();
      Bridge.rewarded();
    },

    onRewarded: function (granted) {
      if (granted && this.rewardedFor) {
        Store.addBooster(this.rewardedFor, 1);
        this.toast('+1 ' + t(this.rewardedFor === 'hint' ? 'hint' : this.rewardedFor === 'undo' ? 'undo' : 'preview'));
        Sound.coin();
      }
      this.rewardedFor = null;
      this.renderBoosters();
      this.renderGameHud();
    },

    onPrivacyClosed: function () { this.toast(t('settings_privacy')); },

    /* ---------------- win ---------------- */
    win: function (summary) {
      this.lastWin = summary;
      const d = Store.data;
      d.stats.clears++;
      d.stats.pairs += summary.pairs;
      d.stats.bestCombo = Math.max(d.stats.bestCombo || 0, summary.combo);
      if (summary.boosters === 0) d.stats.noBooster++;
      if (summary.perfect) d.stats.perfect++;
      const beforeStars = Store.stage(summary.stageId) ? Store.stage(summary.stageId).stars : 0;
      if (summary.mode === 'campaign') {
        Store.recordClear(summary.stageId, summary.stars, summary.time);
        Store.noteQuest('clear');
      }
      Store.noteQuest('pairs', summary.pairs);
      d.stats.threeStars += summary.stars === 3 ? 1 : 0;
      let coins = 12 + summary.stars * 6;
      if (summary.mode === 'daily') {
        const r = Store.solveDaily();
        Store.noteQuest('daily');
        coins += 25;
        if (!r.already && r.streak >= 2) coins += Math.min(50, r.streak * 4);
        d.stats.fever += Date.now() < Game.feverUntil ? 1 : 0;
      }
      Store.addCoins(coins);
      Store.save();
      this.checkAwards();
      this.syncTop();
      Sound.coin();

      const stage = this.currentStage;
      let html = '<div class="win-head">' + t('win_title') + '</div>' +
        '<div class="stars">' +
        '<span class="' + (summary.stars >= 1 ? 'on' : '') + '">★</span>' +
        '<span class="' + (summary.stars >= 2 ? 'on' : '') + '">★</span>' +
        '<span class="' + (summary.stars >= 3 ? 'on' : '') + '">★</span></div>' +
        '<p class="muted">' + t('win_sub') + '</p>' +
        '<div class="win-stats">' +
        '<div><b>' + summary.time + 's</b><span>' + t('stage') + '</span></div>' +
        '<div><b>' + summary.pairs + '/' + summary.pairs + '</b><span>' + t('pairs_done') + '</span></div>' +
        '<div><b>+' + coins + '</b><span>' + t('coins') + '</span></div>' +
        '</div>';
      if (summary.combo >= 2) html += '<p class="combo-line">' + t('combo') + ' ×' + summary.combo + '</p>';
      if (summary.perfect) html += '<p class="combo-line">' + t('perfect') + '</p>';
      if (summary.stars > beforeStars) html += '<p class="muted small">' + t('new_best') + '</p>';
      const isLast = summary.mode === 'campaign' && summary.stageId >= CAMPAIGN.length;
      html += '<div class="row">';
      if (summary.mode === 'campaign' && !isLast) {
        html += '<button class="btn primary big" data-action="next">' + t('next_stage') + '</button>';
      } else {
        html += '<button class="btn primary big" data-action="home">' + t('home') + '</button>';
      }
      html += '<button class="btn ghost" data-action="replay">' + t('replay') + '</button>' +
        '<button class="btn ghost" data-action="leave">' + t('back') + '</button></div>';
      this.modal(html);
      void stage;
      Bridge.interstitial();
    },

    nextStage: function () {
      this.closeModal();
      if (this.currentMode === 'daily') { this.playDaily(); return; }
      const next = this.currentStage.id + 1;
      if (next > CAMPAIGN.length) { this.show('home'); return; }
      this.playStage(next, 'campaign');
    },

    /* ---------------- shop ---------------- */
    renderShop: function () {
      const grid = document.getElementById('shop-grid');
      if (!grid) return;
      grid.innerHTML = '';
      THEMES_SHOP.forEach(function (item) {
        const owned = Store.ownTheme(item.id);
        const active = Store.data.theme === item.id;
        const card = document.createElement('div');
        card.className = 'shop-card' + (active ? ' active' : '');
        const sw = THEMES[item.id].dots.slice(0, 4).map(function (c) {
          return '<i style="background:' + c + '"></i>';
        }).join('');
        card.innerHTML = '<span class="swatches">' + sw + '</span>' +
          '<b>' + t('theme_' + item.id) + '</b>';
        const btn = document.createElement('button');
        btn.className = 'btn small' + (active ? ' ghost' : ' primary');
        if (active) { btn.textContent = t('equipped'); btn.disabled = true; }
        else if (owned) { btn.textContent = t('equip'); btn.setAttribute('data-action', 'buy-theme'); btn.setAttribute('data-id', item.id); }
        else { btn.textContent = t('buy') + ' ' + item.price; btn.setAttribute('data-action', 'buy-theme'); btn.setAttribute('data-id', item.id); }
        card.appendChild(btn);
        grid.appendChild(card);
      });
    },

    buyTheme: function (id) {
      const item = THEMES_SHOP.filter(function (t2) { return t2.id === id; })[0];
      if (!item) return;
      if (Store.ownTheme(id)) {
        Store.equipTheme(id);
        Render.theme = id;
        this.renderShop();
        this.syncTop();
        return;
      }
      if (!Store.buyTheme(id, item.price)) { this.toast(t('not_enough')); return; }
      Render.theme = id;
      Sound.coin();
      this.renderShop();
      this.syncTop();
      this.checkAwards();
    },

    /* ---------------- awards ---------------- */
    renderAwards: function () {
      const list = document.getElementById('award-list');
      if (!list) return;
      const d = Store.data;
      const lang = I18n.lang === 'ko' ? 'ko' : 'en';
      let unlocked = 0;
      list.innerHTML = '';
      AWARDS.forEach(function (a) {
        const got = !!d.awards[a.id];
        if (got) unlocked++;
        const row = document.createElement('div');
        row.className = 'award' + (got ? ' got' : '');
        row.innerHTML = '<span class="a-icon">' + (got ? '★' : '☆') + '</span>' +
          '<span class="a-name">' + (AWARD_TEXT[lang][a.key] || a.key) + '</span>' +
          '<span class="a-coins">+' + a.coins + '</span>';
        list.appendChild(row);
      });
      const prog = document.getElementById('awards-progress');
      if (prog) prog.textContent = t('awards_progress', { n: unlocked, total: AWARDS.length });
    },

    checkAwards: function () {
      const self = this;
      const d = Store.data;
      let newly = [];
      AWARDS.forEach(function (a) {
        if (d.awards[a.id]) return;
        let ok = false;
        try { ok = a.test(d); } catch (e) { ok = false; }
        if (ok && Store.unlockAward(a.id)) {
          Store.addCoins(a.coins);
          newly.push(a);
        }
      });
      if (newly.length) {
        const lang = I18n.lang === 'ko' ? 'ko' : 'en';
        this.toast(t('award_earned') + ' · ' + (AWARD_TEXT[lang][newly[0].key] || ''));
        Sound.coin();
        self.renderAwards();
        self.syncTop();
      }
    },

    /* ---------------- settings ---------------- */
    renderSettings: function () {
      const d = Store.data;
      ['sound', 'music', 'vibe'].forEach(function (k) {
        const el = document.querySelector('[data-action="toggle"][data-id="' + k + '"]');
        if (el) el.textContent = d.settings[k] === false ? t('sound_off') : t('sound_on');
      });
      const langEn = document.querySelector('[data-action="lang"][data-id="en"]');
      const langKo = document.querySelector('[data-action="lang"][data-id="ko"]');
      if (langEn) langEn.classList.toggle('on', I18n.lang === 'en');
      if (langKo) langKo.classList.toggle('on', I18n.lang === 'ko');
      const ver = document.getElementById('version-line');
      if (ver) ver.textContent = 'v1.0.0 · com.astrabit.glowflow';
    },

    toggle: function (key) {
      const on = !(Store.data.settings[key] === false);
      Store.setSetting(key, on ? false : true);
      if (key === 'music') {
        if (Store.data.settings.music === false) Sound.stopMusic();
        else Sound.startMusic();
      }
      this.renderSettings();
    },

    confirmReset: function () {
      const self = this;
      this.modal('<h3>' + t('reset_confirm') + '</h3>' +
        '<div class="row"><button class="btn primary" id="reset-yes">' + t('yes') + '</button>' +
        '<button class="btn ghost" data-action="close-modal">' + t('no') + '</button></div>');
      const yes = document.getElementById('reset-yes');
      if (yes) yes.onclick = function () {
        Store.reset();
        self.closeModal();
        self.refreshText();
        self.toast('OK');
      };
    },

    tutorial: function () {
      this.modal('<h3>' + t('tutorial_title') + '</h3><p class="muted">' + t('tutorial_body') + '</p>' +
        '<div class="legend">' +
        '<span><i class="dot-sample"></i>' + t('drag_hint') + '</span>' +
        '<span><i class="bridge-sample"></i>' + t('bridge_hint') + '</span>' +
        '<span><i class="portal-sample"></i>' + t('portal_hint') + '</span></div>' +
        '<button class="btn primary big" data-action="tutorial-done">' + t('got_it') + '</button>');
    },

    /* ---------------- chrome ---------------- */
    modal: function (html) {
      const root = document.getElementById('modal-root');
      if (!root) return;
      root.innerHTML = '<div class="modal-back"><div class="modal">' + html + '</div></div>';
      root.classList.add('open');
    },

    closeModal: function () {
      const root = document.getElementById('modal-root');
      if (!root) return;
      root.classList.remove('open');
      root.innerHTML = '';
    },

    toast: function (msg) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(this._toastT);
      this._toastT = setTimeout(function () { el.classList.remove('show'); }, 1600);
    },

    onBack: function () {
      if (document.getElementById('modal-root').classList.contains('open')) {
        this.closeModal();
        return true;
      }
      if (this.screen === 'game') { this.leaveGame(); return true; }
      if (this.screen !== 'home') { this.show('home'); return true; }
      return false;
    }
  };

  global.UI = UI;
  global.GF_AWARDS = AWARDS;
})(window);
