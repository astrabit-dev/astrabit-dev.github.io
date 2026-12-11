/* Halo Loop — screens, stage list, themes, awards, attendance, modals. */
(function (global) {
  'use strict';

  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr(d) {
    const t = d || new Date();
    return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
  }

  const App = {
    screen: 'home',
    world: 1,
    lastClearAt: 0,
    clearsSinceAd: 0,
    press: null,
    beatTimer: null,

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
        this.action(el.getAttribute('data-action'), el.getAttribute('data-id'), el);
      });

      const canvas = document.getElementById('board');
      canvas.addEventListener('pointerdown', (ev) => {
        if (this.screen !== 'game') return;
        const edge = Render.edgeAt(ev.clientX, ev.clientY);
        if (!edge) return;
        ev.preventDefault();
        this.press = { edge: edge, moved: false, dragging: false };
        Render.hover = edge;
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      });
      canvas.addEventListener('pointermove', (ev) => {
        if (this.screen !== 'game') return;
        const edge = Render.edgeAt(ev.clientX, ev.clientY);
        if (!this.press) { Render.hover = edge; return; }
        if (!edge) return;
        Render.hover = edge;
        const k0 = Rules.ekey(this.press.edge), k1 = Rules.ekey(edge);
        if (!this.press.dragging && k1 !== k0) {
          if (!Game.beginDrag(this.press.edge)) { this.press = null; return; }
          this.press.dragging = true;
          Sound.play('mark');
          Bridge.vibrate(6);
        }
        if (this.press.dragging) Game.applyDrag(k1);
      });
      const finish = (ev) => {
        const p = this.press;
        this.press = null;
        Render.hover = null;
        if (!p) return;
        if (p.dragging) {
          Game.endDrag();
        } else {
          Game.cycle(p.edge);
        }
      };
      canvas.addEventListener('pointerup', finish);
      canvas.addEventListener('pointercancel', () => {
        this.press = null;
        Game.cancelDrag();
        Render.hover = null;
      });
      canvas.addEventListener('pointerleave', () => { if (!this.press) Render.hover = null; });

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
      else if (a === 'undo') { if (!Game.undo()) this.toast(I18n.t('no_hint')); }
      else if (a === 'wipe') {
        if (!Game.clear()) this.toast(I18n.t('no_hint'));
        else this.toast(I18n.t('wipe_done'));
      }
      else if (a === 'theme-buy') this.themeBuy(id);
      else if (a === 'theme-use') { Store.equipTheme(id); this.applyTheme(); this.renderShop(); }
      else if (a === 'quest-claim') this.claimQuest(id);
      else if (a === 'gift-claim') this.claimGift();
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
      if (a !== 'toggle') Sound.play('ui');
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
      const coin = document.getElementById('coin-count');
      if (coin) coin.textContent = Store.data.coins;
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
      document.getElementById('home-stars').textContent = Store.starsTotal() + '/540';
      document.getElementById('home-cleared').textContent = cleared + '/180';
      document.getElementById('home-streak').textContent = Store.data.daily.streak || 0;
      const btn = document.getElementById('continue-btn');
      btn.textContent = cleared ? I18n.t('continue') : I18n.t('play');
      const d = document.getElementById('daily-btn');
      d.querySelector('.daily-cta').textContent =
        Store.dailySolvedToday() ? I18n.t('daily_done') : I18n.t('play_daily');
      this.renderQuests();
      this.renderGifts();
    },

    renderQuests() {
      const box = document.getElementById('quest-list');
      if (!box) return;
      const q = Store.rollDay();
      box.innerHTML = '';
      (META.quests || []).forEach((quest) => {
        const have = q[quest.id] || 0;
        const done = have >= quest.goal;
        const claimed = q.claimed.indexOf(quest.id) >= 0;
        const row = document.createElement('div');
        row.className = 'quest-row' + (done ? ' done' : '');
        const qkey = 'quest_' + quest.id;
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

    giftState() {
      const t = todayStr();
      const y = todayStr(new Date(Date.now() - 86400000));
      const a = Store.data.attendance || { last: '', day: 0 };
      const nextDay = a.last === t ? a.day : (a.last === y ? Math.min(7, (a.day || 0) + 1) : 1);
      return { claimed: a.last === t, day: nextDay, last: a.last };
    },

    renderGifts() {
      const row = document.getElementById('gift-row');
      if (!row) return;
      const st = this.giftState();
      row.innerHTML = '';
      (META.gifts || []).forEach((coins, i) => {
        const day = i + 1;
        const cellEl = document.createElement('div');
        cellEl.className = 'gift-day' + (day <= (st.claimed ? st.day : st.day - 1) ? ' on' : '') +
          (day === st.day && !st.claimed ? ' today' : '');
        cellEl.innerHTML = '<b>' + coins + '</b><span>' + I18n.t('gift_day', { n: day }) + '</span>';
        row.appendChild(cellEl);
      });
      const btn = document.getElementById('gift-btn');
      btn.disabled = st.claimed;
      btn.textContent = st.claimed ? I18n.t('gift_claimed') : I18n.t('gift_claim', { n: st.day });
    },

    claimGift() {
      const st = this.giftState();
      if (st.claimed) return;
      const coins = (META.gifts || [])[st.day - 1] || 60;
      Store.data.attendance = { last: todayStr(), day: st.day };
      Store.addCoins(coins);
      Sound.play('coin');
      this.refresh();
      this.toast('+' + coins);
    },

    claimQuest(id) {
      const quest = (META.quests || []).find((x) => x.id === id);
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
        const unlocked = w.id === 1 || Store.stage((w.id - 1) * 30);
        b.textContent = String(w.id);
        b.className = (w.id === world ? 'on ' : '') + (unlocked ? '' : 'locked');
        b.setAttribute('data-action', 'world');
        b.setAttribute('data-id', String(w.id));
        tabs.appendChild(b);
      });
      document.getElementById('world-title').textContent =
        I18n.t('world_n', { n: world }) + ' · ' + this.worldName(world);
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
      if (!Store.buyTheme(id, t.price)) {
        this.toast(I18n.t('booster_coins', { n: t.price }));
        Sound.play('deny');
        return;
      }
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
      if (k === 'sound') Sound.setEnabled(Store.data.settings.sound);
      this.updateToggles();
    },

    continuePlay() {
      let id = 1;
      for (let i = 1; i <= 180; i++) {
        if (!Store.stage(i)) { id = i; break; }
        id = 180;
      }
      this.openStage(id);
    },

    openStage(id) {
      const stage = (STAGES.campaign || []).find((s) => s.id === id && s.kind === 'campaign');
      if (!stage) return;
      this.currentStage = stage;
      this.currentKind = 'campaign';
      Game.onWin = (stars, moves, mistakes) => this.onWin(stage, stars, moves, mistakes, 'campaign');
      Game.open(stage, 'campaign');
      this.world = stage.world;
      this.show('game');
      this.syncGame();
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
      Game.onWin = (stars, moves, mistakes) => this.onWin(stage, stars, moves, mistakes, 'daily');
      Game.open(stage, 'daily');
      this.show('game');
      this.syncGame();
      document.getElementById('game-title').textContent = I18n.t('daily_title');
      document.getElementById('game-world').textContent = I18n.t('daily_board', { n: idx + 1 });
      setTimeout(() => Render.resize(), 20);
    },

    syncGame() {
      const st = Game.stage;
      if (!st) return;
      const par = st.par || 0;
      const left = document.getElementById('hud-left');
      left.textContent = Game.edgeCount() + '/' + par;
      left.classList.toggle('over', Game.edgeCount() > par);
      document.getElementById('hud-par').textContent = Game.combo >= 2 ? '×' + Game.combo : '';
      document.querySelectorAll('.booster .badge').forEach((b, i) => {
        b.textContent = String(Store.booster(['hint', 'cross', 'check'][i]));
      });
      let key = 'tap_hint';
      if ((st.walls || []).length) key = 'wall_hint';
      else if ((st.anchors || []).length) key = 'anchor_hint';
      else if ((st.clues || []).some((c) => c.n === 0)) key = 'zero_hint';
      document.getElementById('game-target').textContent = I18n.t(key);
    },

    leaveGame() {
      Game.done = true;
      this.show('levels');
      this.renderLevels(Game.stage ? Game.stage.world : this.world);
    },

    onWin(stage, stars, moves, mistakes, kind) {
      const isDaily = kind === 'daily';
      const before = Store.stage(stage.id);
      if (!isDaily) Store.recordClear(stage.id, stars, moves, kind);
      const stats = Store.data.stats;
      stats.clears = (stats.clears || 0) + 1;
      if (stars === 3) stats.threeStars = (stats.threeStars || 0) + 1;
      if (!Game.usedBooster) stats.noBooster = (stats.noBooster || 0) + 1;
      if (Game.combo >= 8) stats.fever = (stats.fever || 0) + 1;
      if ((stage.walls || []).length) stats.wallClears = (stats.wallClears || 0) + 1;
      stats.links = (stats.links || 0) + Game.edgeCount();
      Store.noteQuest('clear', 1);
      let coins = stars * 16 + 12 + Math.min(24, (Game.combo || 0) * 2);
      if (performance.now() < Render.feverUntil) coins *= 2;
      Store.addCoins(coins);
      let streak = Store.data.daily.streak;
      if (isDaily) { streak = Store.solveDaily().streak; Store.noteQuest('daily', 1); }
      Store.save();
      this.checkAwards();
      this.refresh();
      const beforeBest = before && before.best !== null && before.best !== undefined ? before.best : null;
      const best = !isDaily && (beforeBest === null || moves < beforeBest);
      const starsRow = [1, 2, 3].map((i) =>
        '<i class="' + (i <= stars ? 'on' : '') + '">★</i>').join('');
      const nextId = isDaily ? null : Math.min(180, stage.id + 1);
      const body =
        '<div class="stars-row">' + starsRow + '</div>' +
        '<p>' + I18n.t('win_moves', { moves: moves, mistakes: mistakes || 0 }) +
        (isDaily ? '' : (best ? ' · ' + I18n.t('new_best') : '')) + ' · +' + coins + '</p>' +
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
      if (st.id + 1 > 180) return this.show('levels');
      this.openStage(st.id + 1);
    },

    retry() {
      this.closeModal();
      if (this.currentKind === 'daily') this.openDaily();
      else if (this.currentStage) this.openStage(this.currentStage.id);
    },

    useBooster(kind) {
      if (this.screen !== 'game' || !Game.stage) return;
      if (Store.booster(kind) <= 0) { this.boosterModal(kind); return; }
      Store.useBooster(kind);
      if (kind === 'hint') {
        if (!Game.hint()) this.toast(I18n.t('no_hint'));
      } else if (kind === 'cross') {
        const n = Game.autoCross();
        this.toast(n ? I18n.t('cross_done', { n: n }) : I18n.t('no_hint'));
      } else if (kind === 'check') {
        const n = Game.checkErrors();
        this.toast(n ? I18n.t('check_found', { n: n }) : I18n.t('check_clean'));
      }
      this.syncGame();
      this.refresh();
    },

    boosterModal(kind) {
      const body = '<p>' + I18n.t('booster_empty') + '</p><div class="modal-actions">' +
        '<button class="btn primary" data-accessibility="ad" data-action="booster-ad" data-id="' + kind + '">' + I18n.t('booster_ad') + '</button>' +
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
      const kind = this.pendingBooster;
      this.pendingBooster = null;
      if (granted && kind) {
        Store.addBooster(kind, 1);
        this.syncGame();
        this.refresh();
        this.toast('+1 ' + I18n.t(kind));
      }
    },

    buyBooster(kind) {
      if (!Store.spend(70)) {
        Sound.play('deny');
        this.toast(I18n.t('booster_coins', { n: 70 }));
        return;
      }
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
      if (s.links >= 400) list.push('link_400');
      if (s.links >= 2000) list.push('link_2000');
      if (Store.data.daily.lastDate) list.push('daily_1');
      if ((Store.data.daily.streak || 0) >= 7) list.push('daily_7');
      if (s.noBooster >= 5) list.push('no_booster_5');
      if (s.fever >= 10) list.push('fever_10');
      if (s.wallClears >= 20) list.push('wall_20');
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
      root.innerHTML = '<div class="modal-back"><div class="modal-card"><h2>' + title + '</h2>' + bodyHtml + '</div></div>';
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
      this._toast = setTimeout(() => el.classList.remove('on'), 1600);
    },

    onBack() {
      if (document.getElementById('modal-root').classList.contains('on')) { this.closeModal(); return true; }
      if (this.screen === 'game') { this.leaveGame(); return true; }
      if (this.screen !== 'home') { this.show('home'); return true; }
      return false;
    }
  };

  global.App = App;
  global.Halo = {
    onRewarded(granted) { App.onRewarded(granted); },
    onPrivacyOptionsClosed() { /* nothing to resume */ },
    onBackPressed() { return App.onBack() ? 'true' : 'false'; },
    stopMusic() { global.Sound && Sound.stopMusic(); }
  };
})(window);
