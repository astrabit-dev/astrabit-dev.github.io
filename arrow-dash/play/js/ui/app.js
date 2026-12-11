/* Arrow Dash — screens, navigation, modals, boosters, awards. */
(function (global) {
  'use strict';

  const App = {
    screen: 'home',
    world: 1,
    currentId: 0,
    pendingBooster: null,
    clearsSinceAd: 0,
    last: 0,

    init() {
      Store.load();
      this.applyTheme();
      I18n.lang = I18n.detect();
      I18n.set(I18n.lang);
      Sound.enabled = !!Store.data.settings.sound;
      Bind.init();
      this.renderAll();
      this.go('home');
      this.startLoop();
      Bridge.showBanner(true);
      if (Store.data.settings.music) {
        const startMusic = () => Sound.startMusic(true);
        document.addEventListener('pointerdown', startMusic, { once: true });
      }
      const v = Bridge.version();
      const el = document.getElementById('version-line');
      if (el) el.textContent = I18n.t('version', { v: v });
      return this;
    },

    startLoop() {
      const step = (ts) => {
        const dt = Math.min(0.05, (ts - (this.last || ts)) / 1000);
        this.last = ts;
        if (this.screen === 'game') {
          Game.update(dt);
          Render.draw(Game, ts);
          this.updateHud();
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },

    applyTheme() {
      const id = Store.data.theme;
      let th = META.themes[0];
      for (let i = 0; i < META.themes.length; i++) if (META.themes[i].id === id) th = META.themes[i];
      const root = document.documentElement.style;
      root.setProperty('--bg', th.bg);
      root.setProperty('--bg2', th.bg2);
      root.setProperty('--board', th.board);
      root.setProperty('--cell', th.cell);
      root.setProperty('--accent', th.accent);
      root.setProperty('--accent2', th.accent2);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', th.bg);
    },

    go(screen) {
      this.screen = screen;
      const list = document.querySelectorAll('.screen');
      for (let i = 0; i < list.length; i++) list[i].classList.remove('active');
      const el = document.getElementById('screen-' + screen);
      if (el) el.classList.add('active');
      const tabs = document.querySelectorAll('.tabbar button');
      const tabName = screen === 'game' ? 'levels' : screen;
      for (let i = 0; i < tabs.length; i++) {
        tabs[i].classList.toggle('on', tabs[i].getAttribute('data-action') === tabName);
      }
      Bridge.showBanner(screen !== 'game');
      if (screen === 'home') this.renderHome();
      if (screen === 'levels') this.renderLevels();
      if (screen === 'shop') this.renderShop();
      if (screen === 'awards') this.renderAwards();
      if (screen === 'settings') this.renderSettings();
      this.updateCoins();
      return this;
    },

    renderAll() {
      this.renderHome();
      this.renderLevels();
      this.renderShop();
      this.renderAwards();
      this.renderSettings();
      this.updateCoins();
      this.updateStreak();
    },

    updateCoins() {
      const el = document.getElementById('coin-count');
      if (el) el.textContent = String(Store.data.coins);
    },

    updateStreak() {
      const strip = document.getElementById('streak-strip');
      if (!strip) return;
      const streak = Store.data.daily.streak || 0;
      let html = '';
      for (let i = 0; i < 7; i++) html += '<i class="' + (i < Math.min(7, streak) ? 'on' : '') + '"></i>';
      strip.innerHTML = html;
    },

    renderHome() {
      const cleared = Store.clearedCount();
      const stars = Store.starsTotal();
      document.getElementById('home-stars').textContent = stars + '/540';
      document.getElementById('home-cleared').textContent = cleared + '/180';
      document.getElementById('home-streak').textContent = String(Store.data.daily.streak || 0);
      const btn = document.getElementById('continue-btn');
      const label = cleared === 0 ? I18n.t('play') : I18n.t('continue');
      btn.textContent = label;
      const solved = Store.dailySolvedToday();
      const cta = document.querySelector('#daily-btn .daily-cta');
      if (cta) cta.textContent = solved ? I18n.t('daily_done') : I18n.t('play_daily');
      this.updateStreak();
      this.renderQuests();
      this.updateCoins();
    },

    renderQuests() {
      const box = document.getElementById('quest-list');
      if (!box) return;
      const q = Store.questProgress();
      const values = { clear: q.clear || 0, escape: q.escape || 0, daily: q.daily || 0 };
      let html = '';
      META.quests.forEach((quest) => {
        const done = Math.min(quest.goal, values[quest.id] || 0);
        const claimed = q.claimed.indexOf(quest.id) >= 0;
        const pct = Math.round(100 * done / quest.goal);
        const text = I18n.t(quest.id === 'clear' ? 'quest_clear'
          : quest.id === 'escape' ? 'quest_escape' : 'quest_daily', { n: quest.goal });
        html += '<div class="quest ' + (done >= quest.goal ? 'done' : '') + '">' +
          '<div class="q-body"><span>' + text + '</span>' +
          '<div class="bar"><i style="width:' + pct + '%"></i></div></div>' +
          (claimed ? '<button class="btn small q-claim" disabled>' + I18n.t('claimed') + '</button>'
            : '<button class="btn small q-claim" data-action="claim" data-id="' + quest.id + '"' +
              (done >= quest.goal ? '' : ' disabled') + '>' + I18n.t('claim') + '</button>') +
          '</div>';
      });
      box.innerHTML = html;
    },

    renderLevels() {
      const tabs = document.getElementById('world-tabs');
      let t = '';
      META.worlds.forEach((w) => {
        const firstId = (w.id - 1) * 30 + 1;
        const open = Store.isUnlocked(firstId) || Object.keys(Store.data.progress).some((k) => {
          const n = parseInt(k, 10);
          return n > (w.id - 1) * 30 && n <= w.id * 30;
        });
        t += '<button data-action="world" data-id="' + w.id + '" class="' +
          (this.world === w.id ? 'on ' : '') + (open ? '' : 'locked') + '">' +
          I18n.t('world_n', { n: w.id }) + '</button>';
      });
      tabs.innerHTML = t;

      const w = META.worlds[this.world - 1];
      document.getElementById('world-title').textContent = w ? (I18n.lang === 'ko' ? w.ko : w.en) : '';
      document.getElementById('world-gimmick').textContent = w ? (I18n.lang === 'ko' ? w.gKo : w.gEn) : '';
      let stars = 0;
      for (let i = (this.world - 1) * 30 + 1; i <= this.world * 30; i++) {
        const p = Store.stage(i);
        stars += p ? p.stars : 0;
      }
      document.getElementById('world-stars').textContent = stars + '/90';

      const grid = document.getElementById('stage-grid');
      let html = '';
      const nextId = this.nextStageId();
      for (let i = (this.world - 1) * 30 + 1; i <= this.world * 30; i++) {
        const p = Store.stage(i);
        const open = Store.isUnlocked(i);
        const st = p ? p.stars : 0;
        html += '<button class="stage-btn ' + (p ? 'cleared ' : '') + (open ? '' : 'locked ') +
          (i === nextId ? 'next' : '') + '" data-action="stage" data-id="' + i + '"' +
          (open ? '' : ' disabled') + '>' + i +
          '<span class="stars"><i class="' + (st >= 1 ? 'on' : '') + '">★</i>' +
          '<i class="' + (st >= 2 ? 'on' : '') + '">★</i>' +
          '<i class="' + (st >= 3 ? 'on' : '') + '">★</i></span></button>';
      }
      grid.innerHTML = html;
    },

    nextStageId() {
      for (let i = 1; i <= 180; i++) {
        if (Store.isUnlocked(i) && !Store.stage(i)) return i;
      }
      return 0;
    },

    renderShop() {
      const box = document.getElementById('shop-grid');
      if (!box) return;
      let html = '';
      META.themes.forEach((th) => {
        const own = Store.ownTheme(th.id);
        const active = Store.data.theme === th.id;
        const name = I18n.lang === 'ko' ? th.ko : th.en;
        let action;
        let tag = '';
        if (active) { action = '<span class="price">' + I18n.t('theme_active') + '</span>'; tag = I18n.t('theme_active'); }
        else if (own) action = '<button class="btn small" data-action="theme" data-id="' + th.id + '">' + I18n.t('theme_use') + '</button>';
        else action = '<button class="btn small" data-action="theme" data-id="' + th.id + '">' + I18n.t('theme_unlock') +
          ' · ' + th.price + '</button>';
        let sw = '';
        th.colors.forEach((c) => { sw += '<i style="background:' + c + '"></i>'; });
        html += '<div class="theme-card ' + (active ? 'active' : '') + '">' +
          (tag ? '<span class="tag">' + tag + '</span>' : '') +
          '<b>' + name + '</b><div class="swatch">' + sw + '</div>' + action + '</div>';
      });
      box.innerHTML = html;
    },

    renderAwards() {
      const list = document.getElementById('award-list');
      if (!list) return;
      const owned = Object.keys(Store.data.awards || {}).length;
      document.getElementById('awards-progress').textContent =
        I18n.t('awards_progress', { n: owned, m: META.awards.length });
      let html = '';
      META.awards.forEach((a) => {
        const on = !!Store.data.awards[a.id];
        html += '<div class="award ' + (on ? 'on' : '') + '">' +
          '<div class="medal">' + (on ? '★' : '?') + '</div>' +
          '<div class="a-body"><b>' + (I18n.lang === 'ko' ? a.ko : a.en) + '</b>' +
          '<span>' + (I18n.lang === 'ko' ? a.dKo : a.dEn) + '</span></div></div>';
      });
      list.innerHTML = html;
    },

    renderSettings() {
      const seg = document.querySelectorAll('[data-action="lang"]');
      for (let i = 0; i < seg.length; i++) seg[i].classList.toggle('on', seg[i].getAttribute('data-id') === I18n.lang);
      ['sound', 'music', 'vibe'].forEach((k) => {
        const b = document.querySelector('[data-action="toggle"][data-id="' + k + '"]');
        if (!b) return;
        const on = !!Store.data.settings[k];
        b.textContent = on ? 'On' : 'Off';
        b.classList.toggle('on', on);
      });
    },

    playStage(id) {
      const level = GAME_DATA.stages[id - 1];
      if (!level) return false;
      this.currentId = id;
      this.world = level.w;
      this.beginLevel(level, 'campaign');
      return true;
    },

    playDaily() {
      const idx = Store.dailyIndex();
      const level = GAME_DATA.daily[idx];
      this.currentId = 0;
      this.beginLevel(level, 'daily');
      return true;
    },

    beginLevel(level, mode) {
      this.go('game');
      Game.start(level, mode, (result, info) => this.onGameEnd(result, info));
      this.updateHud();
      const w = META.worlds[(level.w || 1) - 1];
      document.getElementById('game-title').textContent =
        mode === 'daily' ? I18n.t('daily_title') : I18n.t('stage_n', { w: level.w, n: level.id - (level.w - 1) * 30 });
      document.getElementById('game-world').textContent =
        mode === 'daily' ? I18n.t('daily_body') : (I18n.lang === 'ko' ? w.ko : w.en);
      const gimm = this.gimmickHint(level);
      document.getElementById('game-target').textContent =
        gimm || I18n.t('tap_hint');
      this.renderBoosterBadges();
      if (this.screen === 'game') Bridge.showBanner(false);
    },

    gimmickHint(level) {
      const kinds = {};
      level.blocks.forEach((b) => { kinds[b.k] = true; });
      if (kinds.B) return I18n.t('bomb_hint');
      if (kinds.L) return I18n.t('lock_hint');
      if (kinds.i) return I18n.t('ice_hint');
      if (kinds.r) return I18n.t('rotate_hint');
      return I18n.t('tap_hint');
    },

    updateHud() {
      const left = document.getElementById('hud-left');
      if (left) left.textContent = Game.remaining() + ' ' + I18n.t('left');
      const combo = document.getElementById('hud-combo');
      if (comboFromGame(this)) combo.textContent = Game.combo >= 3 ? I18n.t('combo', { n: Game.combo }) : '';
    },

    renderBoosterBadges() {
      ['undo', 'hint', 'smash'].forEach((k) => {
        const b = document.querySelector('.booster[data-id="' + k + '"] .badge');
        if (b) b.textContent = String(Store.booster(k));
      });
      const smash = document.querySelector('.booster[data-id="smash"]');
      if (smash) smash.classList.toggle('armed', Game.armed === 'smash');
    },

    onGameEnd(result, info) {
      if (result === 'won') {
        this.onWin(info);
      } else {
        this.onLose(info);
      }
    },

    onWin(info) {
      this.clearsSinceAd += 1;
      this.checkAwards();
      this.updateCoins();
      const stars = info.stars;
      let row = '';
      for (let i = 1; i <= 3; i++) row += '<i class="' + (i <= stars ? 'on' : '') + '">★</i>';
      const isDaily = Game.mode === 'daily';
      const nextId = this.currentId + 1;
      const hasNext = !isDaily && nextId <= 180 && GAME_DATA.stages[nextId - 1];
      const actions = [];
      if (hasNext) actions.push('<button class="btn primary" data-action="next-stage">' + I18n.t('next') + '</button>');
      actions.push('<div class="row"><button class="btn" data-action="retry">' + I18n.t('retry') + '</button>' +
        '<button class="btn" data-action="home">' + I18n.t('home_btn') + '</button></div>');
      this.modal('<div class="modal-card win"><h2>' + I18n.t('win_title') + '</h2>' +
        '<div class="stars-row">' + row + '</div>' +
        '<p>' + I18n.t('win_moves', { moves: Game.moves, par: Game.level.par }) +
        ' · ' + I18n.t('reward_coins', { n: info.bonus }) + '</p>' +
        '<div class="modal-actions">' + actions.join('') + '</div></div>');
      if (this.clearsSinceAd >= 3) {
        this.clearsSinceAd = 0;
        setTimeout(() => Bridge.interstitial(), 900);
      }
    },

    onLose(info) {
      const why = info && info.reason === 'bomb' ? I18n.t('lose_bomb') : I18n.t('lose_moves');
      this.modal('<div class="modal-card lose"><h2>×</h2><p>' + why + '</p>' +
        '<div class="modal-actions">' +
        '<button class="btn primary" data-action="retry">' + I18n.t('retry') + '</button>' +
        (Game.canUndo() ? '<button class="btn" data-action="undo">' + I18n.t('undo') + '</button>' : '') +
        '<button class="btn" data-action="home">' + I18n.t('home_btn') + '</button>' +
        '</div></div>');
    },

    useBooster(kind) {
      if (Game.status !== 'playing') return;
      if (Store.booster(kind) > 0) {
        if (!Store.useBooster(kind)) return;
        this.applyBooster(kind);
        this.renderBoosterBadges();
        this.updateCoins();
        return;
      }
      this.pendingBooster = kind;
      const price = 80;
      this.modal('<div class="modal-card"><h2>' + I18n.t('boosters') + '</h2>' +
        '<p>' + I18n.t('booster_empty') + '</p><div class="modal-actions">' +
        '<button class="btn primary" data-action="booster-ad">' + I18n.t('booster_ad') + '</button>' +
        '<button class="btn" data-action="booster-buy">' + I18n.t('booster_coins', { n: price }) + '</button>' +
        '<button class="btn" data-action="close-modal">' + I18n.t('cancel') + '</button>' +
        '</div></div>');
    },

    applyBooster(kind) {
      if (kind === 'undo') {
        if (Game.undo()) { this.updateHud(); this.renderBoosterBadges(); }
        else this.toast(I18n.t('no_hint'));
      } else if (kind === 'hint') {
        const id = Game.hint();
        if (id === null) this.toast(I18n.t('no_hint'));
        else { this.toast(I18n.t('hint_block')); Sound.play('ui'); }
      } else if (kind === 'smash') {
        Game.armed = 'smash';
        this.renderBoosterBadges();
        this.toast(I18n.t('smash_hint'));
      }
    },

    grantBooster(kind) {
      Store.addBooster(kind, 1);
      this.renderBoosterBadges();
      this.applyBooster(kind);
    },

    onRewarded(granted) {
      if (!granted) { this.toast(I18n.t('booster_empty')); return; }
      if (this.pendingBooster) {
        const k = this.pendingBooster;
        this.pendingBooster = null;
        this.grantBooster(k);
      }
    },

    onPrivacyClosed() {
      this.toast(I18n.t('settings_privacy'));
    },

    claimQuest(id) {
      const q = Store.questProgress();
      const quest = META.quests.find((x) => x.id === id);
      if (!quest) return;
      if (q.claimed.indexOf(id) >= 0) return;
      const value = id === 'clear' ? q.clear : id === 'escape' ? q.escape : q.daily;
      if ((value || 0) < quest.goal) return;
      Store.claimQuest(id);
      Store.addCoins(quest.reward);
      Sound.play('coin');
      this.toast(I18n.t('reward_coins', { n: quest.reward }));
      this.renderQuests();
      this.updateCoins();
    },

    checkAwards() {
      const st = Store.data.stats || {};
      const cleared = Store.clearedCount();
      const stars = Store.starsTotal();
      const has = (id) => !!Store.data.awards[id];
      const give = (id, cond) => {
        if (cond && !has(id)) {
          Store.unlockAward(id);
          Sound.play('star');
          this.toast(I18n.t('award_unlocked') + ' · ' + (I18n.lang === 'ko'
            ? (META.awards.find((a) => a.id === id) || {}).ko
            : (META.awards.find((a) => a.id === id) || {}).en));
        }
      };
      give('first_clear', cleared >= 1);
      give('clear_10', cleared >= 10);
      give('clear_50', cleared >= 50);
      give('clear_100', cleared >= 100);
      give('all_180', cleared >= 180);
      give('star_30', stars >= 30);
      give('star_100', stars >= 100);
      give('perfect_10', (st.threeStars || 0) >= 10);
      give('perfect_50', (st.threeStars || 0) >= 50);
      give('combo_6', (st.bestCombo || 0) >= 6);
      give('combo_10', (st.bestCombo || 0) >= 10);
      give('escapes_500', (st.escapes || 0) >= 500);
      give('escapes_2000', (st.escapes || 0) >= 2000);
      give('daily_1', (Store.data.daily.streak || 0) >= 1);
      give('daily_7', (Store.data.daily.streak || 0) >= 7);
      give('no_booster_5', (st.noBooster || 0) >= 5);
    },

    modal(html) {
      const root = document.getElementById('modal-root');
      root.innerHTML = '<div class="modal-back">' + html + '</div>';
      root.classList.add('on');
    },

    closeModal() {
      const root = document.getElementById('modal-root');
      root.innerHTML = '';
      root.classList.remove('on');
    },

    toast(text, ms) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = text;
      el.classList.add('on');
      clearTimeout(this._toast);
      this._toast = setTimeout(() => el.classList.remove('on'), ms || 1800);
    },

    restart() {
      if (Game.mode === 'daily') this.playDaily();
      else this.playStage(this.currentId);
    },

    onBack() {
      if (document.getElementById('modal-root').classList.contains('on')) {
        this.closeModal();
        return true;
      }
      if (this.screen === 'game') {
        Game.stop();
        this.go('levels');
        return true;
      }
      if (this.screen !== 'home') {
        this.go('home');
        return true;
      }
      return false;
    },

    confirmReset() {
      this.modal('<div class="modal-card"><h2>' + I18n.t('settings_reset') + '</h2>' +
        '<p>' + I18n.t('reset_confirm') + '</p><div class="modal-actions">' +
        '<button class="btn danger" data-action="do-reset">' + I18n.t('reset_yes') + '</button>' +
        '<button class="btn" data-action="close-modal">' + I18n.t('cancel') + '</button></div></div>');
    },

    showPrivacy() {
      this.modal('<div class="modal-card"><h2>' + I18n.t('privacy_title') + '</h2>' +
        '<div class="privacy-text">' + I18n.t('privacy_body') + '</div>' +
        '<div class="modal-actions"><button class="btn" data-action="close-modal">' +
        I18n.t('close') + '</button></div></div>');
    }
  };

  function comboFromGame(app) { return app && global.Game && Game.combo !== undefined; }

  const Bind = {
    init() {
      document.addEventListener('click', (ev) => {
        const el = ev.target.closest('[data-action]');
        if (!el) return;
        const action = el.getAttribute('data-action');
        const id = el.getAttribute('data-id');
        switch (action) {
          case 'continue':
            { const nid = App.nextStageId();
              if (nid) App.playStage(nid);
              else App.playStage(1); }
            break;
          case 'daily': App.playDaily(); break;
          case 'home': Game.stop(); App.go('home'); break;
          case 'levels': App.go('levels'); break;
          case 'shop': App.go('shop'); break;
          case 'awards': App.go('awards'); break;
          case 'settings': App.go('settings'); break;
          case 'lang':
            I18n.set(id);
            document.querySelectorAll('[data-i18n]').forEach((n) => {
              n.textContent = I18n.t(n.getAttribute('data-i18n'));
            });
            App.renderAll();
            App.renderSettings();
            App.go(App.screen);
            Sound.play('ui');
            break;
          case 'toggle': {
            const v = !Store.data.settings[id];
            Store.setSetting(id, v);
            if (id === 'sound') Sound.setEnabled(v);
            if (id === 'music') { if (v) Sound.startMusic(true); else Sound.stopMusic(); }
            App.renderSettings();
            break;
          }
          case 'world': App.world = parseInt(id, 10); App.renderLevels(); break;
          case 'stage': if (!el.disabled) App.playStage(parseInt(id, 10)); break;
          case 'theme': {
            const th = META.themes.find((t) => t.id === id);
            if (!th) break;
            if (Store.ownTheme(id)) Store.equipTheme(id);
            else if (!Store.buyTheme(id, th.price)) { App.toast(I18n.t('theme_unlock') + ' · ' + th.price); break; }
            App.applyTheme();
            App.renderShop();
            App.updateCoins();
            Game.theme = Game.palette();
            Sound.play('ui');
            break;
          }
          case 'claim': App.claimQuest(id); break;
          case 'leave': Game.stop(); App.go('levels'); break;
          case 'retry': App.closeModal(); App.restart(); break;
          case 'next-stage': App.closeModal(); App.playStage(App.currentId + 1); break;
          case 'undo': App.closeModal(); if (Game.undo()) { App.updateHud(); App.renderBoosterBadges(); } break;
          case 'booster': App.useBooster(id); break;
          case 'booster-ad':
            App.closeModal();
            Bridge.rewarded();
            break;
          case 'booster-buy':
            if (Store.spend(80)) {
              App.closeModal();
              if (App.pendingBooster) { const k = App.pendingBooster; App.pendingBooster = null; App.grantBooster(k); }
              App.updateCoins();
            } else App.toast(I18n.t('booster_coins', { n: 80 }));
            break;
          case 'close-modal': App.closeModal(); break;
          case 'privacy-options':
            if (!Bridge.privacyOptions()) App.toast(I18n.t('settings_privacy'));
            break;
          case 'privacy-policy': App.showPrivacy(); break;
          case 'reset-progress': App.confirmReset(); break;
          case 'do-reset':
            Store.reset();
            App.closeModal();
            App.applyTheme();
            App.renderAll();
            App.go('home');
            break;
          default: break;
        }
      });

      const canvas = document.getElementById('board');
      if (canvas) {
        canvas.addEventListener('pointerdown', (ev) => {
          if (App.screen !== 'game' || Game.status !== 'playing') return;
          const rect = canvas.getBoundingClientRect();
          const cell = Render.pointToCell(Game, ev.clientX - rect.left, ev.clientY - rect.top);
          if (!cell) return;
          for (let i = 0; i < Game.blocks.length; i++) {
            const b = Game.blocks[i];
            if (b.x === cell.x && b.y === cell.y) {
              Game.tap(b.i);
              App.updateHud();
              App.renderBoosterBadges();
              App.updateCoins();
              return;
            }
          }
        });
      }

      window.addEventListener('resize', () => { if (Render.canvas) Render.resize(); });
    }
  };

  global.App = App;
})(window);
