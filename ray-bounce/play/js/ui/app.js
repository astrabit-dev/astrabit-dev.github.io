/* Ray Bounce — screens, stage list, shop, awards, settings, modals. */
(function (global) {
  'use strict';

  const App = {
    screen: 'home',
    world: 1,
    lastClearAt: 0,
    clearsSinceAd: 0,

    init() {
      Store.load();
      I18n.lang = I18n.detect();
      document.documentElement.lang = I18n.lang;
      Render.init(document.getElementById('board'));
      this.applyTheme();
      this.bind();
      this.refresh();
      this.show('home');
      const v = document.getElementById('version-line');
      if (v) v.textContent = I18n.t('version', { v: Bridge.version() });
      if (Store.data.settings.music) Sound.startMusic();
      Bridge.showBanner(true);
    },

    theme() {
      const id = Store.data.theme;
      return (META.themes || []).find((t) => t.id === id) || META.themes[0];
    },

    applyTheme() {
      const th = this.theme();
      const r = document.documentElement.style;
      r.setProperty('--bg', th.bg);
      r.setProperty('--bg2', th.bg2);
      r.setProperty('--board', th.board);
      r.setProperty('--cell', th.cell);
      r.setProperty('--accent', th.accent);
      r.setProperty('--accent2', th.accent2);
    },

    bind() {
      document.addEventListener('click', (ev) => {
        const el = ev.target.closest('[data-action]');
        if (!el) return;
        const a = el.getAttribute('data-action');
        const id = el.getAttribute('data-id');
        this.action(a, id, el);
      });
      const canvas = document.getElementById('board');
      canvas.addEventListener('pointerdown', (ev) => {
        if (this.screen !== 'game') return;
        const cell = Render.cellAt(ev.clientX, ev.clientY);
        if (!cell) return;
        if (Game.tap(cell)) this.syncGame();
        if (this.trayEl()) this.renderTray();
      });
      global.addEventListener('resize', () => {
        if (this.screen === 'game') Render.resize();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && this.screen === 'game') this.action('leave');
      });
    },

    action(a, id, el) {
      Sound.unlock();
      if (a === 'home') this.show('home');
      else if (a === 'levels') { this.show('levels'); this.renderLevels(this.world); }
      else if (a === 'shop') { this.show('shop'); this.renderShop(); }
      else if (a === 'awards') { this.show('awards'); this.renderAwards(); }
      else if (a === 'settings') { this.show('settings'); this.renderSettings(); }
      else if (a === 'continue') this.continuePlay();
      else if (a === 'daily') this.openDaily();
      else if (a === 'world') { this.world = Number(id); this.renderLevels(this.world); }
      else if (a === 'stage') this.openStage(Number(id));
      else if (a === 'leave') this.leaveGame();
      else if (a === 'lang') { I18n.set(id); this.applyTheme(); this.refresh(); this.rerender(); }
      else if (a === 'toggle') this.toggle(id);
      else if (a === 'booster') this.useBooster(id);
      else if (a === 'tray') { Game.pickTray(Number(id)); this.renderTray(); }
      else if (a === 'theme-buy') this.themeBuy(id);
      else if (a === 'theme-use') { Store.equipTheme(id); this.applyTheme(); this.renderShop(); }
      else if (a === 'quest-claim') this.claimQuest(id);
      else if (a === 'privacy-policy') this.privacyModal();
      else if (a === 'privacy-options') { if (!Bridge.privacyOptions()) this.toast(I18n.t('settings_privacy')); }
      else if (a === 'reset-progress') this.resetModal();
      else if (a === 'reset-yes') { Store.reset(); this.closeModal(); this.refresh(); this.show('home'); }
      else if (a === 'close-modal') this.closeModal();
      else if (a === 'next') this.nextStage();
      else if (a === 'retry') this.retry();
      else if (a === 'booster-ad') this.rewardedBooster(id);
      else if (a === 'booster-coin') this.buyBooster(id);
      else if (a === 'quit') Bridge.exit();
      Sound.play('ui');
    },

    show(name) {
      this.screen = name;
      document.querySelectorAll('.screen').forEach((s) => {
        s.classList.toggle('active', s.id === 'screen-' + name);
      });
      document.querySelectorAll('.tabbar button').forEach((b) => {
        b.classList.toggle('on', b.getAttribute('data-action') === name);
      });
      Bridge.showBanner(name !== 'game');
      if (name === 'home') this.renderHome();
      if (name === 'levels') this.renderLevels(this.world);
      if (name === 'shop') this.renderShop();
      if (name === 'awards') this.renderAwards();
      if (name === 'settings') this.renderSettings();
      if (name === 'game') setTimeout(() => Render.resize(), 30);
      I18n.applyDom();
    },

    refresh() {
      I18n.applyDom();
      document.getElementById('coin-count').textContent = Store.data.coins;
      this.renderHome();
      this.updateToggles();
      const v = document.getElementById('version-line');
      if (v) v.textContent = I18n.t('version', { v: Bridge.version() });
      this.checkAwards();
    },

    rerender() {
      this.renderHome();
      if (this.screen === 'levels') this.renderLevels(this.world);
      if (this.screen === 'shop') this.renderShop();
      if (this.screen === 'awards') this.renderAwards();
      if (this.screen === 'settings') this.renderSettings();
      if (this.screen === 'game') this.syncGame();
    },

    worldName(w) {
      const m = (META.worlds || []).find((x) => x.id === w);
      if (!m) return 'World ' + w;
      return I18n.lang === 'ko' ? m.ko : m.en;
    },

    renderHome() {
      const cleared = Store.clearedCount();
      const stars = Store.starsTotal();
      document.getElementById('home-stars').textContent = stars + '/540';
      document.getElementById('home-cleared').textContent = cleared + '/180';
      document.getElementById('home-streak').textContent = Store.data.daily.streak || 0;
      const btn = document.getElementById('continue-btn');
      const next = Math.min(180, (Store.data.stats.maxStage || 1));
      btn.textContent = cleared ? I18n.t('continue') : I18n.t('play');
      const d = document.getElementById('daily-btn');
      if (Store.dailySolvedToday()) {
        d.querySelector('.daily-cta').textContent = I18n.t('daily_done');
      } else {
        d.querySelector('.daily-cta').textContent = I18n.t('play_daily');
      }
      this.renderQuests();
      document.getElementById('continue-btn').setAttribute('data-next', String(next));
    },

    renderQuests() {
      const box = document.getElementById('quest-list');
      if (!box) return;
      const q = Store.rollDay();
      box.innerHTML = '';
      (META.quests || []).forEach((quest) => {
        const have = quest.id === 'clear' ? q.clear : quest.id === 'rotate' ? q.rotate : q.daily;
        const done = have >= quest.goal;
        const claimed = q.claimed.indexOf(quest.id) >= 0;
        const row = document.createElement('div');
        row.className = 'quest-row' + (done ? ' done' : '');
        const qkey = { clear: 'quest_clear', rotate: 'quest_rotate', daily: 'quest_daily' }[quest.id];
        row.innerHTML = '<span class="q-text">' + I18n.t(qkey, { n: quest.goal }) +
          '<small>' + Math.min(have, quest.goal) + '/' + quest.goal + '</small></span>';
        const b = document.createElement('button');
        b.className = 'btn small' + (claimed ? ' ghost' : '');
        b.textContent = claimed ? I18n.t('claimed') : (done ? I18n.t('claim') : '+' + quest.reward);
        if (done && !claimed) {
          b.setAttribute('data-action', 'quest-claim');
          b.setAttribute('data-id', quest.id);
        } else {
          b.disabled = true;
        }
        row.appendChild(b);
        box.appendChild(row);
      });
    },

    claimQuest(id) {
      const quest = META.quests.find((x) => x.id === id);
      if (!quest) return;
      if (!Store.claimQuest(id)) return;
      Store.addCoins(quest.reward);
      Sound.play('coin');
      this.refresh();
    },

    renderLevels(world) {
      const tabs = document.getElementById('world-tabs');
      tabs.innerHTML = '';
      (META.worlds || []).forEach((w) => {
        const b = document.createElement('button');
        const unlocked = w.id === 1 || Store.stage(w.id * 30 - 30) || Store.stage((w.id - 1) * 30);
        b.textContent = String(w.id);
        b.className = (w.id === world ? 'on ' : '') + (unlocked ? '' : 'locked');
        b.setAttribute('data-action', 'world');
        b.setAttribute('data-id', String(w.id));
        tabs.appendChild(b);
      });
      document.getElementById('world-title').textContent = I18n.t('world_n', { n: world }) + ' · ' + this.worldName(world);
      const meta = (META.worlds || []).find((w) => w.id === world);
      document.getElementById('world-gimmick').textContent = meta ? (I18n.lang === 'ko' ? meta.gKo : meta.gEn) : '';
      let stars = 0;
      const grid = document.getElementById('stage-grid');
      grid.innerHTML = '';
      for (let i = 1; i <= 30; i++) {
        const id = (world - 1) * 30 + i;
        const p = Store.stage(id);
        const unlocked = Store.isUnlocked(id);
        if (p) stars += p.stars || 0;
        const b = document.createElement('button');
        b.className = 'stage-btn' + (p ? ' done' : '') + (unlocked ? '' : ' locked');
        b.innerHTML = '<b>' + i + '</b><span class="s">' +
          (p ? '★'.repeat(p.stars) : (unlocked ? '' : '·')) + '</span>';
        if (unlocked) {
          b.setAttribute('data-action', 'stage');
          b.setAttribute('data-id', String(id));
        }
        grid.appendChild(b);
      }
      document.getElementById('world-stars').textContent = stars + '/90';
    },

    renderShop() {
      const box = document.getElementById('shop-grid');
      box.innerHTML = '';
      (META.themes || []).forEach((t) => {
        const owned = Store.ownTheme(t.id);
        const active = Store.data.theme === t.id;
        const card = document.createElement('div');
        card.className = 'theme-card' + (active ? ' active' : '');
        card.style.background = 'linear-gradient(160deg,' + t.bg2 + ',' + t.bg + ')';
        card.innerHTML = '<div class="swatch" style="background:linear-gradient(120deg,' + t.accent + ',' + t.accent2 + ')"></div>' +
          '<h3>' + (I18n.lang === 'ko' ? t.ko : t.en) + '</h3>' +
          '<p class="muted">' + (owned ? '' : t.price + ' coins') + '</p>';
        const b = document.createElement('button');
        b.className = 'btn small' + (active ? ' ghost' : '');
        b.textContent = active ? I18n.t('theme_active') : (owned ? I18n.t('theme_use') : I18n.t('theme_unlock'));
        if (active) b.disabled = true;
        else if (owned) { b.setAttribute('data-action', 'theme-use'); b.setAttribute('data-id', t.id); }
        else { b.setAttribute('data-action', 'theme-buy'); b.setAttribute('data-id', t.id); }
        card.appendChild(b);
        box.appendChild(card);
      });
    },

    themeBuy(id) {
      const t = META.themes.find((x) => x.id === id);
      if (!t) return;
      if (!Store.buyTheme(id, t.price)) { this.toast(I18n.t('booster_coins', { n: t.price })); Sound.play('deny'); return; }
      Sound.play('coin');
      this.applyTheme();
      this.refresh();
      this.renderShop();
    },

    renderAwards() {
      const box = document.getElementById('award-list');
      box.innerHTML = '';
      const unlocked = Object.keys(Store.data.awards).length;
      document.getElementById('awards-progress').textContent =
        I18n.t('awards_progress', { n: unlocked, m: (META.awards || []).length });
      (META.awards || []).forEach((a) => {
        const on = !!Store.data.awards[a.id];
        const row = document.createElement('div');
        row.className = 'award-row' + (on ? ' on' : '');
        row.innerHTML = '<span class="a-badge">' + (on ? '★' : '☆') + '</span><span><b>' +
          (I18n.lang === 'ko' ? a.ko : a.en) + '</b><small>' +
          (I18n.lang === 'ko' ? a.dKo : a.dEn) + '</small></span>';
        box.appendChild(row);
      });
    },

    renderSettings() {
      this.updateToggles();
      document.querySelectorAll('[data-action="lang"]').forEach((b) => {
        b.classList.toggle('on', b.getAttribute('data-id') === I18n.lang);
      });
    },

    updateToggles() {
      const s = Store.data.settings;
      document.querySelectorAll('[data-action="toggle"]').forEach((b) => {
        const k = b.getAttribute('data-id');
        const on = !!s[k];
        b.textContent = on ? (I18n.lang === 'ko' ? '켬' : 'On') : (I18n.lang === 'ko' ? '끔' : 'Off');
        b.classList.toggle('on', on);
      });
    },

    toggle(k) {
      const s = Store.data.settings;
      Store.setSetting(k, !s[k]);
      if (k === 'music') {
        if (Store.data.settings.music) Sound.startMusic(); else Sound.stopMusicNow();
      }
      this.updateToggles();
    },

    continuePlay() {
      const cleared = Store.clearedCount();
      if (!cleared) { this.show('levels'); this.renderLevels(1); return; }
      let id = 1;
      for (let i = 1; i <= 180; i++) { if (!Store.stage(i)) { id = i; break; } id = 180; }
      this.openStage(id);
    },

    openStage(id) {
      const stage = (STAGES.campaign || []).find((s) => s.id === id);
      if (!stage) return;
      this.currentStage = stage;
      this.currentKind = 'campaign';
      Game.onWin = (stars, moves) => this.onWin(stage, stars, moves, 'campaign');
      Game.open(stage, 'campaign');
      this.show('game');
      this.syncGame();
      this.renderTray();
      document.getElementById('game-title').textContent =
        I18n.t('stage_n', { w: I18n.t('world_n', { n: stage.world }), n: (id - 1) % 30 + 1 });
      document.getElementById('game-world').textContent = this.worldName(stage.world);
      setTimeout(() => Render.resize(), 20);
    },

    openDaily() {
      const idx = Store.dailyIndex();
      const stage = (STAGES.daily || [])[idx];
      if (!stage) return;
      this.currentStage = stage;
      this.currentKind = 'daily';
      Game.onWin = (stars, moves) => this.onWin(stage, stars, moves, 'daily');
      Game.open(stage, 'daily');
      this.show('game');
      this.syncGame();
      this.renderTray();
      document.getElementById('game-title').textContent = I18n.t('daily_title');
      document.getElementById('game-world').textContent = this.worldName(stage.world);
      setTimeout(() => Render.resize(), 20);
    },

    trayEl() { return document.getElementById('tray-strip'); },

    renderTray() {
      const box = this.trayEl();
      if (!box) return;
      const stage = Game.stage;
      const tray = (stage && stage.tray) || [];
      box.innerHTML = '';
      if (!tray.length) { box.classList.remove('on'); return; }
      box.classList.add('on');
      tray.forEach((base, i) => {
        const b = document.createElement('button');
        b.className = 'tray-item' + (Game.trayIndex === i ? ' on' : '');
        b.textContent = base === '/' ? '/' : '\\';
        b.setAttribute('data-action', 'tray');
        b.setAttribute('data-id', String(i));
        box.appendChild(b);
      });
      const label = document.createElement('span');
      label.className = 'tray-hint';
      label.textContent = I18n.t('place_hint');
      box.appendChild(label);
    },

    syncGame() {
      document.getElementById('hud-left').textContent = String(Game.moves);
      document.getElementById('hud-par').textContent = I18n.t('par', { n: Game.stage ? Game.stage.par : 0 });
      const badges = document.querySelectorAll('.booster .badge');
      badges.forEach((b, i) => {
        const k = ['undo', 'hint', 'preview'][i];
        b.textContent = String(Store.booster(k));
      });
      const hint = document.getElementById('game-target');
      const st = Game.stage;
      let key = 'rotate_hint';
      if (st) {
        if ((st.tray || []).length) key = 'place_hint';
        else if ((st.pieces || []).some((p) => p.t === 'splitter')) key = 'split_hint';
        else if ((st.pieces || []).some((p) => p.t === 'portal')) key = 'portal_hint';
        else if ((st.pieces || []).some((p) => p.t === 'filter')) key = 'filter_hint';
      }
      hint.textContent = I18n.t(key);
    },

    leaveGame() {
      Game.done = true;
      this.show('levels');
      this.renderLevels(Game.stage ? Game.stage.world : this.world);
    },

    onWin(stage, stars, moves, kind) {
      const isDaily = kind === 'daily';
      const before = Store.stage(stage.id);
      if (!isDaily) Store.recordClear(stage.id, stars, moves, kind);
      const stats = Store.data.stats;
      stats.clears = (stats.clears || 0) + 1;
      if (stars === 3) stats.threeStars = (stats.threeStars || 0) + 1;
      if (!Game.usedBooster) stats.noBooster = (stats.noBooster || 0) + 1;
      if ((stage.pieces || []).some((p) => p.t === 'splitter')) stats.splitClears = (stats.splitClears || 0) + 1;
      if ((stage.pieces || []).some((p) => p.t === 'portal')) stats.portalClears = (stats.portalClears || 0) + 1;
      Store.noteQuest('clear', 1);
      Store.noteQuest('rotate', Math.min(3, moves));
      Store.addCoins(stars * 12 + 8);
      let streak = Store.data.daily.streak;
      if (isDaily) { streak = Store.solveDaily().streak; Store.noteQuest('daily', 1); }
      Store.save();
      this.checkAwards();
      this.refresh();
      const best = !before || (before.best === null || moves < before.best);
      const starsRow = [1, 2, 3].map((i) => '<i class="' + (i <= stars ? 'on' : '') + '">★</i>').join('');
      const nextId = isDaily ? null : Math.min(180, stage.id + 1);
      const body =
        '<div class="stars-row">' + starsRow + '</div>' +
        '<p>' + I18n.t('win_moves', { moves, par: stage.par }) +
        (isDaily ? '' : (best ? ' · ' + I18n.t('new_best') : '')) + '</p>' +
        (isDaily ? '<p>' + I18n.t('streak') + ' ' + streak + '</p>' : '') +
        '<div class="modal-actions">' +
        (nextId ? '<button class="btn primary" data-action="next">' + I18n.t('next') + '</button>' : '') +
        '<button class="btn small" data-action="retry">' + I18n.t('retry') + '</button>' +
        '<button class="btn small ghost" data-action="home">' + I18n.t('home_btn') + '</button></div>';
      this.modal(I18n.t('win_title'), body);
      this.clearsSinceAd++;
      if (this.clearsSinceAd >= 3) {
        this.clearsSinceAd = 0;
        const now = Date.now();
        if (now - this.lastClearAt > 75000) { this.lastClearAt = now; Bridge.interstitial(); }
      }
    },

    nextStage() {
      this.closeModal();
      const st = this.currentStage;
      if (!st) return this.show('home');
      if (this.currentKind === 'daily') return this.show('home');
      const next = st.id + 1;
      if (next > 180) return this.show('levels');
      this.openStage(next);
    },

    retry() {
      this.closeModal();
      if (this.currentKind === 'daily') this.openDaily();
      else if (this.currentStage) this.openStage(this.currentStage.id);
    },

    useBooster(kind) {
      if (this.screen !== 'game' || !Game.stage) return;
      if (Store.booster(kind) <= 0) {
        this.boosterModal(kind);
        return;
      }
      Store.useBooster(kind);
      if (kind === 'undo') { if (!Game.undo()) this.toast(I18n.t('moves')); }
      else if (kind === 'hint') { if (!Game.hint()) this.toast(I18n.t('no_hint')); }
      else if (kind === 'preview') { if (!Game.preview()) this.toast(I18n.t('no_hint')); else this.toast(I18n.t('preview_on')); }
      this.syncGame();
    },

    boosterModal(kind) {
      const body = '<p>' + I18n.t('booster_empty') + '</p><div class="modal-actions">' +
        '<button class="btn primary" data-action="booster-ad" data-id="' + kind + '">' + I18n.t('booster_ad') + '</button>' +
        '<button class="btn small" data-action="booster-coin" data-id="' + kind + '">' + I18n.t('booster_coins', { n: 70 }) + '</button>' +
        '<button class="btn small ghost" data-action="close-modal">' + I18n.t('cancel') + '</button></div>';
      this.modal(I18n.t('boosters'), body);
    },

    rewardedBooster(kind) {
      this.closeModal();
      this.pendingBooster = kind;
      Bridge.rewarded();
    },

    onRewarded(granted) {
      if (granted && this.pendingBooster) {
        Store.addBooster(this.pendingBooster, 1);
        this.pendingBooster = null;
        this.syncGame();
        this.toast('+1 ' + I18n.t(this.pendingBooster || 'hint'));
      }
    },

    buyBooster(kind) {
      if (!Store.spend(70)) { Sound.play('deny'); this.toast(I18n.t('booster_coins', { n: 70 })); return; }
      Store.addBooster(kind, 1);
      this.closeModal();
      this.refresh();
      this.syncGame();
    },

    checkAwards() {
      const s = Store.data.stats;
      const total = Store.starsTotal();
      const list = [];
      if (s.clears >= 1) list.push('first_clear');
      if (s.clears >= 10) list.push('clear_10');
      if (s.clears >= 50) list.push('clear_50');
      if (s.clears >= 100) list.push('clear_100');
      if (Store.clearedCount() >= 180) list.push('all_180');
      if (total >= 30) list.push('star_30');
      if (total >= 100) list.push('star_100');
      if (s.threeStars >= 10) list.push('perfect_10');
      if (s.threeStars >= 50) list.push('perfect_50');
      if (s.rotations >= 200) list.push('rotate_200');
      if (s.rotations >= 1000) list.push('rotate_1000');
      if (Store.data.daily.lastDate) list.push('daily_1');
      if ((Store.data.daily.streak || 0) >= 7) list.push('daily_7');
      if (s.noBooster >= 5) list.push('no_booster_5');
      if (s.splitClears >= 10) list.push('split_10');
      if (s.portalClears >= 10) list.push('portal_10');
      list.forEach((id) => {
        if (Store.unlockAward(id)) {
          this.toast(I18n.t('award_unlocked') + ': ' + this.awardName(id));
          Sound.play('star', 2);
        }
      });
    },

    awardName(id) {
      const a = (META.awards || []).find((x) => x.id === id);
      return a ? (I18n.lang === 'ko' ? a.ko : a.en) : id;
    },

    modal(title, bodyHtml) {
      const root = document.getElementById('modal-root');
      root.innerHTML = '<div class="modal-back"><div class="modal-card"><h2>' + title + '</h2>' +
        bodyHtml + '</div></div>';
      root.classList.add('on');
    },

    closeModal() {
      const root = document.getElementById('modal-root');
      root.classList.remove('on');
      root.innerHTML = '';
    },

    privacyModal() {
      this.modal(I18n.t('privacy_title'),
        '<p class="privacy-text">' + I18n.t('privacy_body') + '</p>' +
        '<div class="modal-actions"><button class="btn small" data-action="close-modal">' + I18n.t('close') + '</button></div>');
    },

    resetModal() {
      this.modal(I18n.t('settings_reset'),
        '<p>' + I18n.t('reset_confirm') + '</p><div class="modal-actions">' +
        '<button class="btn danger" data-action="reset-yes">' + I18n.t('reset_yes') + '</button>' +
        '<button class="btn small ghost" data-action="close-modal">' + I18n.t('cancel') + '</button></div>');
    },

    toast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.add('on');
      clearTimeout(this._toast);
      this._toast = setTimeout(() => el.classList.remove('on'), 1500);
    },

    onBack() {
      if (document.getElementById('modal-root').classList.contains('on')) { this.closeModal(); return true; }
      if (this.screen === 'game') { this.leaveGame(); return true; }
      if (this.screen !== 'home') { this.show('home'); return true; }
      return false;
    }
  };

  global.App = App;
  global.RayBounce = {
    onRewarded(granted) { App.onRewarded(granted); },
    onPrivacyOptionsClosed() { /* nothing to resume */ },
    onBackPressed() { return App.onBack() ? 'true' : 'false'; },
    stopMusic() { global.Sound && Sound.stopMusic(); }
  };
})(window);
