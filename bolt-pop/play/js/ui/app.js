/* Bolt Pop — screens, stage map, quests, shop, awards, ads. */
(function (global) {
  'use strict';

  const t = (key, vars) => global.I18n.t(key, vars);
  const D = () => global.GAME_DATA;
  let worldTab = 1;
  let currentScreen = 'home';
  let modal = null;
  let pendingReward = null;
  let clearsSinceAd = 0;
  let toastTimer = 0;

  const App = {
    init() {
      Store.load();
      I18n.set(I18n.detect());
      Sound.setEnabled(Store.data.settings.sound);
      Game.init(document.getElementById('board'));
      Game.renderer.setTheme(Store.data.skin);
      if (Store.data.settings.music) Sound.startMusic(true);
      this.wire();
      this.renderAll();
      this.go('home');
      Bridge.showBanner(false);
      document.addEventListener('pointerdown', () => {
        if (Store.data.settings.music) Sound.startMusic(true);
      }, { once: true });
    },

    wire() {
      document.querySelectorAll('.tabbar button').forEach((b) => {
        b.addEventListener('click', () => {
          Sound.play('ui');
          this.go(b.dataset.action);
        });
      });
      document.body.addEventListener('click', (e) => {
        const el = e.target.closest('[data-action]');
        if (!el) return;
        const action = el.dataset.action;
        const id = el.dataset.id;
        if (!action) return;
        if (el.closest('.tabbar')) return;
        switch (action) {
          case 'continue': this.continueFrom(); break;
          case 'daily': this.playDaily(); break;
          case 'play': this.playStage(Number(id)); break;
          case 'world': worldTab = Number(id); this.renderLevels(); break;
          case 'close-modal': this.closeModal(); break;
          case 'win-next': this.winNext(); break;
          case 'win-retry': this.winRetry(); break;
          case 'win-home': this.closeModal(); this.go('home'); break;
          case 'leave': this.leaveGame(); break;
          case 'booster': this.useBooster(id); break;
          case 'ad-booster': this.adBooster(id); break;
          case 'lang': this.setLang(id); break;
          case 'toggle': this.toggle(id); break;
          case 'privacy': this.showPrivacy(); break;
          case 'privacy-options': Bridge.privacyOptions(); break;
          case 'buy-skin': this.buySkin(id); break;
          case 'equip-skin': this.equipSkin(id); break;
          case 'reset-progress': {
            if (modal && document.querySelector('.modal .row [data-action="reset-progress"]')) this.doReset();
            else this.confirmReset();
            break;
          }
          default: break;
        }
      });
    },

    renderAll() {
      this.renderCoins();
      this.renderHome();
      this.renderLevels();
      this.renderShop();
      this.renderAwards();
      this.renderSettings();
      I18n.applyDom();
    },

    go(name) {
      currentScreen = name;
      document.querySelectorAll('.screen').forEach((s) => {
        s.classList.toggle('active', s.id === 'screen-' + name);
      });
      document.querySelectorAll('.tabbar button').forEach((b) => {
        b.classList.toggle('on', b.dataset.action === name);
      });
      const inGame = name === 'game';
      document.body.classList.toggle('in-game', inGame);
      Bridge.showBanner(!inGame);
      if (name === 'home') this.renderHome();
      if (name === 'levels') this.renderLevels();
      if (name === 'shop') this.renderShop();
      if (name === 'awards') this.renderAwards();
      if (name === 'settings') this.renderSettings();
      if (name !== 'game') {
        Game.stop();
      }
      this.renderCoins();
      return this;
    },

    continueFrom() {
      let next = 1;
      for (let i = 1; i <= 180; i++) {
        if (!Store.data.progress[String(i)]) { next = i; break; }
        next = Math.min(180, i + 1);
      }
      this.playStage(next);
    },

    renderCoins() {
      const el = document.getElementById('coin-count');
      if (el) el.textContent = Store.data.coins;
      const st = document.getElementById('stars-count');
      if (st) st.textContent = Store.starsTotal();
    },

    /* ------------------------------------------------------------ home --- */
    renderHome() {
      this.renderQuests();
      const stars = Store.starsTotal();
      const cleared = Store.clearedCount();
      document.getElementById('home-stars').textContent = `${stars}/540`;
      document.getElementById('home-cleared').textContent = `${cleared}/180`;
      document.getElementById('home-streak').textContent = t('streak_days', { n: Store.data.daily.streak });
      const dailyBtn = document.getElementById('daily-btn');
      const solved = Store.dailySolvedToday();
      dailyBtn.textContent = solved ? t('daily_done') : t('daily_play');
      dailyBtn.classList.toggle('done', solved);
      const strip = document.getElementById('streak-strip');
      strip.innerHTML = '';
      const menu = document.createElement('span');
      menu.className = 'streak-label';
      menu.textContent = t('streak_reward');
      strip.appendChild(menu);
      for (let i = 1; i <= 7; i++) {
        const dot = document.createElement('i');
        const filled = ((Store.data.daily.streak - 1) % 7) + 1;
        dot.className = Store.dailySolvedToday() && i <= filled ? 'on' : (i <= filled - 1 ? 'on' : '');
        strip.appendChild(dot);
      }
      const cont = document.getElementById('continue-btn');
      cont.textContent = Store.clearedCount() ? t('continue') : t('play');
    },

    renderQuests() {
      const q = Store.questProgress();
      const list = document.getElementById('quest-list');
      list.innerHTML = '';
      META.QUESTS.forEach((quest) => {
        const done = quest.kind === 'clear' ? q.cleared >= quest.target
          : quest.kind === 'moves' ? q.moves >= quest.target
            : !!q.daily;
        const value = quest.kind === 'clear' ? q.cleared : quest.kind === 'moves' ? q.moves : (q.daily ? 1 : 0);
        const row = document.createElement('div');
        row.className = 'quest' + (done ? ' done' : '');
        row.innerHTML = `<span class="quest-name">${t(quest.key, { n: quest.target })}</span>
          <span class="quest-val">${Math.min(value, quest.target)}/${quest.target}</span>
          <span class="quest-coins">+${quest.coins}</span>`;
        list.appendChild(row);
      });
    },

    /* ---------------------------------------------------------- levels --- */
    renderLevels() {
      const tabs = document.getElementById('world-tabs');
      tabs.innerHTML = '';
      META.WORLDS.forEach((w) => {
        const unlocked = this.worldUnlocked(w.n);
        const b = document.createElement('button');
        b.dataset.action = 'world';
        b.dataset.id = w.n;
        b.className = (w.n === worldTab ? 'on ' : '') + (unlocked ? '' : 'locked');
        b.textContent = w.n;
        b.title = t(w.key);
        tabs.appendChild(b);
      });
      const world = META.WORLDS[worldTab - 1];
      document.getElementById('world-title').textContent = `${t('world')} ${world.n} · ${t(world.key)}`;
      const grid = document.getElementById('stage-grid');
      grid.innerHTML = '';
      for (let i = 1; i <= 20; i++) {
        const id = (worldTab - 1) * 20 + i;
        const prog = Store.stage(id);
        const unlocked = Store.isUnlocked(id);
        const b = document.createElement('button');
        b.className = 'stage-btn' + (unlocked ? '' : ' locked') + (prog ? ' cleared' : '');
        b.dataset.action = unlocked ? 'play' : '';
        b.dataset.id = id;
        const stars = prog ? '★'.repeat(prog.stars) + '☆'.repeat(3 - prog.stars) : '';
        b.innerHTML = `<span class="stage-no">${id}</span><span class="stage-stars">${stars}</span>`;
        if (!unlocked) b.innerHTML = '<span class="stage-no">×</span>';
        grid.appendChild(b);
      }
      const g = document.getElementById('world-gimmick');
      g.textContent = world.gimmick === 'plain' ? t('tutorial_1')
        : world.gimmick === 'ice' ? t('gimmick_ice')
          : world.gimmick === 'mystery' ? t('gimmick_mystery')
            : `${t('gimmick_ice')} · ${t('gimmick_mystery')}`;
    },

    worldUnlocked(n) {
      if (n === 1) return true;
      return !!Store.data.progress[String((n - 1) * 20)];
    },

    /* ------------------------------------------------------------ play --- */
    playStage(id) {
      const stage = D().stages.find((s) => s.id === id);
      if (!stage) return false;
      this.closeModal();
      Game.load(stage);
      this.go('game');
      Game.start();
      this.renderBoosters();
      this.renderHud(Game.hud());
      this.renderGameTitle(stage);
      return true;
    },

    playDaily() {
      const idx = Store.dailyIndex();
      const stage = D().daily[idx] || D().daily[0];
      this.closeModal();
      Game.load(Object.assign({}, stage, { kind: 'daily' }));
      this.go('game');
      Game.start();
      this.renderBoosters();
      this.renderHud(Game.hud());
      this.renderGameTitle(stage, true);
      return true;
    },

    renderGameTitle(stage, daily) {
      document.getElementById('game-title').textContent =
        daily ? t('daily_title') : `${t('world')} ${stage.world} · ${t('stage')} ${stage.id}`;
      document.getElementById('game-par').textContent = `${t('par')} ${stage.par}`;
    },

    renderHud(h) {
      if (h.moves === undefined) return;
      document.getElementById('hud-moves').textContent = `${t('moves')} ${h.moves}/${h.total}`;
      const c = document.getElementById('hud-holding');
      if (c) {
        c.textContent = `${t('holding')} ${h.holding}/${h.cap}`;
        c.classList.toggle('clear', h.holding === 0);
      }
      const combo = document.getElementById('hud-combo');
      combo.textContent = h.fever ? `${t('fever')} x${h.combo}` : (h.combo > 1 ? `${t('combo')} x${h.combo}` : '');
      combo.classList.toggle('on', h.combo > 1);
    },

    renderBoosters() {
      document.querySelectorAll('[data-action="booster"]').forEach((b) => {
        const kind = b.dataset.id;
        const n = Store.booster(kind);
        const badge = b.querySelector('.badge');
        if (badge) badge.textContent = n;
        b.classList.toggle('empty', n <= 0);
      });
    },

    useBooster(kind) {
      if (!Game.isActive()) return;
      if (Store.booster(kind) <= 0) {
        this.offerAd(kind);
        return;
      }
      let done = false;
      if (kind === 'extra') done = Game.extraSlot();
      else if (kind === 'magnet') done = Game.magnet();
      else if (kind === 'drill') done = Game.drill();
      if (!done) { this.toast(t('booster_noop')); return; }
      Store.useBooster(kind);
      Sound.play('coin');
      this.renderBoosters();
      this.renderCoins();
      this.renderHud(Game.hud());
    },

    offerAd(kind) {
      this.showModal(`
        <div class="modal-card ad-card">
          <h3>${t('no_boosters')}</h3>
          <p class="muted">${t(kind + '_desc')}</p>
          <div class="row">
            <button class="btn" data-action="close-modal">${t('cancel')}</button>
            <button class="btn primary" data-action="ad-booster" data-id="${kind}">${t('watch_ad')}</button>
          </div>
        </div>`);
    },

    adBooster(kind) {
      pendingReward = kind;
      this.closeModal();
      Bridge.rewarded();
    },

    onRewarded(granted) {
      const kind = pendingReward;
      pendingReward = null;
      if (!granted) {
        this.toast(t('ad_unavailable'));
        return;
      }
      if (kind) {
        Store.addBooster(kind, 1);
        this.renderBoosters();
        this.toast(t('reward_granted'));
        this.useBooster(kind);
      } else {
        Store.addCoins(50);
        this.renderCoins();
        this.toast(`+50 ${t('coins')}`);
      }
    },

    leaveGame() {
      Game.stop();
      this.go('home');
    },

    /* ------------------------------------------------------------ clear --- */
    onStageFail() {
      const coins = 30;
      this.showModal(`
        <div class="modal-card fail">
          <h2>${t('fail_title')}</h2>
          <p class="muted">${t('fail_body')}</p>
          <div class="row">
            <button class="btn" data-action="win-home">${t('home')}</button>
            <button class="btn" data-action="win-retry">${t('retry')}</button>
            <button class="btn primary" data-action="ad-booster" data-id="extra">${t('fail_rescue')}</button>
          </div>
        </div>`);
      Game.stop();
    },

    onStageClear(res) {
      const s = Store.data.stats;
      let coins = 18 + res.stars * 8;
      if (res.daily) coins += 60;
      if (!res.usedBooster) { s.noBooster++; coins += 6; }
      Store.addCoins(coins);
      s.clears++;
      if (res.perfect) s.perfect++;
      s.bestCombo = Math.max(s.bestCombo, res.combo || 0);
      if (res.fever) s.fever = true;
      if (new Date().getHours() < 5) s.nightClears++;
      s.awardFlags = s.awardFlags || [];
      if (res.ice && !s.awardFlags.includes('ice')) s.awardFlags.push('ice');
      if (res.mystery && !s.awardFlags.includes('mystery')) s.awardFlags.push('mystery');
      if (res.daily) {
        const r = Store.solveDaily();
        Store.noteQuest('daily', 1);
        if (!r.already && r.streak >= 2) coins += 10;
        // every seventh consecutive day pays the streak reward once
        if (!r.already && r.streak % 7 === 0 && Store.data.streakClaimed !== r.streak) {
          Store.data.streakClaimed = r.streak;
          coins += 300;
          this.toast(`+300 ${t('coins')} · ${t('streak_reward')}`);
        }
      } else {
        Store.recordClear(res.id, res.stars, res.moves, 'campaign');
        Store.noteQuest('clear', 1);
      }
      Store.noteQuest('move', res.moves);
      this.checkQuests();
      const fresh = this.checkAwards();
      this.renderCoins();
      this.renderHome();
      this.renderLevels();
      this.renderBoosters();
      this.showWin(res, coins, fresh);
      clearsSinceAd++;
      if (clearsSinceAd >= 3) {
        clearsSinceAd = 0;
        setTimeout(() => Bridge.interstitial(), 400);
      }
    },

    checkQuests() {
      const q = Store.questProgress();
      META.QUESTS.forEach((quest) => {
        const key = 'q_' + quest.id;
        const done = quest.kind === 'clear' ? q.cleared >= quest.target
          : quest.kind === 'moves' ? q.moves >= quest.target : !!q.daily;
        if (done && !Store.data[key]) {
          Store.data[key] = true;
          Store.addCoins(quest.coins);
          this.toast(`+${quest.coins} ${t('coins')}`);
        }
      });
      Store.data.quests.dayKey = q.date;
      Store.save();
    },

    checkAwards() {
      const fresh = [];
      META.AWARDS.forEach((a) => {
        if (Store.data.awards[a.id]) return;
        let ok = false;
        try { ok = a.test(Store.data); } catch (e) { ok = false; }
        if (ok) {
          Store.unlockAward(a.id);
          fresh.push(a);
        }
      });
      return fresh;
    },

    showWin(res, coins, fresh) {
      const stars = res.stars;
      const starHtml = [1, 2, 3].map((i) => `<span class="s ${i <= stars ? 'on' : ''}">★</span>`).join('');
      const awardHtml = fresh.length
        ? `<div class="fresh-awards">${fresh.map((a) => `<div class="fresh">★ ${t(a.name)}</div>`).join('')}</div>`
        : '';
      this.showModal(`
        <div class="modal-card win">
          <div class="win-glow"></div>
          <h2>${t('win_title')}</h2>
          <p class="muted">${t('win_body')}</p>
          <div class="win-stars">${starHtml}</div>
          <p class="win-line">${t('win_taken', { moves: res.moves, par: res.par })}</p>
          ${res.perfect ? `<p class="perfect">${t('perfect')}</p>` : ''}
          <p class="win-coins">+${coins} ${t('coins')}</p>
          ${awardHtml}
          <div class="row">
            <button class="btn" data-action="win-home">${t('home')}</button>
            <button class="btn" data-action="win-retry">${t('replay')}</button>
            <button class="btn primary" data-action="win-next">${t('next')}</button>
          </div>
        </div>`);
      document.getElementById('modal-root').classList.add('win-open');
    },

    winNext() {
      const stage = Game.level();
      this.closeModal();
      if (!stage) { this.go('home'); return; }
      if (stage.kind === 'daily') { this.go('home'); return; }
      const next = stage.id + 1;
      if (next <= 180) this.playStage(next);
      else this.go('home');
    },

    winRetry() {
      const stage = Game.level();
      this.closeModal();
      if (!stage) return;
      if (stage.kind === 'daily') this.playDaily();
      else this.playStage(stage.id);
    },

    /* ------------------------------------------------------------ shop --- */
    renderShop() {
      const grid = document.getElementById('shop-grid');
      grid.innerHTML = '';
      META.SKINS.forEach((skin) => {
        const owned = Store.ownSkin(skin.id);
        const equipped = Store.data.skin === skin.id;
        const card = document.createElement('div');
        card.className = 'shop-item' + (equipped ? ' equipped' : '');
        card.innerHTML = `
          <div class="swatch" style="--a:${skin.accent}"></div>
          <div class="shop-name">${skin.id === 'neon' ? t('app_title') : skin.id[0].toUpperCase() + skin.id.slice(1)}</div>
          <div class="shop-price">${owned ? t('owned') : skin.price + ' ' + t('coins')}</div>
          <button class="btn ${equipped ? 'ghost' : owned ? '' : 'primary'}"
            data-action="${equipped ? '' : owned ? 'equip-skin' : 'buy-skin'}" data-id="${skin.id}">
            ${equipped ? t('equipped') : owned ? t('equip') : t('buy')}
          </button>`;
        grid.appendChild(card);
      });
    },

    buySkin(id) {
      const skin = META.SKINS.find((s) => s.id === id);
      if (!skin) return;
      if (!Store.buySkin(id, skin.price)) {
        this.toast(t('not_enough'));
        return;
      }
      Sound.play('coin');
      Game.renderer.setTheme(id);
      this.renderShop();
      this.renderCoins();
      this.checkAwards();
    },

    equipSkin(id) {
      if (Store.equipSkin(id)) {
        Game.renderer.setTheme(id);
        this.renderShop();
      }
    },

    /* ---------------------------------------------------------- awards --- */
    renderAwards() {
      const list = document.getElementById('award-list');
      list.innerHTML = '';
      let got = 0;
      META.AWARDS.forEach((a) => {
        const on = !!Store.data.awards[a.id];
        if (on) got++;
        const row = document.createElement('div');
        row.className = 'award' + (on ? ' on' : '');
        row.innerHTML = `<span class="award-icon">${on ? '★' : '◇'}</span>
          <span class="award-text"><b>${t(a.name)}</b><small>${t(a.desc)}</small></span>`;
        list.appendChild(row);
      });
      document.getElementById('awards-progress').textContent =
        `${t('progress')} ${got}/${META.AWARDS.length}`;
    },

    /* -------------------------------------------------------- settings --- */
    renderSettings() {
      I18n.applyDom();
      document.querySelectorAll('[data-action="lang"]').forEach((b) => {
        b.classList.toggle('on', b.dataset.id === I18n.lang);
      });
      ['sound', 'music', 'vibe'].forEach((k) => {
        const el = document.querySelector(`[data-action="toggle"][data-id="${k}"]`);
        if (el) {
          el.classList.toggle('on', !!Store.data.settings[k]);
          el.textContent = Store.data.settings[k] ? t('on') : t('off');
        }
      });
      const v = document.getElementById('version-line');
      if (v) v.textContent = t('settings_version', { v: Bridge.version() });
    },

    setLang(lang) {
      I18n.set(lang);
      this.renderAll();
      this.go(currentScreen);
    },

    toggle(key) {
      const next = !Store.data.settings[key];
      Store.setSetting(key, next);
      if (key === 'sound') Sound.setEnabled(next);
      if (key === 'music') {
        if (next) Sound.startMusic(true); else Sound.stopMusic();
      }
      this.renderSettings();
      Sound.play('ui');
    },

    showPrivacy() {
      this.showModal(`
        <div class="modal-card privacy">
          <h3>${t('privacy_title')}</h3>
          <p>${t('privacy_body')}</p>
          <p class="muted">com.astrabit.boltpop · codepanda2020@gmail.com</p>
          <div class="row">
            <button class="btn" data-action="close-modal">${t('close')}</button>
            <button class="btn primary" data-action="privacy-options">${t('privacy_options')}</button>
          </div>
        </div>`);
    },

    onPrivacyClosed() {
      this.toast(t('privacy_options'));
    },

    confirmReset() {
      this.showModal(`
        <div class="modal-card">
          <h3>${t('settings_reset')}</h3>
          <p class="muted">${t('settings_reset_q')}</p>
          <div class="row">
            <button class="btn" data-action="close-modal">${t('cancel')}</button>
            <button class="btn danger" data-action="reset-progress">${t('ok')}</button>
          </div>
        </div>`);
    },

    doReset() {
      Store.reset();
      this.closeModal();
      Game.renderer.setTheme('neon');
      this.renderAll();
      this.go('home');
    },

    /* ----------------------------------------------------------- modal --- */
    showModal(html) {
      const root = document.getElementById('modal-root');
      root.innerHTML = `<div class="modal">${html}</div>`;
      root.classList.add('open');
      modal = true;
      I18n.applyDom(root);
      return root;
    },

    closeModal() {
      const root = document.getElementById('modal-root');
      root.classList.remove('open', 'win-open');
      root.innerHTML = '';
      modal = null;
    },

    hasModal() {
      return !!modal;
    },

    toast(msg) {
      const el = document.getElementById('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('on'), 1900);
    },

    claimStreak() {},

    onBack() {
      if (modal) { this.closeModal(); return true; }
      if (currentScreen === 'game') { this.leaveGame(); return true; }
      if (currentScreen !== 'home') { this.go('home'); return true; }
      return false;
    },

    skin() {
      return Store.data.skin;
    }
  };

  global.App = App;
})(window);
