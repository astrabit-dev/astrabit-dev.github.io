/* Screens, modals, navigation and ad flow. */
(function (global) {
  'use strict';

  const state = {
    screen: 'home',
    modal: null,
    interstitialAt: 0,
    current: null
  };

  const ICONS = {
    home: '<svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    levels: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
    shop: '<svg viewBox="0 0 24 24"><path d="M6 8V6a6 6 0 1 1 12 0v2h1.2A1.8 1.8 0 0 1 21 9.8l-.8 10A2.2 2.2 0 0 1 18 22H6a2.2 2.2 0 0 1-2.2-2.2L3 9.8A1.8 1.8 0 0 1 4.8 8zM9 8V6a3 3 0 1 1 6 0v2z"/></svg>',
    trophy: '<svg viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A6 6 0 0 1 13 15.9V19h3v2H8v-2h3v-3.1A6 6 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3zm0 4H5v1a2 2 0 0 0 2 2zm10 0v3a2 2 0 0 0 2-2V7z"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="m9.6 3-.5 2.2a7.6 7.6 0 0 0-1.7 1L5.2 5 3.3 8.3l1.8 1.4a7.7 7.7 0 0 0 0 2.6L3.2 13.7 5.1 17l2.2-.8a7.6 7.6 0 0 0 1.7 1L9.6 21h4.8l.5-2.2a7.6 7.6 0 0 0 1.7-1l2.2.9 1.9-3.3-1.8-1.4a7.7 7.7 0 0 0 0-2.6l1.8-1.4L19 5l-2.2.8a7.6 7.6 0 0 0-1.7-1L14.4 3zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
    coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.2h4a1.8 1.8 0 0 1 0 3.6h-3a1.8 1.8 0 0 0 0 3.6h4"/></svg>',
    hammer: '<svg viewBox="0 0 24 24"><path d="M13.5 2 21 9.5l-2.6 2.6-2-2-7.6 7.6-4.6-4.6 7.6-7.6-2-2z"/><path d="m5.2 13.4 5.4 5.4-2.3 2.3a2 2 0 0 1-2.8 0L3 18.7a2 2 0 0 1 0-2.8z"/></svg>',
    magnet: '<svg viewBox="0 0 24 24"><path d="M5 3h5v9a2 2 0 0 0 4 0V3h5v9a7 7 0 0 1-14 0z"/><rect x="5" y="3" width="5" height="3"/><rect x="14" y="3" width="5" height="3"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 5 4 10l5 5v-3.5h4a4 4 0 0 1 0 8h-2v3h2a7 7 0 0 0 0-14H9z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><path d="M3 9h18v3H3zM4 13h16v8H4zM12 9V6a3 3 0 1 0-3 3zm0 0h3a3 3 0 1 0-3-3z"/></svg>',
    calendar: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    ad: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></svg>'
  };

  function q(sel) { return document.querySelector(sel); }

  function coin(n) {
    return '<span class="coin"><i>' + ICONS.coin + '</i>' + U.nfmt(n) + '</span>';
  }

  function starsRow(stars, max) {
    let out = '<span class="stars">';
    for (let i = 0; i < (max || 3); i++) {
      out += '<i class="' + (i < stars ? 'on' : '') + '">' + ICONS.star + '</i>';
    }
    return out + '</span>';
  }

  function worldOf(stageId) {
    const worlds = GAME_DATA.worlds;
    for (let i = 0; i < worlds.length; i++) {
      if (worlds[i].stages.indexOf(stageId) >= 0) return worlds[i];
    }
    return worlds[0];
  }

  function highestUnlocked() {
    let n = 1;
    for (let i = 1; i <= 180; i++) {
      if (Store.data.progress[i]) n = Math.max(n, i + 1);
      else break;
    }
    return Math.min(180, n);
  }

  /* ------------------------------- home -------------------------------- */

  function renderHome() {
    const total = GAME_DATA.stages.length;
    const cleared = Store.clearedCount();
    const stars = Store.totalStars();
    const nextId = Store.nextLevel(total);
    const stage = GAME_DATA.stages[nextId - 1];
    const world = worldOf(nextId);
    const login = Progress.loginInfo();
    const daily = Progress.dailyStatus();
    const quests = Progress.questItems();

    let questHtml = '';
    quests.forEach((item) => {
      const meta = META.QUEST_POOL.find((p) => p.id === item.id) || {};
      const done = item.progress >= item.goal;
      const claimed = item.claimed;
      const pct = Math.min(100, Math.round((item.progress / item.goal) * 100));
      questHtml += '<div class="quest' + (claimed ? ' claimed' : '') + '">' +
        '<div class="quest-top"><span>' + t('quest.' + item.id, { n: item.goal }) + '</span>' +
        '<span class="quest-reward">' + coin(item.reward) + '</span></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="quest-bottom"><span>' + Math.min(item.progress, item.goal) + ' / ' + item.goal + '</span>' +
        (claimed ? '<span class="tag">' + t('quest.claimed') + '</span>'
          : done ? '<button class="mini" data-action="claim-quest" data-id="' + item.id + '">' + t('quest.claim') + '</button>'
            : '') +
        '</div></div>';
    });

    q('#screen-home').innerHTML =
      '<div class="home-top">' +
        '<div class="coin-pill">' + ICONS.coin + '<b>' + U.nfmt(Store.data.coins) + '</b></div>' +
        '<button class="icon-btn" data-action="settings" aria-label="settings">' + ICONS.gear + '</button>' +
      '</div>' +
      '<div class="hero">' +
        '<div class="logo-mark">' +
          '<span class="lb lb1"></span><span class="lb lb2"></span><span class="lb lb3"></span>' +
        '</div>' +
        '<h1>' + t('app.title') + '</h1>' +
        '<h2>' + t('app.subtitle') + '</h2>' +
        '<p>' + t('app.tagline') + '</p>' +
      '</div>' +
      '<div class="card continue-card">' +
        '<div class="cc-main">' +
          '<div class="cc-label">' + t('home.world', { n: world.id }) + ' · ' + t(world.nameKey) + '</div>' +
          '<div class="cc-title">' + t('home.level', { n: nextId }) + '</div>' +
          '<div class="cc-stars">' + t('home.stars', { stars: stars, max: total * 3 }) + '</div>' +
        '</div>' +
        '<button class="play-btn" data-action="play">' + ICONS.play + '<span>' + t(cleared ? 'home.continue' : 'home.play') + '</span></button>' +
        '<div class="cc-progress"><i style="width:' + Math.round((cleared / total) * 100) + '%"></i></div>' +
      '</div>' +
      '<div class="row-2">' +
        '<button class="card tile" data-action="daily">' +
          '<i class="tile-icon daily">' + ICONS.calendar + '</i>' +
          '<b>' + t('home.daily') + '</b>' +
          '<span>' + (daily.done ? t('home.dailyDone') : t('daily.reward', { n: META.DAILY_REWARD })) + '</span>' +
          (daily.done ? starsRow(daily.stars) : '<em class="tag hot">' + t('daily.play') + '</em>') +
        '</button>' +
        '<button class="card tile" data-action="login">' +
          '<i class="tile-icon gift">' + ICONS.gift + '</i>' +
          '<b>' + t('home.dailyReward') + '</b>' +
          '<span>' + t('login.day', { n: login.day }) + '</span>' +
          (login.claimed ? '<em class="tag">' + t('login.claimed') + '</em>' : '<em class="tag hot">' + t('login.claim') + '</em>') +
        '</button>' +
      '</div>' +
      '<div class="card quests">' +
        '<div class="card-head"><b>' + t('home.quests') + '</b></div>' + questHtml +
      '</div>' +
      '<p class="foot">' + t('settings.localOnly') + ' · v' + META.GAME_VERSION + '</p>';
  }

  /* ------------------------------ levels ------------------------------- */

  function renderLevels() {
    const unlocked = highestUnlocked();
    let html = '<div class="screen-head"><h2>' + t('levels.title') + '</h2>' +
      '<div class="coin-pill small">' + ICONS.coin + '<b>' + U.nfmt(Store.data.coins) + '</b></div></div>';

    GAME_DATA.worlds.forEach((world) => {
      const clearedInWorld = world.stages.filter((id) => Store.data.progress[id]).length;
      const worldStars = world.stages.reduce((sum, id) => sum + ((Store.data.progress[id] || {}).stars || 0), 0);
      html += '<div class="world-block">' +
        '<div class="world-head">' +
          '<span class="world-dot" style="background:' + world.color + '"></span>' +
          '<b>' + t('home.world', { n: world.id }) + ' · ' + t(world.nameKey) + '</b>' +
          '<span class="world-meta"><i class="mini-star">' + ICONS.star + '</i>' + worldStars + ' / ' + world.stages.length * 3 + '</span>' +
        '</div>' +
        '<div class="stage-grid">';
      world.stages.forEach((id) => {
        const progress = Store.data.progress[id];
        const locked = id > unlocked;
        html += '<button class="stage-btn' + (progress ? ' done' : '') + (locked ? ' locked' : '') + '"' +
          ' data-action="stage" data-id="' + id + '"' + (locked ? ' disabled' : '') + '>' +
          '<span class="stage-num">' + id + '</span>' +
          (locked ? '<i class="lock">' + ICONS.lock + '</i>' : (progress ? starsRow(progress.stars) : '<i class="dot"></i>')) +
          '</button>';
      });
      html += '</div></div>';
    });
    q('#screen-levels').innerHTML = html;
  }

  /* -------------------------------- shop -------------------------------- */

  function renderShop() {
    let themes = '';
    Object.keys(META.THEMES).forEach((key) => {
      const th = META.THEMES[key];
      const owned = Store.ownTheme(key);
      const equipped = Store.data.theme === key;
      themes += '<div class="card theme-card' + (equipped ? ' active' : '') + '">' +
        '<div class="theme-preview" data-theme="' + key + '">' +
          '<span style="background:' + th.swatch[0] + '"></span><span style="background:' + th.swatch[1] + '"></span>' +
        '</div>' +
        '<div class="theme-body"><b>' + t(th.nameKey) + '</b><span>' + t(th.descKey) + '</span></div>' +
        (equipped ? '<em class="tag">' + t('shop.equipped') + '</em>'
          : owned ? '<button class="mini" data-action="equip-theme" data-id="' + key + '">' + t('shop.equip') + '</button>'
            : '<button class="mini buy" data-action="buy-theme" data-id="' + key + '">' + coin(th.price) + '</button>') +
        '</div>';
    });

    let boosters = '';
    Object.keys(META.BOOSTERS).forEach((key) => {
      const b = META.BOOSTERS[key];
      boosters += '<div class="card booster-card">' +
        '<i class="booster-icon ' + key + '">' + ICONS[key] + '</i>' +
        '<div class="booster-body"><b>' + t('game.' + key) + '</b><span>' + t('booster.' + key + '.desc') + '</span>' +
        '<em class="count">x' + (Store.data.boosters[key] || 0) + '</em></div>' +
        '<button class="mini buy" data-action="buy-booster" data-id="' + key + '">' + coin(b.price) + '</button>' +
        '</div>';
    });

    q('#screen-shop').innerHTML =
      '<div class="screen-head"><h2>' + t('shop.title') + '</h2>' +
      '<div class="coin-pill small">' + ICONS.coin + '<b>' + U.nfmt(Store.data.coins) + '</b></div></div>' +
      '<h3 class="section-title">' + t('shop.skins') + '</h3>' + themes +
      '<h3 class="section-title">' + t('shop.boosters') + '</h3>' + boosters +
      '<p class="foot">' + t('shop.boosterHint') + '</p>';
  }

  /* ---------------------------- achievements ---------------------------- */

  function renderAchievements() {
    const list = Progress.achievements();
    let html = '<div class="screen-head"><h2>' + t('ach.title') + '</h2>' +
      '<div class="coin-pill small">' + ICONS.coin + '<b>' + U.nfmt(Store.data.coins) + '</b></div></div>';
    list.forEach((a) => {
      const pct = Math.round((a.now / a.goal) * 100);
      html += '<div class="card ach-card' + (a.claimed ? ' claimed' : '') + '">' +
        '<i class="ach-badge' + (a.done ? ' done' : '') + '">' + ICONS.trophy + '</i>' +
        '<div class="ach-body"><b>' + t('ach.' + a.id) + '</b><span>' + t('ach.' + a.id + '.desc') + '</span>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
        '<em>' + t('ach.progress', { now: a.now, goal: a.goal }) + '</em></div>' +
        (a.claimed ? '<em class="tag">' + t('ach.unlocked') + '</em>'
          : a.done ? '<button class="mini" data-action="claim-ach" data-id="' + a.id + '">' + coin(a.reward) + '</button>'
            : '<em class="tag dim">' + coin(a.reward) + '</em>') +
        '</div>';
    });
    q('#screen-achievements').innerHTML = html;
  }

  /* ------------------------------ settings ------------------------------ */

  function toggleRow(action, label, value, hint) {
    return '<button class="row" data-action="' + action + '">' +
      '<span class="row-label">' + label + (hint ? '<em>' + hint + '</em>' : '') + '</span>' +
      '<span class="switch' + (value ? ' on' : '') + '"><i></i></span></button>';
  }

  function renderSettings() {
    const S = Store.data;
    q('#screen-settings').innerHTML =
      '<div class="screen-head"><h2>' + t('settings.title') + '</h2></div>' +
      '<div class="card">' +
        '<div class="row static"><span class="row-label">' + t('settings.language') + '</span>' +
          '<span class="seg">' +
            '<button class="' + (I18N.getLang() === 'en' ? 'on' : '') + '" data-action="lang" data-id="en">EN</button>' +
            '<button class="' + (I18N.getLang() === 'ko' ? 'on' : '') + '" data-action="lang" data-id="ko">한국어</button>' +
          '</span></div>' +
        toggleRow('toggle-sound', t('settings.sound'), S.sound) +
        toggleRow('toggle-music', t('settings.music'), S.music) +
        toggleRow('toggle-haptics', t('settings.haptics'), S.haptics) +
        '<button class="row" data-action="shop"><span class="row-label">' + t('settings.theme') + '</span>' +
          '<span class="row-value">' + t(META.THEMES[S.theme].nameKey) + '</span></button>' +
      '</div>' +
      '<div class="card">' +
        '<button class="row" data-action="ad-privacy"><span class="row-label">' + t('settings.adPrivacy') +
          '<em>' + t('settings.adPrivacyHint') + '</em></span><span class="chev">›</span></button>' +
        '<button class="row" data-action="privacy"><span class="row-label">' + t('settings.privacy') + '</span><span class="chev">›</span></button>' +
        '<button class="row" data-action="terms"><span class="row-label">' + t('settings.terms') + '</span><span class="chev">›</span></button>' +
      '</div>' +
      '<div class="card">' +
        '<button class="row danger" data-action="reset"><span class="row-label">' + t('settings.reset') +
          '<em>' + t('settings.resetHint') + '</em></span><span class="chev">›</span></button>' +
      '</div>' +
      '<p class="foot">' + t('app.title') + ' · ' + t('settings.version', { v: META.GAME_VERSION }) + '<br>' + t('settings.localOnly') + '</p>';
  }

  /* -------------------------------- game -------------------------------- */

  function renderGameShell() {
    q('#screen-game').innerHTML =
      '<div class="game-top">' +
        '<button class="icon-btn" data-action="quit" aria-label="back">' + ICONS.back + '</button>' +
        '<div class="game-title"><b id="game-level-label">·</b><span id="game-world-label"></span></div>' +
        '<div class="pill moves" id="game-moves"><span>' + t('game.moves') + '</span><b>0</b></div>' +
      '</div>' +
      '<div class="board-wrap"><canvas id="board"></canvas>' +
        '<div class="combo-banner" id="combo-banner"></div>' +
        '<div class="fever-banner" id="fever-banner">' + t('game.fever') + '</div>' +
      '</div>' +
      '<div class="game-foot" id="game-hint">' + t('game.tapToStart') + '</div>' +
      '<div class="booster-bar" id="booster-bar">' +
        ['hammer', 'magnet', 'undo'].map((k) =>
          '<button class="booster-btn" data-action="booster" data-id="' + k + '">' +
            '<i>' + ICONS[k] + '</i><b data-label="' + k + '">' + t('game.' + k) + '</b>' +
            '<span class="badge" data-badge="' + k + '">0</span></button>').join('') +
        '<button class="booster-btn ad" data-action="ad-booster"><i>' + ICONS.ad + '</i><b data-label="ad">' + t('ad.rewarded') + '</b></button>' +
      '</div>';
  }

  function refreshBoosterBar() {
    ['hammer', 'magnet', 'undo'].forEach((k) => {
      const badge = document.querySelector('[data-badge="' + k + '"]');
      const btn = document.querySelector('[data-action="booster"][data-id="' + k + '"]');
      if (!badge) return;
      const count = Store.data.boosters[k] || 0;
      badge.textContent = count;
      if (btn) btn.classList.toggle('empty', count <= 0);
    });
    const coinEl = document.querySelector('.coin-pill b');
    if (coinEl) coinEl.textContent = U.nfmt(Store.data.coins);
  }

  function startStage(id, mode) {
    let data;
    if (mode === 'daily') {
      data = GAME_DATA.daily[Progress.dailyIndex()];
    } else {
      data = GAME_DATA.stages.find((s) => s.id === id) || GAME_DATA.stages[0];
    }
    state.current = { data, mode: mode || 'level' };
    // keep every in-game label in the active language (shell is built once)
    applyGameLanguage();
    go('game');
    Game.start(data, { mode: mode || 'level' });
    refreshBoosterBar();
    updateMoves(0);
    Sound.startMusic();
  }

  function updateMoves(n) {
    const el = q('#game-moves b');
    if (el) el.textContent = n;
  }

  /* ------------------------------- modals ------------------------------- */

  function closeModal() {
    const root = q('#modal-root');
    root.innerHTML = '';
    root.classList.remove('open');
    state.modal = null;
  }

  function openModal(opts) {
    const root = q('#modal-root');
    state.modal = opts;
    root.innerHTML =
      '<div class="modal-backdrop" data-action="modal-backdrop">' +
        '<div class="modal ' + (opts.cls || '') + '" role="dialog" aria-modal="true">' +
          (opts.title ? '<h3>' + opts.title + '</h3>' : '') +
          '<div class="modal-body">' + (opts.body || '') + '</div>' +
          (opts.actions ? '<div class="modal-actions">' + opts.actions.map((a, i) =>
            '<button class="btn ' + (a.kind || 'ghost') + '" data-action="modal-act" data-index="' + i + '">' + a.label + '</button>').join('') + '</div>' : '') +
        '</div>' +
      '</div>';
    root.classList.add('open');
    if (opts.onOpen) opts.onOpen(root);
  }

  function confirmModal(title, body, onYes, yesLabel) {
    openModal({
      title,
      body: '<p>' + body + '</p>',
      cls: 'confirm',
      actions: [
        { label: t('common.cancel'), kind: 'ghost', onClick: closeModal },
        { label: yesLabel || t('common.yes'), kind: 'primary', onClick: () => { closeModal(); onYes(); } }
      ]
    });
  }

  function winModal(detail) {
    const nextId = detail.mode === 'daily' ? null : Math.min(GAME_DATA.stages.length, detail.levelId + 1);
    const hasNext = nextId && !(detail.levelId === GAME_DATA.stages.length);
    const stars = detail.stars;
    const title = detail.mode === 'daily' ? t('win.daily') : t('win.title');
    openModal({
      title: '',
      cls: 'win',
      body:
        '<div class="win-stars">' +
          [0, 1, 2].map((i) => '<i class="win-star ' + (i < stars ? 'on' : '') + '" style="animation-delay:' + (i * 180 + 120) + 'ms">' + ICONS.star + '</i>').join('') +
        '</div>' +
        '<h3>' + title + '</h3>' +
        '<div class="win-moves">' + t('win.moves', { n: detail.moves }) + ' · ' + t('game.optimal', { n: detail.optimal }) + '</div>' +
        (detail.isNew ? '<div class="win-new">' + t('win.newRecord') + '</div>' : '') +
        '<div class="win-reward">' + t('win.reward', { n: detail.bonus + (detail.dailyReward || 0) }) + '</div>',
      actions: [
        { label: t('win.map'), kind: 'ghost', onClick: () => { closeModal(); go('levels'); maybeInterstitial(); } },
        { label: t('win.replay'), kind: 'ghost', onClick: () => { closeModal(); restartLevel(detail); } },
        hasNext
          ? { label: t('win.next'), kind: 'primary', onClick: () => { closeModal(); startStage(nextId, 'level'); } }
          : { label: t('common.ok'), kind: 'primary', onClick: () => { closeModal(); go('levels'); maybeInterstitial(); } }
      ],
      onOpen: () => {
        Haptics.win();
        [0, 1, 2].forEach((i) => {
          if (i < stars) setTimeout(() => Sound.star(i), 140 + i * 180);
        });
      }
    });
  }

  function maybeInterstitial() {
    // Interstitials only ever appear after a stage is finished and its modal is
    // dismissed — never over active play — with a 75 second cooldown.
    const last = parseInt(U.storage.get('blockgate.ads.last', '0'), 10) || 0;
    if (Date.now() - last < 75000) return false;
    if (!Bridge.isApp()) return false;
    U.storage.set('blockgate.ads.last', String(Date.now()));
    Bridge.showInterstitial();
    return true;
  }

  function restartLevel(detail) {
    if (detail.mode === 'daily') startStage(0, 'daily');
    else startStage(detail.levelId, 'level');
  }

  function loginModal() {
    const info = Progress.loginInfo();
    let cards = '';
    META.LOGIN_REWARDS.forEach((r, i) => {
      const day = i + 1;
      const isToday = day === info.day && !info.claimed;
      const past = day < info.day || info.claimed;
      const label = r.type === 'coins' ? t('login.rewardCoins', { n: r.n })
        : r.type === 'hammer' ? t('login.rewardHammer', { n: r.n })
          : r.type === 'magnet' ? t('login.rewardMagnet', { n: r.n })
            : t('login.rewardUndo', { n: r.n });
      cards += '<div class="day-card' + (isToday ? ' today' : '') + (past ? ' past' : '') + '">' +
        '<span class="day-n">' + t('login.day', { n: day }) + '</span>' +
        '<i class="day-icon">' + (r.type === 'coins' ? ICONS.coin : ICONS[r.type]) + '</i>' +
        '<b>' + label + '</b></div>';
    });
    openModal({
      title: t('login.title'),
      cls: 'days',
      body: '<div class="day-grid">' + cards + '</div>' +
        (info.claimed ? '<p class="muted">' + t('login.next', { n: info.day % 7 + 1 }) + '</p>' : ''),
      actions: info.claimed
        ? [{ label: t('common.close'), kind: 'ghost', onClick: closeModal }]
        : [{ label: t('common.close'), kind: 'ghost', onClick: closeModal },
          { label: t('login.claim'), kind: 'primary', onClick: () => {
            const got = Progress.claimLogin();
            closeModal();
            if (got) {
              Sound.buy();
              showToast(t('login.claim') + ' · ' + (got.reward.type === 'coins'
                ? t('login.rewardCoins', { n: got.reward.n })
                : t('login.reward' + got.reward.type.charAt(0).toUpperCase() + got.reward.type.slice(1), { n: got.reward.n })));
              renderHome();
            }
          } }]
    });
  }

  function dailyModal() {
    const status = Progress.dailyStatus();
    const stage = GAME_DATA.daily[status.index];
    openModal({
      title: t('daily.title'),
      cls: 'daily',
      body: '<p>' + t('daily.desc') + '</p>' +
        '<div class="daily-info">' +
          '<div>' + t('daily.reward', { n: META.DAILY_REWARD }) + '</div>' +
          '<div>' + t('daily.streak', { n: Store.data.daily.streak || 0 }) + '</div>' +
          '<div>' + t('game.optimal', { n: stage.stars3 }) + '</div>' +
        '</div>' +
        (status.done ? '<div class="done-line">' + starsRow(status.stars) + t('daily.done') + '</div>' : ''),
      actions: [
        { label: t('common.close'), kind: 'ghost', onClick: closeModal },
        { label: status.done ? t('win.replay') : t('daily.play'), kind: 'primary', onClick: () => {
          closeModal();
          startStage(0, 'daily');
        } }
      ]
    });
  }

  function textModal(title, paragraphs) {
    openModal({
      title,
      body: paragraphs.map((p) => '<p>' + p + '</p>').join(''),
      actions: [{ label: t('common.close'), kind: 'primary', onClick: closeModal }]
    });
  }

  function adBoosterModal() {
    openModal({
      title: t('ad.rewarded'),
      body: '<p>' + t('ad.rewardedHint') + '</p>' +
        '<div class="booster-pick">' +
        ['hammer', 'magnet', 'undo'].map((k) =>
          '<button class="pick" data-action="pick-ad-booster" data-id="' + k + '">' +
            '<i>' + ICONS[k] + '</i><span>' + t('game.' + k) + '</span></button>').join('') +
        '</div>',
      actions: [{ label: t('common.cancel'), kind: 'ghost', onClick: closeModal }]
    });
  }

  function showToast(msg) {
    const root = q('#toast-root');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.classList.add('in'), 10);
    setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => el.remove(), 260);
    }, 2200);
  }

  /* -------------------------------- router ------------------------------- */

  const SCREENS = ['home', 'levels', 'shop', 'achievements', 'settings', 'game'];

  function go(name) {
    if (SCREENS.indexOf(name) < 0) name = 'home';
    if (state.screen === 'game' && name !== 'game') {
      Game.stop();
      Sound.stopMusic();
    }
    state.screen = name;
    SCREENS.forEach((s) => {
      const el = q('#screen-' + s);
      if (el) el.classList.toggle('active', s === name);
    });
    document.querySelectorAll('.tabbar [data-action]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-action') === name);
    });
    if (name === 'home') renderHome();
    if (name === 'levels') renderLevels();
    if (name === 'shop') renderShop();
    if (name === 'achievements') renderAchievements();
    if (name === 'settings') renderSettings();
    const app = q('#app');
    if (app) app.classList.toggle('in-game', name === 'game');
    Bridge.setBannerVisible(name !== 'game');
  }

  /* ------------------------------- actions ------------------------------- */

  function onAction(action, el) {
    const id = el.getAttribute('data-id');
    switch (action) {
      case 'home': go('home'); break;
      case 'levels': go('levels'); break;
      case 'shop': go('shop'); break;
      case 'achievements': go('achievements'); break;
      case 'settings': go('settings'); break;
      case 'play': startStage(Store.nextLevel(GAME_DATA.stages.length), 'level'); break;
      case 'stage': startStage(parseInt(id, 10), 'level'); break;
      case 'daily': dailyModal(); break;
      case 'login': loginModal(); break;
      case 'claim-quest': {
        const got = Progress.claimQuest(id);
        if (got) { Sound.coin(); showToast('+' + got + ' ' + t('home.coins')); renderHome(); }
        break;
      }
      case 'claim-ach': {
        const got = Progress.claimAchievement(id);
        if (got) { Sound.coin(); showToast('+' + got + ' ' + t('home.coins')); renderAchievements(); }
        break;
      }
      case 'buy-theme': {
        const th = META.THEMES[id];
        if (!Store.spend(th.price)) { showToast(t('shop.notEnough')); Sound.error(); break; }
        Store.addTheme(id);
        Store.setTheme(id);
        applyTheme(id);
        Sound.buy();
        showToast(t('shop.bought'));
        renderShop();
        break;
      }
      case 'equip-theme':
        Store.setTheme(id);
        applyTheme(id);
        Sound.click();
        renderShop();
        break;
      case 'buy-booster': {
        if (Game.buyBooster(id)) {
          showToast(t('shop.bought'));
          refreshBoosterBar();
          renderShop();
        }
        break;
      }
      case 'toggle-sound':
        Store.data.sound = !Store.data.sound;
        Sound.setSfx(Store.data.sound);
        Store.persist();
        renderSettings();
        break;
      case 'toggle-music':
        Store.data.music = !Store.data.music;
        if (Store.data.music) Sound.startMusic(); else Sound.stopMusic();
        Store.persist();
        renderSettings();
        break;
      case 'toggle-haptics':
        Store.data.haptics = !Store.data.haptics;
        Store.persist();
        renderSettings();
        break;
      case 'lang':
        Store.data.lang = id;
        I18N.setLang(id);
        Store.persist();
        break;
      case 'ad-privacy': {
        const ok = Bridge.showPrivacyOptions(() => showToast(t('ad.privacyUnavailable')));
        if (!ok) showToast(t('ad.privacyUnavailable'));
        break;
      }
      case 'privacy':
        textModal(t('privacy.title'), [
          t('privacy.summary'), t('privacy.local'), t('privacy.uninstall'), t('privacy.ads'),
          t('privacy.children'), t('privacy.contact')
        ]);
        break;
      case 'terms':
        textModal(t('terms.title'), [
          t('terms.service'), t('terms.ads'), t('terms.disclaimer'), t('terms.changes')
        ]);
        break;
      case 'reset':
        confirmModal(t('settings.reset'), t('settings.resetConfirm'), () => {
          Store.reset();
          I18N.setLang(Store.data.lang || 'en', { silent: true });
          applyTheme(Store.data.theme);
          go('home');
          showToast(t('toast.reset'));
        }, t('common.yes'));
        break;
      case 'quit':
        if (state.screen === 'game') {
          pauseOrQuit();
        } else {
          go('home');
        }
        break;
      case 'pause': Game.pause(); openModal({
        title: t('game.pause'),
        body: '<div class="pause-stats">' + t('game.moves') + ' ' + Game.moves + ' · ' + t('game.optimal', { n: Game.getLevel().stars3 }) + '</div>',
        actions: [
          { label: t('game.quit'), kind: 'ghost', onClick: () => { closeModal(); Game.stop(); go('levels'); } },
          { label: t('game.restart'), kind: 'ghost', onClick: () => { closeModal(); Game.restart(); Sound.startMusic(); } },
          { label: t('game.resume'), kind: 'primary', onClick: () => { closeModal(); Game.resumePlay(); } }
        ]
      }); break;
      case 'booster': {
        const kind = id;
        if ((Store.data.boosters[kind] || 0) <= 0) {
          openModal({
            title: t('game.' + kind),
            body: '<p>' + t('booster.' + kind + '.desc') + '</p>',
            actions: [
              { label: t('common.cancel'), kind: 'ghost', onClick: closeModal },
              { label: t('game.buyFor', { n: META.BOOSTERS[kind].price }), kind: 'primary', onClick: () => {
                closeModal();
                if (Game.buyBooster(kind)) refreshBoosterBar();
              } }
            ]
          });
          break;
        }
        Game.setBooster(kind);
        break;
      }
      case 'ad-booster':
        if (!Bridge.isApp()) { showToast(t('ad.privacyUnavailable')); break; }
        adBoosterModal();
        break;
      case 'pick-ad-booster': {
        const kind = id;
        closeModal();
        Bridge.showRewarded((granted) => {
          if (granted) {
            Game.grantBooster(kind);
            refreshBoosterBar();
            showToast(t('ad.thanks') + ' · ' + t('game.' + kind));
            Sound.buy();
          } else {
            showToast(t('ad.noFill'));
          }
        });
        break;
      }
      case 'modal-act': {
        const m = state.modal;
        const idx = parseInt(el.getAttribute('data-index'), 10);
        if (m && m.actions && m.actions[idx] && m.actions[idx].onClick) m.actions[idx].onClick();
        break;
      }
      case 'modal-backdrop':
        if (el === el.parentElement) break;
        break;
      case 'close-modal': closeModal(); break;
      default: break;
    }
  }

  function pauseOrQuit() {
    if (!Game.isActive()) { go('levels'); return; }
    Game.pause();
    openModal({
      title: t('game.pause'),
      body: '<div class="pause-stats">' + t('game.moves') + ' ' + Game.moves + '</div>',
      actions: [
        { label: t('game.quit'), kind: 'ghost', onClick: () => { closeModal(); Game.stop(); go('levels'); } },
        { label: t('game.restart'), kind: 'ghost', onClick: () => { closeModal(); Game.restart(); Sound.startMusic(); } },
        { label: t('game.resume'), kind: 'primary', onClick: () => { closeModal(); Game.resumePlay(); } }
      ]
    });
  }

  function applyGameLanguage() {
    const moves = q('#game-moves span');
    if (moves) moves.textContent = t('game.moves');
    ['hammer', 'magnet', 'undo'].forEach((k) => {
      const label = q('[data-label="' + k + '"]');
      if (label) label.textContent = t('game.' + k);
    });
    const adLabel = q('[data-label="ad"]');
    if (adLabel) adLabel.textContent = t('ad.rewarded');
    const fever = q('#fever-banner');
    if (fever) fever.textContent = t('game.fever');
    const hint = q('#game-hint');
    if (hint && state.current) {
      hint.textContent = t('game.tapToStart') + '  ·  ' + t('game.optimal', { n: state.current.data.stars3 });
    }
    if (state.current) {
      const world = worldOf(state.current.data.id);
      const label = q('#game-level-label');
      if (label) label.textContent = state.current.mode === 'daily' ? t('daily.title') : t('home.level', { n: state.current.data.id });
      const sub = q('#game-world-label');
      if (sub) sub.textContent = state.current.mode === 'daily' ? t('daily.desc') : t(world.nameKey);
    }
    document.title = t('app.title') + ' — ' + t('app.subtitle');
  }

  function reopenScreen() {
    const s = state.screen;
    applyStaticText();
    if (s === 'game') { applyGameLanguage(); } else { go(s); }
  }

  function applyStaticText() {
    I18N.applyStatic(document);
  }

  function applyTheme(id) {
    document.documentElement.setAttribute('data-theme', id);
  }

  /* --------------------------------- boot -------------------------------- */

  function bind() {
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest ? ev.target.closest('[data-action]') : null;
      if (!el) return;
      const action = el.getAttribute('data-action');
      if (action === 'modal-backdrop') {
        if (ev.target === el) { /* keep modal until an action is chosen */ }
        return;
      }
      onAction(action, el);
    });

    U.on('hud', (d) => {
      updateMoves(d.moves);
      refreshBoosterBar();
      document.querySelectorAll('.booster-btn[data-id]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-id') === d.booster);
      });
      const hint = q('#game-hint');
      if (hint && d.booster) hint.textContent = t('game.boosterHint');
    });

    U.on('combo', (n) => {
      const banner = q('#combo-banner');
      if (!banner) return;
      if (!n) { banner.className = 'combo-banner'; return; }
      const tier = n >= 10 ? 'insane' : n >= 8 ? 'amazing' : n >= 5 ? 'great' : 'nice';
      banner.textContent = t('game.combo', { n }) + ' · ' + t('tier.' + tier);
      banner.className = 'combo-banner show tier-' + tier;
      clearTimeout(banner._t);
      banner._t = setTimeout(() => { banner.className = 'combo-banner'; }, 1200);
    });

    U.on('fever', (on) => {
      const f = q('#fever-banner');
      if (f) f.classList.toggle('show', !!on);
      if (on) view_shake();
    });

    U.on('level-complete', (detail) => {
      winModal(detail);
      renderHome();
    });

    U.on('booster-empty', (kind) => {
      showToast(t('game.boosterEmpty'));
    });

    U.on('toast', showToast);

    U.on('lang', () => { reopenScreen(); });

    // Back handling is exposed through App.handleBack so the native WebView can
    // ask synchronously whether the press was consumed.

  }

  function view_shake() {
    // canvas shake is owned by the renderer; small DOM shake for the board frame
    const wrap = q('.board-wrap');
    if (!wrap) return;
    wrap.classList.remove('shake');
    void wrap.offsetWidth;
    wrap.classList.add('shake');
  }

  function handleBack() {
    if (state.modal) { closeModal(); return true; }
    if (state.screen === 'game') { pauseOrQuit(); return true; }
    if (state.screen !== 'home') { go('home'); return true; }
    return false;
  }

  function init() {
    I18N.setLang(Store.data.lang || (navigator.language || 'en').toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en', { silent: true });
    applyTheme(Store.data.theme);
    Sound.setSfx(Store.data.sound);
    document.title = t('app.title') + ' — ' + t('app.subtitle');
    document.documentElement.setAttribute('lang', I18N.getLang());
    bind();
    applyStaticText();
    renderGameShell();
    Game.init(q('#board'), {});
    go('home');
    Progress.ensureDailyDay();
    if (!Store.data.seen.tutorial) {
      Store.data.seen.tutorial = true;
      Store.persist();
    }
  }

  global.App = { init, go, showToast, openModal, closeModal, handleBack };
})(window);
