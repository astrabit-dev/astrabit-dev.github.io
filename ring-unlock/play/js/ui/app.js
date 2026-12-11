/* Screens, modals and the glue between the save file and the board. */
(function (global) {
  'use strict';

  const App = (function () {
    let current = 'home';
    let lastStageId = 1;
    let modal = null;
    let comboFlashTimer = 0;

    const $ = U.$;

    function stages() { return GAME_DATA.stages; }
    function dailyList() { return GAME_DATA.daily; }
    function stageById(id) {
      const list = id >= 9000 ? dailyList() : stages();
      for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }

    function nextStageId() {
      for (let i = 0; i < stages().length; i++) {
        if (!Store.stage(stages()[i].id)) return stages()[i].id;
      }
      return stages()[stages().length - 1].id;
    }

    function todayDaily() {
      const key = Store.dayKey();
      const list = dailyList();
      for (let i = 0; i < list.length; i++) if (list[i].day === key) return list[i];
      return list[0];
    }

    function coins() { return U.nfmt(Store.data.coins); }

    function applySkin() {
      const skin = META.SKINS[Store.data.skin] || META.SKINS.orbit;
      const root = document.documentElement;
      root.setAttribute('data-skin', skin.id);
      root.style.setProperty('--bg0', skin.bg[0]);
      root.style.setProperty('--bg1', skin.bg[1]);
      root.style.setProperty('--bg2', skin.bg[2]);
      root.style.setProperty('--glow', skin.glow);
      root.style.setProperty('--accent', skin.accent);
      root.style.setProperty('--star', skin.star);
    }

    function lang() { return I18N.getLang(); }

    function starRow(n, cls) {
      let out = '';
      for (let i = 1; i <= 3; i++) out += '<i class="' + (i <= n ? 'on' : '') + '">★</i>';
      return '<span class="stars ' + (cls || '') + '">' + out + '</span>';
    }

    /* ------------------------------- home ------------------------------- */
    function renderHome() {
      const total = stages().length;
      const done = Object.keys(Store.data.progress).length;
      const stars = Store.totalStars();
      const next = nextStageId();
      const st = stageById(next);
      const pct = Math.round((done / total) * 100);
      const streak = Store.data.streak;
      const claimed = Store.todayClaimed();
      const d = todayDaily();
      const cleared = Store.dailyCleared();

      let days = '';
      for (let i = 1; i <= 7; i++) {
        const cls = i <= (claimed ? streak.count : streak.count)
          ? 'day done' : 'day';
        const today = i === (claimed ? streak.count : streak.count + 1) ? ' today' : '';
        const r = META.LOGIN_REWARDS[i - 1];
        days += '<div class="' + cls + today + '"><span>D' + i + '</span><b>' +
          (r.type === 'coins' ? r.n : r.n + 'x') + '</b></div>';
      }

      const quests = Store.quests().map((q) => {
        const p = Store.questProgress(q);
        const pctQ = Math.round((p / q.goal) * 100);
        const ready = p >= q.goal && !q.taken;
        return '<div class="quest" data-q="' + q.id + '">' +
          '<div class="q-main"><div class="q-name">' + t('quest.' + q.id) + '</div>' +
          '<div class="q-bar"><i style="width:' + pctQ + '%"></i></div>' +
          '<div class="q-num">' + p + '/' + q.goal + ' · ' + q.reward + ' ' + t('misc.coins') + '</div></div>' +
          (q.taken
            ? '<span class="pill on">' + t('btn.claimed') + '</span>'
            : (ready
              ? '<button class="btn small gold" data-action="claim-quest" data-id="' + q.id + '">' + t('btn.claim') + '</button>'
              : '<span class="pill">' + t('misc.todo') + '</span>')) +
          '</div>';
      }).join('');

      $('#screen-home').innerHTML =
        '<div class="head"><div><h1>' + t('app.title') + '</h1>' +
        '<div class="sub">' + t('home.progress.of', { done: done, total: total }) + ' · ★ ' + stars + '</div></div>' +
        '<div class="coin-chip"><span class="dot"></span>' + coins() + '</div></div>' +

        '<div class="card hero">' +
        '<div class="kicker">' + t('home.kicker') + '</div>' +
        '<div class="title">' + t('app.tagline') + '</div>' +
        '<div class="meta">' + t('game.stage', { n: st.id }) + ' · ' + t('game.par', { n: st.par }) +
        ' · ' + st.rings + ' ' + t('misc.rings') + '</div>' +
        '<div class="progress-line"><span>' + t('home.progress') + '</span><span>' + pct + '%</span></div>' +
        '<div class="bar" style="margin-bottom:14px"><i style="width:' + pct + '%"></i></div>' +
        '<button class="btn block" data-action="play" data-id="' + st.id + '">' + t('btn.continue') + '</button>' +
        '</div>' +

        '<div class="card">' +
        '<h2>' + t('home.daily') + '</h2>' +
        '<p>' + (cleared ? t('home.daily.done') : t('home.daily.desc', { n: META.DAILY_REWARD })) + '</p>' +
        '<div class="row split">' +
        '<button class="btn ' + (cleared ? 'ghost' : '') + '" data-action="daily">' +
        (cleared ? t('home.daily.again') : t('home.daily.btn')) + '</button>' +
        '<button class="btn ghost" data-action="levels">' + t('nav.stages') + '</button>' +
        '</div></div>' +

        '<div class="card">' +
        '<h2>' + t('home.streak') + '</h2>' +
        '<div class="streak">' + days + '</div>' +
        (claimed
          ? '<button class="btn ghost block" disabled>' + t('home.streak.claimed') + '</button>'
          : '<button class="btn gold block" data-action="claim-streak">' + t('home.streak.claim') + '</button>') +
        '</div>' +

        '<div class="card"><h2>' + t('home.quests') + '</h2>' + quests + '</div>' +
        '<div style="height:8px"></div>';
    }

    /* ------------------------------ levels ------------------------------ */
    function renderLevels() {
      let html = '<div class="head"><div><h1>' + t('nav.stages') + '</h1>' +
        '<div class="sub">' + t('levels.sub', { n: Store.totalStars() }) + '</div></div>' +
        '<div class="coin-chip"><span class="dot"></span>' + coins() + '</div></div>';

      GAME_DATA.worlds.forEach((w) => {
        const list = stages().filter((s) => s.world === w.id);
        const cleared = list.filter((s) => Store.stage(s.id)).length;
        html += '<div class="world-head"><b>' + t(w.nameKey) + '</b><span>' +
          cleared + '/' + list.length + '</span></div><div class="stage-grid">';
        list.forEach((s) => {
          const p = Store.stage(s.id);
          const open = Store.unlocked(s.id);
          html += '<button class="stage-btn' + (open ? '' : ' locked') + (p ? ' done' : '') +
            '" data-action="stage" data-id="' + s.id + '">' +
            (open ? s.id : '·') + starRow(p ? p.stars : 0) + '</button>';
        });
        html += '</div>';
      });
      html += '<div style="height:10px"></div>';
      $('#screen-levels').innerHTML = html;
    }

    /* ------------------------------- shop ------------------------------- */
    function renderShop() {
      const skins = Object.keys(META.SKINS).map((id) => META.SKINS[id]).map((s) => {
        const owned = Store.ownSkin(s.id);
        const equipped = Store.data.skin === s.id;
        return '<div class="skin-card' + (equipped ? ' equipped' : '') + '">' +
          '<div class="skin-swatch" style="background:linear-gradient(140deg,' + s.swatch[0] + ',' + s.swatch[1] + ')"></div>' +
          '<div class="skin-main"><b>' + t(s.nameKey) + '</b><span>' + t(s.descKey) + '</span></div>' +
          (equipped
            ? '<span class="pill on">' + t('btn.equipped') + '</span>'
            : owned
              ? '<button class="btn small ghost" data-action="equip-skin" data-id="' + s.id + '">' + t('btn.equip') + '</button>'
              : '<button class="btn small gold" data-action="buy-skin" data-id="' + s.id + '">' + s.price + '</button>') +
          '</div>';
      }).join('');

      const boosters = Object.keys(META.BOOSTERS).map((id) => {
        const b = META.BOOSTERS[id];
        return '<div class="booster-card" data-action="buy-booster" data-id="' + b.id + '">' +
          '<div class="ic">' + boosterGlyph(b.id) + '</div>' +
          '<b>' + t('booster.' + b.id) + '</b><span>' + b.price + '</span></div>';
      }).join('');

      $('#screen-shop').innerHTML =
        '<div class="head"><div><h1>' + t('nav.shop') + '</h1>' +
        '<div class="sub">' + t('shop.sub') + '</div></div>' +
        '<div class="coin-chip"><span class="dot"></span>' + coins() + '</div></div>' +
        '<div class="card"><h2>' + t('shop.skins') + '</h2>' + skins + '</div>' +
        '<div class="card"><h2>' + t('shop.boosters') + '</h2>' +
        '<p>' + t('shop.boosters.desc') + '</p>' +
        '<div class="booster-row">' + boosters + '</div></div>' +
        '<div style="height:8px"></div>';
    }

    /* ------------------------------ awards ------------------------------ */
    function renderAwards() {
      const got = META.ACHIEVEMENTS.filter((a) => Store.award(a.id)).length;
      const rows = META.ACHIEVEMENTS.map((a) => {
        const p = Store.awardProgress(a);
        const has = Store.award(a.id);
        return '<div class="award' + (has ? ' got' : '') + '">' +
          '<div class="medal">' + (has ? '✓' : p) + '</div>' +
          '<div class="a-main"><b>' + t('ach.' + a.id) + '</b><span>' +
          t('ach.desc.' + a.id, { n: a.goal }) + '</span></div>' +
          '<div class="a-reward">' + (has ? '★' : a.reward) + '</div></div>';
      }).join('');

      $('#screen-awards').innerHTML =
        '<div class="head"><div><h1>' + t('nav.awards') + '</h1>' +
        '<div class="sub">' + t('awards.sub', { got: got, total: META.ACHIEVEMENTS.length }) + '</div></div>' +
        '<div class="coin-chip"><span class="dot"></span>' + coins() + '</div></div>' +
        '<div class="card">' + rows + '</div><div style="height:8px"></div>';
    }

    /* ----------------------------- settings ----------------------------- */
    function renderSettings() {
      const d = Store.data;
      $('#screen-settings').innerHTML =
        '<div class="head"><div><h1>' + t('nav.settings') + '</h1>' +
        '<div class="sub">' + t('settings.sub') + '</div></div>' +
        '<div class="coin-chip"><span class="dot"></span>' + coins() + '</div></div>' +

        '<div class="card">' +
        '<div class="set-row"><div><div class="label">' + t('settings.language') + '</div>' +
        '<div class="hint">' + t('settings.language.hint') + '</div></div>' +
        '<div class="seg"><button class="' + (lang() === 'en' ? 'on' : '') + '" data-action="lang" data-id="en">EN</button>' +
        '<button class="' + (lang() === 'ko' ? 'on' : '') + '" data-action="lang" data-id="ko">한국어</button></div></div>' +

        '<div class="set-row"><div><div class="label">' + t('settings.sound') + '</div>' +
        '<div class="hint">' + t('settings.sound.hint') + '</div></div>' +
        '<div class="switch' + (d.sound ? ' on' : '') + '" data-action="toggle" data-id="sound"><i></i></div></div>' +

        '<div class="set-row"><div><div class="label">' + t('settings.music') + '</div>' +
        '<div class="hint">' + t('settings.music.hint') + '</div></div>' +
        '<div class="switch' + (d.music ? ' on' : '') + '" data-action="toggle" data-id="music"><i></i></div></div>' +

        '<div class="set-row"><div><div class="label">' + t('settings.haptics') + '</div>' +
        '<div class="hint">' + t('settings.haptics.hint') + '</div></div>' +
        '<div class="switch' + (d.haptics ? ' on' : '') + '" data-action="toggle" data-id="haptics"><i></i></div></div>' +
        '</div>' +

        '<div class="card"><h2>' + t('settings.privacy') + '</h2>' +
        '<p>' + t('settings.privacy.hint') + '</p>' +
        '<div class="row split">' +
        '<button class="btn ghost" data-action="privacy">' + t('settings.privacy.view') + '</button>' +
        '<button class="btn ghost" data-action="privacy-options">' + t('settings.privacy.consent') + '</button>' +
        '</div></div>' +

        '<div class="card"><h2>' + t('settings.about') + '</h2>' +
        '<p>' + t('settings.about.body', { v: Bridge.version() }) + '</p>' +
        '<button class="btn ghost block" data-action="reset">' + t('settings.reset') + '</button></div>' +
        '<div style="height:8px"></div>';
    }

    /* ------------------------------- game ------------------------------- */
    function boosterGlyph(id) {
      if (id === 'hint') return '◎';
      if (id === 'rewind') return '↺';
      return '+3';
    }

    function renderGame() {
      const lv = Game.debug.level();
      const stageNo = lv ? lv.id : 1;
      $('#screen-game').innerHTML =
        '<div class="game-top">' +
        '<button class="icon-btn" data-action="back" aria-label="back">' +
        '<svg viewBox="0 0 24 24"><path d="M15.4 4.6 8 12l7.4 7.4 1.4-1.4L10.8 12l6-6z"/></svg></button>' +
        '<div class="mid"><b>' + (stageNo >= 9000 ? t('game.daily') : t('game.stage', { n: stageNo })) +
        '</b><span>' + t('game.par', { n: lv ? lv.par : 0 }) + '</span></div>' +
        '<button class="icon-btn" data-action="restart" aria-label="restart">' +
        '<svg viewBox="0 0 24 24"><path d="M12 5V2L7 6l5 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/></svg></button>' +
        '</div>' +
        '<div class="hud">' +
        '<div class="chip" id="hud-moves"><b>0</b><span>' + t('game.moves') + '</span></div>' +
        '<div class="chip" id="hud-left"><b>0</b><span>' + t('game.left') + '</span></div>' +
        '<div class="chip" id="hud-open"><b>0/0</b><span>' + t('game.open') + '</span></div>' +
        '<div class="chip" id="hud-combo"><b>0</b><span>' + t('game.combo') + '</span></div>' +
        '</div>' +
        '<div class="board-wrap"><canvas id="board"></canvas>' +
        '<div class="combo-flash" id="combo-flash"></div></div>' +
        '<div class="booster-bar">' +
        '<button class="booster" data-action="booster" data-id="hint"><span class="ic">◎</span>' +
        '<b>' + t('booster.hint') + '</b><span class="count">0</span></button>' +
        '<button class="booster" data-action="booster" data-id="rewind"><span class="ic">↺</span>' +
        '<b>' + t('booster.rewind') + '</b><span class="count">0</span></button>' +
        '<button class="booster" data-action="booster" data-id="extra"><span class="ic">+3</span>' +
        '<b>' + t('booster.extra') + '</b><span class="count">0</span></button>' +
        '<button class="icon-btn" data-action="shop-jump" aria-label="shop">' +
        '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>' +
        '</button></div>';
      Game.attach($('#board'));
      Game.bindInput();
    }

    function syncHud(h) {
      if (!h || current !== 'game') return;
      const mv = $('#hud-moves');
      if (!mv) return;
      mv.querySelector('b').textContent = h.moves;
      const left = $('#hud-left');
      left.querySelector('b').textContent = Math.max(0, h.left);
      left.classList.toggle('low', h.left <= 2);
      const open = $('#hud-open');
      const opened = h.open.filter(Boolean).length;
      open.querySelector('b').textContent = opened + '/' + (h.level ? h.level.rings : 0);
      const combo = $('#hud-combo');
      combo.querySelector('b').textContent = h.combo;
      combo.classList.toggle('fever', !!h.fever);
      U.$$('.booster', $('#screen-game')).forEach((b) => {
        const id = b.getAttribute('data-id');
        const n = Store.booster(id);
        b.querySelector('.count').textContent = n;
        b.classList.toggle('empty', n <= 0);
        b.classList.toggle('hot', id === 'extra' && h.left <= 2);
      });
    }

    function flashCombo(text) {
      const el = $('#combo-flash');
      if (!el) return;
      el.textContent = text;
      el.classList.add('on');
      clearTimeout(comboFlashTimer);
      comboFlashTimer = setTimeout(() => el.classList.remove('on'), 900);
    }

    /* ------------------------------ modals ------------------------------ */
    function closeModal() {
      modal = null;
      $('#modal-root').innerHTML = '';
    }

    function openModal(html, cls) {
      modal = cls || 'generic';
      $('#modal-root').innerHTML = '<div class="modal ' + (cls || '') + '"><div class="modal-card">' + html + '</div></div>';
    }

    function showWin(res) {
      const nxt = res.stage.id >= 9000 ? 1 : res.stage.id + 1;
      const canNext = res.stage.id < 9000 && res.stage.id < stages().length;
      let stars = '';
      for (let i = 1; i <= 3; i++) stars += '<span class="s' + (i <= res.stars ? ' on' : '') + '">★</span>';
      openModal(
        '<h3>' + t('win.title') + '</h3>' +
        '<div class="m-sub">' + (res.stars === 3 ? t('win.perfect') : t('win.sub')) + '</div>' +
        '<div class="win-stars">' + stars + '</div>' +
        '<div class="win-grid">' +
        '<div><b>' + res.moves + '</b><span>' + t('win.moves') + '</span></div>' +
        '<div><b>' + res.par + '</b><span>' + t('win.par') + '</span></div>' +
        '<div><b>+' + res.coins + '</b><span>' + t('win.coins') + '</span></div>' +
        '</div>' +
        (res.bestCombo >= 2 ? '<p class="m-sub">' + t('win.combo', { n: res.bestCombo }) + '</p>' : '') +
        (res.awards.length ? '<p class="m-sub">' + t('win.awards', { n: res.awards.length }) + '</p>' : '') +
        '<div class="m-actions">' +
        (canNext
          ? '<button class="btn" data-action="stage" data-id="' + nxt + '">' + t('btn.next') + '</button>'
          : '') +
        '<button class="btn ghost" data-action="restart">' + t('btn.replay') + '</button>' +
        '<button class="btn ghost" data-action="levels">' + t('btn.map') + '</button>' +
        '</div>',
        'win'
      );
      Sound.levelUp();
    }

    function showLose(info) {
      openModal(
        '<h3>' + t('lose.title') + '</h3>' +
        '<div class="m-sub">' + t('lose.desc', { n: info.stage.limit + (info.left < 0 ? 0 : 0) }) + '</div>' +
        '<div class="m-actions">' +
        '<button class="btn gold" data-action="booster-more" data-id="extra">' + t('lose.extra') + '</button>' +
        '<button class="btn ghost" data-action="restart">' + t('btn.retry') + '</button>' +
        '<button class="btn ghost" data-action="levels">' + t('btn.map') + '</button>' +
        '</div>',
        'lose'
      );
    }

    function showDaily() {
      const d = todayDaily();
      const cleared = Store.dailyCleared();
      openModal(
        '<h3>' + t('daily.title') + '</h3>' +
        '<div class="m-sub">' + t('daily.desc') + '</div>' +
        '<div class="win-grid">' +
        '<div><b>' + d.rings + '</b><span>' + t('misc.rings') + '</span></div>' +
        '<div><b>' + d.notches + '</b><span>' + t('misc.notches') + '</span></div>' +
        '<div><b>+' + META.DAILY_REWARD + '</b><span>' + t('win.coins') + '</span></div>' +
        '</div>' +
        '<p class="m-sub">' + (cleared ? t('daily.cleared') : t('daily.reward', { n: META.DAILY_REWARD })) + '</p>' +
        '<div class="m-actions">' +
        '<button class="btn" data-action="daily-start" data-id="' + d.id + '">' + t('daily.start') + '</button>' +
        '<button class="btn ghost" data-action="close">' + t('btn.close') + '</button>' +
        '</div>',
        'daily'
      );
    }

    function offerBooster(id) {
      const b = META.BOOSTERS[id];
      openModal(
        '<h3>' + t('booster.' + id) + '</h3>' +
        '<div class="m-sub">' + t('booster.desc.' + id) + '</div>' +
        '<div class="m-actions">' +
        '<button class="btn gold" data-action="buy-booster" data-id="' + id + '">' +
        t('btn.buy') + ' · ' + b.price + '</button>' +
        '<button class="btn ghost" data-action="booster-ad" data-id="' + id + '">' + t('booster.ad') + '</button>' +
        '<button class="btn ghost" data-action="close">' + t('btn.close') + '</button>' +
        '</div>',
        'offer'
      );
    }

    function showPrivacy() {
      let body = '';
      for (let i = 1; i <= 6; i++) body += '<b>' + t('privacy.h' + i) + '</b>' + t('privacy.p' + i);
      openModal(
        '<h3>' + t('privacy.title') + '</h3>' +
        '<div class="m-sub">com.astrabit.ringunlock · v' + Bridge.version() + '</div>' +
        '<div class="policy">' + body + '</div>' +
        '<div class="m-actions"><button class="btn ghost" data-action="close">' + t('btn.close') + '</button></div>',
        'privacy'
      );
    }

    function showLogin(reward) {
      openModal(
        '<h3>' + t('login.title', { n: reward.day }) + '</h3>' +
        '<div class="m-sub">' + t('login.desc') + '</div>' +
        '<div class="win-grid"><div><b>' + (reward.reward.type === 'coins'
          ? '+' + reward.reward.n
          : reward.reward.n + 'x') + '</b><span>' + t('login.reward') + '</span></div></div>' +
        '<div class="m-actions"><button class="btn" data-action="close">' + t('btn.claim') + '</button></div>',
        'login'
      );
    }

    /* ------------------------------ routing ------------------------------ */
    function go(name, opts) {
      current = name;
      U.$$('.screen').forEach((s) => s.classList.remove('active'));
      const node = $('#screen-' + name);
      if (node) node.classList.add('active');
      U.$$('.tabbar button').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-action') === name);
      });
      $('.tabbar').classList.toggle('hidden', name === 'game');
      if (name === 'home') renderHome();
      if (name === 'levels') renderLevels();
      if (name === 'shop') renderShop();
      if (name === 'awards') renderAwards();
      if (name === 'settings') renderSettings();
      if (name === 'game') {
        renderGame();
        if (opts && opts.stage) {
          Game.setStageIndex(stages().indexOf(opts.stage));
          Game.start(opts.stage);
          const lv = Game.debug.level();
          const title = $('#screen-game .game-top .mid b');
          const sub = $('#screen-game .game-top .mid span');
          if (lv && title) title.textContent = lv.id >= 9000 ? t('game.daily') : t('game.stage', { n: lv.id });
          if (lv && sub) sub.textContent = t('game.par', { n: lv.par });
        }
      }
      if (name !== 'game') Bridge.setBannerVisible(true);
      if (node) node.scrollTop = 0;
    }

    function playStage(id) {
      const st = stageById(id);
      if (!st) return;
      if (!Store.unlocked(id)) { toast(t('toast.locked')); return; }
      closeModal();
      lastStageId = id;
      go('game', { stage: st });
    }

    /* ------------------------------ actions ------------------------------ */
    function onClick(ev) {
      const hit = ev.target.closest('[data-action]');
      if (!hit) return;
      const action = hit.getAttribute('data-action');
      const id = hit.getAttribute('data-id');
      Sound.resume();

      switch (action) {
        case 'home': case 'levels': case 'shop': case 'awards': case 'settings':
          Sound.click(); closeModal(); go(action); break;
        case 'play': Sound.click(); playStage(parseInt(id, 10)); break;
        case 'stage': Sound.click(); playStage(parseInt(id, 10)); break;
        case 'daily': Sound.click(); showDaily(); break;
        case 'daily-start': playStage(parseInt(id, 10)); break;
        case 'back':
          if (current === 'game') { Game.stop(); go('levels'); }
          break;
        case 'restart':
          closeModal();
          if (current !== 'game') go('game', { stage: stageById(lastStageId) });
          else Game.restart();
          break;
        case 'close': closeModal(); break;
        case 'claim-streak': {
          const r = Store.claimLogin();
          Sound.coin();
          if (r) showLogin(r);
          renderHome();
          break;
        }
        case 'claim-quest':
          if (Store.claimQuest(id)) { Sound.coin(); toast(t('toast.reward', { n: 0 })); }
          renderHome();
          break;
        case 'lang':
          I18N.setLang(id);
          Store.data.lang = id;
          Store.save();
          I18N.applyStatic(document);
          go(current);
          break;
        case 'toggle': {
          const key = id;
          Store.data[key] = !Store.data[key];
          Store.save();
          if (key === 'sound') Sound.setSfx(Store.data.sound);
          if (key === 'music') Sound.setMusic(Store.data.music);
          Sound.click();
          renderSettings();
          break;
        }
        case 'privacy': showPrivacy(); break;
        case 'privacy-options':
          Bridge.showPrivacyOptions(() => toast(t('toast.privacy')));
          break;
        case 'buy-skin': {
          const skin = META.SKINS[id];
          if (Store.buySkin(skin)) {
            Sound.buy(); applySkin(); renderShop();
            toast(t('toast.skin'));
          } else {
            Sound.error(); toast(t('toast.coins'));
          }
          break;
        }
        case 'equip-skin':
          Store.equipSkin(id); Sound.click(); applySkin(); renderShop(); break;
        case 'buy-booster': {
          const b = META.BOOSTERS[id];
          if (Store.spend(b.price)) {
            Store.addBooster(id, 1);
            Sound.buy();
            closeModal();
            syncHud(Game.hud());
            if (current !== 'game') go(current);
            toast(t('toast.booster'));
          } else {
            Sound.error();
            toast(t('toast.coins'));
          }
          break;
        }
        case 'booster':
          if (!Game.isActive()) { toast(t('toast.nogame')); break; }
          if (id === 'hint') Game.useHint();
          else if (id === 'rewind') Game.useRewind();
          else Game.useExtra();
          syncHud(Game.hud());
          break;
        case 'booster-more':
          closeModal();
          Game.useExtra();
          syncHud(Game.hud());
          break;
        case 'booster-ad':
          Bridge.showRewarded((ok) => {
            if (ok) { Store.addBooster(id, 1); Sound.coin(); toast(t('toast.booster')); }
            else toast(t('toast.noad'));
            closeModal();
            syncHud(Game.hud());
          });
          break;
        case 'shop-jump': Sound.click(); Game.stop(); go('shop'); break;
        case 'reset':
          Store.reset();
          applySkin();
          I18N.setLang(Store.data.lang);
          go('home');
          toast(t('toast.reset'));
          break;
        default: break;
      }
    }

    function toast(msg) {
      const root = $('#toast-root');
      const node = U.el('div', { class: 'toast', text: msg });
      root.appendChild(node);
      setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, 1900);
    }

    function handleBack() {
      if (modal) { closeModal(); return true; }
      if (current === 'game') { Game.stop(); go('levels'); return true; }
      if (current !== 'home') { go('home'); return true; }
      return false;
    }

    function init() {
      I18N.setLang(Store.data.lang || 'en', { silent: true });
      I18N.applyStatic(document);
      applySkin();
      document.addEventListener('click', onClick);
      U.on('lang', () => { I18N.applyStatic(document); });
      U.on('skin', applySkin);
      U.on('coins', () => {
        U.$$('.coin-chip').forEach((c) => {
          const span = c.lastChild;
          if (span) span.textContent = coins();
        });
      });
      window.addEventListener('resize', () => {
        if (current === 'game') syncHud(Game.hud());
      });
      go('home');
      if (Store.data.lang !== undefined) Store.save();
    }

    return {
      init, go, syncHud, flashCombo, toast, showWin, showLose, showDaily,
      offerBooster, handleBack, applySkin, playStage,
      get screen() { return current; }
    };
  })();

  global.App = App;
})(window);
