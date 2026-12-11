/* Screens, modals and everything the player touches. */
(function (global) {
  'use strict';

  const App = (function () {
    let screen = 'home';
    let worldIdx = 0;
    let canvasReady = false;
    let lastWin = null;
    let clearsSinceAd = 0;
    const modalRoot = () => document.getElementById('modal-root');
    const toastRoot = () => document.getElementById('toast-root');

    // ------------------------------------------------------------------ shells
    function go(name) {
      if (screen === 'game' && name !== 'game') Game.stop();
      screen = name;
      U.$$('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
      U.$$('.tabbar button').forEach((b) => b.classList.toggle('active', b.getAttribute('data-action') === name));
      Bridge.setBannerVisible(name !== 'game');
      if (name === 'home') renderHome();
      if (name === 'levels') renderLevels();
      if (name === 'game') renderGame();
      if (name === 'shop') renderShop();
      if (name === 'awards') renderAwards();
      if (name === 'settings') renderSettings();
      I18n.apply();
    }

    function header(title, right) {
      return U.el('div', { class: 'topbar' }, [
        U.el('h1', { text: title }),
        U.el('div', { class: 'spacer' }),
        right || null
      ]);
    }

    function coinChip() {
      return U.el('div', { class: 'coin-chip', text: U.nfmt(Store.data.coins) });
    }

    // ------------------------------------------------------------------ home
    function renderHome() {
      const el = document.getElementById('screen-home');
      const next = Store.nextStage();
      const done = Store.stage(next);
      const streak = Store.data.streak;
      const claimed = Store.todayClaimed();
      const quests = Store.quests();
      const dailyDone = Store.dailyCleared();

      el.innerHTML = '';
      el.appendChild(U.el('div', { class: 'topbar' }, [
        U.el('div', { class: 'spacer' }),
        coinChip()
      ]));

      el.appendChild(U.el('div', { class: 'brand' }, [
        U.el('div', { class: 'mark', html:
          '<svg viewBox="0 0 64 64" aria-hidden="true">' +
          '<defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0" stop-color="#2fe9ff"/><stop offset="0.55" stop-color="#a875ff"/><stop offset="1" stop-color="#ff49d0"/>' +
          '</linearGradient></defs>' +
          '<path d="M25 8h14v4h-3v9l10 20a7 7 0 0 1-6.2 10.4H24.2A7 7 0 0 1 18 41l10-20v-9h-3z" fill="none" stroke="url(#fg)" stroke-width="3.2" stroke-linejoin="round"/>' +
          '<path d="M24 38h16l3.2 6.4A4 4 0 0 1 39.6 51H24.4a4 4 0 0 1-3.6-6.6z" fill="url(#fg)" opacity="0.85"/>' +
          '<circle cx="28" cy="45" r="2.2" fill="#fff" opacity="0.8"/><circle cx="35" cy="47" r="1.6" fill="#fff" opacity="0.7"/>' +
          '</svg>' }),
        U.el('h2', { text: t('home.title') }),
        U.el('p', { text: t('home.tagline') })
      ]));

      const play = U.el('div', { class: 'card play-card' }, [
        U.el('div', { class: 'info' }, [
          U.el('div', { class: 'kicker', text: t('home.kicker') }),
          U.el('div', { class: 'title', text: t('home.stage', { n: next }) }),
          U.el('div', { class: 'sub', text: done ? t('home.best', { n: done.moves, stars: done.stars }) : t('home.fresh') })
        ]),
        U.el('button', { class: 'go', 'aria-label': t('home.play'), html: '▶', onclick: () => playStage(next) })
      ]);
      el.appendChild(play);

      // streak
      const days = U.el('div', { class: 'streak-days' });
      for (let i = 1; i <= 7; i++) {
        const isToday = !claimed && ((streak.count % 7) + 1) === i && streak.last !== Store.dayKey();
        const isDone = claimed ? i <= ((streak.count - 1) % 7) + 1 : i < ((streak.count % 7) + 1);
        days.appendChild(U.el('div', { class: 'streak-day' + (isDone ? ' done' : '') + (isToday ? ' today' : '') }, [
          U.el('b', { text: String(i) })
        ]));
      }
      const streakCard = U.el('div', { class: 'card streak' }, [
        U.el('div', { class: 'head' }, [
          U.el('h3', { text: t('home.streak', { n: streak.count }) }),
          U.el('span', { text: claimed ? t('home.claimed') : t('home.streakSub') })
        ]),
        days
      ]);
      if (!claimed) {
        streakCard.appendChild(U.el('button', {
          class: 'btn primary wide', style: 'margin-top:12px',
          text: t('home.claim'),
          onclick: () => {
            const got = Store.claimLogin();
            if (got) {
              Sound.coin();
              toast(t('home.claimedToast', { n: got.reward.n, what: got.reward.type === 'coins' ? t('common.coins') : t('booster.' + got.reward.type) }));
              renderHome();
              I18n.apply();
            }
          }
        }));
      }
      el.appendChild(streakCard);

      // daily challenge
      el.appendChild(U.el('div', { class: 'card daily-card' }, [
        U.el('div', { class: 'icon', text: '◇' }),
        U.el('div', { class: 'info' }, [
          U.el('div', { class: 'title', text: t('home.daily') }),
          U.el('div', { class: 'sub', text: dailyDone ? t('home.dailyDone') : t('home.dailySub') })
        ]),
        U.el('button', {
          class: 'btn' + (dailyDone ? ' ghost' : ' primary'),
          text: dailyDone ? t('home.dailyAgain') : t('home.dailyPlay'),
          onclick: () => playDaily()
        })
      ]));

      // quests
      const qWrap = U.el('div', { class: 'quests' });
      qWrap.appendChild(U.el('h3', {}, [U.el('span', { text: t('home.quests') }), U.el('span', { text: t('home.questsSub') })]));
      quests.forEach((q) => {
        const p = Store.questProgress(q);
        const ready = p >= q.goal && !q.taken;
        qWrap.appendChild(U.el('div', { class: 'quest' }, [
          U.el('div', { class: 'q' }, [
            U.el('b', { text: t('quest.' + q.id) }),
            U.el('div', { class: 'bar' }, [U.el('i', { style: 'width:' + Math.round((p / q.goal) * 100) + '%' })]),
            U.el('span', { text: p + ' / ' + q.goal })
          ]),
          U.el('div', { class: 'reward', text: '+' + q.reward }),
          q.taken
            ? U.el('div', { class: 'reward', text: '✓' })
            : U.el('button', {
              class: 'btn' + (ready ? ' primary' : ' ghost'),
              text: t('home.claimReward'),
              disabled: ready ? null : 'disabled',
              onclick: () => {
                if (Store.claimQuest(q.id)) {
                  Sound.coin();
                  toast(t('home.claimedToast', { n: q.reward, what: t('common.coins') }));
                  renderHome();
                  I18n.apply();
                }
              }
            })
        ]));
      });
      el.appendChild(qWrap);
    }

    // ------------------------------------------------------------------ levels
    function renderLevels() {
      const el = document.getElementById('screen-levels');
      el.innerHTML = '';
      el.appendChild(header(t('levels.title'), coinChip()));
      const tabs = U.el('div', { class: 'world-tabs' });
      META.WORLDS.forEach((w, i) => {
        const stars = starsInWorld(w);
        tabs.appendChild(U.el('button', {
          class: i === worldIdx ? 'on' : '',
          text: String(i + 1),
          onclick: () => { worldIdx = i; renderLevels(); I18n.apply(); }
        }));
        void stars;
      });
      el.appendChild(tabs);

      const w = META.WORLDS[worldIdx];
      const total = (w.to - w.from + 1) * 3;
      el.appendChild(U.el('div', { class: 'world-head' }, [
        U.el('h3', { text: t('world.' + w.key) }),
        U.el('span', { text: starsInWorld(w) + ' / ' + total + ' ★' })
      ]));

      const grid = U.el('div', { class: 'stage-grid' });
      for (let id = w.from; id <= w.to; id++) {
        const rec = Store.stage(id);
        const open = Store.unlocked(id);
        const stars = rec ? rec.stars : 0;
        const starsHtml = [0, 1, 2].map((i) => (i < stars ? '★' : '<span class="off">★</span>')).join('');
        grid.appendChild(U.el('button', {
          class: 'stage-btn' + (open ? '' : ' locked') + (id === Store.nextStage() ? ' current' : ''),
          'data-id': String(id),
          html: (open ? id : '🔒') + (open ? '<span class="stars">' + starsHtml + '</span>' : ''),
          onclick: () => { if (open) playStage(id); }
        }));
      }
      el.appendChild(grid);
    }

    function starsInWorld(w) {
      let n = 0;
      for (let id = w.from; id <= w.to; id++) {
        const rec = Store.stage(id);
        if (rec) n += rec.stars;
      }
      return n;
    }

    // ------------------------------------------------------------------ game
    function renderGame() {
      const el = document.getElementById('screen-game');
      el.innerHTML = '';
      const top = U.el('div', { class: 'game-top' });
      top.appendChild(U.el('button', { class: 'back', text: '‹', onclick: () => go('levels') }));
      top.appendChild(U.el('div', { class: 'mid' }, [
        U.el('b', { id: 'game-title', text: '' }),
        U.el('span', { class: 'sub', id: 'game-sub', text: '' })
      ]));
      top.appendChild(U.el('div', { class: 'move-pill', id: 'move-pill', html: '<b>0</b>/0' }));
      el.appendChild(top);

      const wrap = U.el('div', { class: 'canvas-wrap' }, [
        U.el('canvas', { id: 'game-canvas' }),
        U.el('div', { class: 'fever-banner', id: 'fever-banner', text: t('game.fever') }),
        U.el('div', { class: 'combo-pop', id: 'combo-pop' })
      ]);
      el.appendChild(wrap);

      const bar = U.el('div', { class: 'booster-bar' });
      META.BOOSTERS.forEach((b) => {
        bar.appendChild(U.el('button', {
          class: 'booster', 'data-action': 'booster', 'data-id': b.id,
          onclick: () => { Game.useBooster(b.id); syncHud(); }
        }, [
          U.el('span', { class: 'ico', text: b.icon }),
          U.el('span', { text: t('booster.' + b.id) }),
          U.el('span', { class: 'count', 'data-count': b.id, text: '0' })
        ]));
      });
      el.appendChild(bar);

      // The canvas element is rebuilt with the screen, so the renderer is
      // re-bound every time the game screen opens (one RAF loop is kept).
      const cv = document.getElementById('game-canvas');
      Render.setup(cv);
      Render.setSkin(Store.data.skin);
      cv.addEventListener('pointerdown', (ev) => {
        if (!Game.isActive()) return;
        const rect = cv.getBoundingClientRect();
        const idx = Render.hit(ev.clientX - rect.left, ev.clientY - rect.top);
        if (idx >= 0) {
          Game.tap(idx);
          syncHud();
        }
      });
      canvasReady = true;
      syncHud();
    }

    function playStage(id, opts) {
      const stage = GAME_DATA.stages.filter((s) => s.id === id)[0];
      if (!stage) return;
      go('game');
      Game.start(stage, opts);
      updateGameHeader(stage, false);
    }

    function playDaily() {
      const list = GAME_DATA.daily;
      const d = list[U.dayNumber() % list.length];
      go('game');
      Game.start(d, { daily: true });
      updateGameHeader(d, true);
    }

    function updateGameHeader(stage, isDaily) {
      const title = document.getElementById('game-title');
      const sub = document.getElementById('game-sub');
      if (!title) return;
      title.textContent = isDaily ? t('daily.stageTitle') : t('game.stage', { n: stage.id });
      const gimmicks = [];
      if (stage.mystery && stage.mystery.length) gimmicks.push(t('game.gMystery'));
      if (stage.lock) gimmicks.push(t('game.gLock'));
      if (stage.ice && stage.ice.length) gimmicks.push(t('game.gIce'));
      sub.textContent = gimmicks.length ? gimmicks.join(' · ') : t('game.colours', { n: stage.colors });
      syncHud();
    }

    function syncHud() {
      const h = Game.hud();
      const pill = document.getElementById('move-pill');
      if (pill) {
        pill.innerHTML = '<b>' + h.moves + '</b>/' + h.par;
        pill.classList.toggle('over', h.moves > h.par);
      }
      META.BOOSTERS.forEach((b) => {
        const node = document.querySelector('[data-count="' + b.id + '"]');
        if (node) node.textContent = String(h.boosters[b.id]);
        const btn = document.querySelector('.booster[data-id="' + b.id + '"]');
        if (btn) btn.classList.toggle('empty', h.boosters[b.id] <= 0);
      });
    }

    function showFever() {
      const banner = document.getElementById('fever-banner');
      if (banner) {
        banner.classList.add('on');
        setTimeout(() => banner.classList.remove('on'), META.FEVER_LENGTH);
      }
    }

    function comboPop(text) {
      const node = document.getElementById('combo-pop');
      if (!node) return;
      node.textContent = text;
      node.classList.remove('show');
      void node.offsetWidth;
      node.classList.add('show');
    }

    // ------------------------------------------------------------------ win
    function showWin(res) {
      lastWin = res;
      clearsSinceAd += 1;
      const starsHtml = [0, 1, 2].map((i) => '<div class="s' + (i < res.stars ? ' on' : '') + '">★</div>').join('');
      const hasNext = res.stage < 180 && !res.daily;
      const body = U.el('div', { class: 'modal win' }, [
        U.el('h2', { text: res.stars === 3 ? t('win.perfect') : t('win.title') }),
        U.el('div', { class: 'lead', text: t('win.stageDone', { n: res.stage }) }),
        U.el('div', { class: 'win-stars', html: starsHtml }),
        U.el('div', { class: 'reward-row' }, [
          U.el('span', { html: t('win.moves') + ' <b>' + res.moves + '</b> / ' + res.par }),
          U.el('span', { html: '+' + res.coins + ' <b>★</b>' })
        ])
      ]);
      if (res.awards && res.awards.length) {
        res.awards.forEach((a) => {
          body.appendChild(U.el('div', { class: 'reward-row', html: '★ ' + t('ach.' + a.id) + ' <b>+' + a.reward + '</b>' }));
        });
      }
      body.appendChild(U.el('div', { class: 'actions' }, [
        U.el('button', { class: 'btn ghost', text: t('win.stages'), onclick: () => { closeModal(); go('levels'); } }),
        hasNext
          ? U.el('button', { class: 'btn primary', text: t('win.next'), onclick: () => { closeModal(); playStage(res.stage + 1); } })
          : U.el('button', { class: 'btn primary', text: t('win.home'), onclick: () => { closeModal(); go('home'); } })
      ]));
      if (res.stars === 3) setTimeout(() => Sound.star(2), 60);
      openModal(body);
      I18n.apply(body);
      setTimeout(() => { Sound.star(0); }, 140);
      setTimeout(() => { Sound.star(1); }, 320);
      if (clearsSinceAd % META.INTERSTITIAL_EVERY === 0) {
        setTimeout(() => Bridge.showInterstitial(), 900);
      }
    }

    function showBoosterShop(id) {
      const b = META.BOOSTERS.filter((x) => x.id === id)[0];
      const body = U.el('div', { class: 'modal' }, [
        U.el('h2', { text: t('booster.' + id) }),
        U.el('div', { class: 'lead', text: t('shop.needBooster') }),
        U.el('div', { class: 'rows' }, [
          U.el('button', {
            class: 'btn primary wide',
            text: t('shop.buyFor', { n: b.price }),
            onclick: () => {
              if (Store.spend(b.price)) {
                Store.addBooster(id, 1);
                Sound.buy();
                closeModal();
                syncHud();
                toast(t('shop.bought'));
              } else {
                Toast(t('shop.noCoins'));
              }
            }
          }),
          U.el('button', {
            class: 'btn ghost wide',
            text: t('shop.watchAd'),
            onclick: () => {
              Bridge.showRewarded((granted) => {
                if (granted) {
                  Store.addBooster(id, 1);
                  Sound.buy();
                  syncHud();
                  toast(t('shop.bought'));
                } else {
                  toast(t('shop.adUnavailable'));
                }
              });
            }
          })
        ]),
        U.el('div', { class: 'actions' }, [
          U.el('button', { class: 'btn ghost', text: t('common.close'), onclick: closeModal })
        ])
      ]);
      openModal(body);
      I18n.apply(body);
    }

    function Toast(msg) { toast(msg); }

    // ------------------------------------------------------------------ shop
    function renderShop() {
      const el = document.getElementById('screen-shop');
      el.innerHTML = '';
      el.appendChild(header(t('shop.title'), coinChip()));
      el.appendChild(U.el('div', { class: 'section-title', text: t('shop.skins') }));
      const grid = U.el('div', { class: 'shop-grid' });
      META.SKINS.forEach((s) => {
        const owned = Store.ownSkin(s.id);
        const equipped = Store.data.skin === s.id;
        const swatch = 'background: radial-gradient(circle at 50% 28%, ' + s.accent + '55, transparent 62%), linear-gradient(160deg,' + s.accent2 + '33, #120a2b);';
        grid.appendChild(U.el('div', { class: 'shop-item' + (owned ? ' owned' : '') + (equipped ? ' equipped' : '') }, [
          equipped ? U.el('div', { class: 'flag', text: t('shop.equipped') }) : null,
          U.el('div', { class: 'swatch', style: swatch, html:
            '<div style="position:absolute;left:50%;bottom:8px;transform:translateX(-50%);width:26px;height:52px;border-radius:8px 8px 12px 12px;border:2px solid ' + s.glass + 'cc;background:linear-gradient(180deg,' + s.accent + 'aa,' + s.accent2 + 'ee);box-shadow:0 0 16px ' + s.accent + '"></div>' }),
          U.el('div', { class: 'name', text: t('skin.' + s.id) }),
          U.el('div', { class: 'desc', text: t('skin.desc.' + s.id) }),
          U.el('button', {
            class: 'buy',
            text: owned ? (equipped ? t('shop.equipped') : t('shop.equip')) : t('shop.buyFor', { n: s.price }),
            onclick: () => {
              if (owned) {
                Store.equipSkin(s.id);
                Render.setSkin(s.id);
                Sound.click();
                renderShop();
                I18n.apply();
                return;
              }
              if (Store.buySkin(s)) {
                Sound.buy();
                Render.setSkin(s.id);
                renderShop();
                I18n.apply();
              } else {
                toast(t('shop.noCoins'));
              }
            }
          })
        ]));
      });
      el.appendChild(grid);

      el.appendChild(U.el('div', { class: 'section-title', text: t('shop.boosters') }));
      const bs = U.el('div', { class: 'booster-store' });
      META.BOOSTERS.forEach((b) => {
        bs.appendChild(U.el('button', {
          class: 'bs',
          onclick: () => {
            if (Store.spend(b.price)) {
              Store.addBooster(b.id, 1);
              Sound.buy();
              renderShop();
              I18n.apply();
            } else toast(t('shop.noCoins'));
          }
        }, [
          U.el('span', { text: b.icon }),
          U.el('span', { text: t('booster.' + b.id) }),
          U.el('span', { class: 'p', text: '★ ' + b.price })
        ]));
      });
      el.appendChild(bs);
    }

    // ------------------------------------------------------------------ awards
    function renderAwards() {
      const el = document.getElementById('screen-awards');
      el.innerHTML = '';
      el.appendChild(header(t('awards.title'), coinChip()));
      const won = Store.data.awards.length;
      el.appendChild(U.el('div', { class: 'world-head' }, [
        U.el('h3', { text: t('awards.progress') }),
        U.el('span', { text: won + ' / ' + META.ACHIEVEMENTS.length })
      ]));
      const list = U.el('div', { class: 'awards' });
      META.ACHIEVEMENTS.forEach((a) => {
        const on = Store.award(a.id);
        const p = Store.awardProgress(a);
        list.appendChild(U.el('div', { class: 'award' + (on ? ' on' : '') }, [
          U.el('div', { class: 'medal', text: on ? '★' : '◇' }),
          U.el('div', { class: 'txt' }, [
            U.el('b', { text: t('ach.' + a.id) }),
            U.el('span', { text: t('ach.desc.' + a.id) })
          ]),
          U.el('div', { class: 'prog', text: on ? '✓' : p + '/' + a.goal })
        ]));
      });
      el.appendChild(list);
    }

    // ------------------------------------------------------------------ settings
    function renderSettings() {
      const el = document.getElementById('screen-settings');
      el.innerHTML = '';
      el.appendChild(header(t('settings.title'), null));

      const langRow = U.el('div', { class: 'setting-row' }, [
        U.el('div', { class: 'txt' }, [U.el('b', { text: t('settings.language') }), U.el('span', { text: t('settings.languageSub') })]),
        U.el('div', { class: 'lang-row' }, ['en', 'ko'].map((id) => U.el('button', {
          class: Store.data.lang === id ? 'on' : '',
          'data-action': 'lang',
          'data-id': id,
          text: id === 'en' ? 'English' : '한국어',
          onclick: () => setLang(id)
        })))
      ]);
      el.appendChild(langRow);

      [['sound', 'settings.sound', 'settings.soundSub'],
       ['music', 'settings.music', 'settings.musicSub'],
       ['haptics', 'settings.haptics', 'settings.hapticsSub']].forEach(([key, label, sub]) => {
        el.appendChild(U.el('div', { class: 'setting-row' }, [
          U.el('div', { class: 'txt' }, [U.el('b', { text: t(label) }), U.el('span', { text: t(sub) })]),
          U.el('button', {
            class: 'switch' + (Store.data[key] ? ' on' : ''),
            'data-action': 'toggle',
            'data-id': key,
            html: '<i></i>',
            onclick: () => toggleSetting(key)
          })
        ]));
      });

      el.appendChild(U.el('div', { class: 'setting-row' }, [
        U.el('div', { class: 'txt' }, [U.el('b', { text: t('settings.privacy') }), U.el('span', { text: t('settings.privacySub') })]),
        U.el('button', { class: 'btn ghost', text: t('settings.open'), onclick: showPrivacy })
      ]));

      el.appendChild(U.el('div', { class: 'setting-row' }, [
        U.el('div', { class: 'txt' }, [U.el('b', { text: t('settings.ads') }), U.el('span', { text: t('settings.adsSub') })]),
        U.el('button', { class: 'btn ghost', text: t('settings.open'), onclick: () => Bridge.showPrivacyOptions(() => toast(t('settings.adsDone'))) })
      ]));

      el.appendChild(U.el('div', { class: 'setting-row' }, [
        U.el('div', { class: 'txt' }, [U.el('b', { text: t('settings.version') }), U.el('span', { text: Bridge.version() + ' · ' + t('settings.offline') })]),
        U.el('button', { class: 'btn ghost', text: t('settings.reset'), onclick: confirmReset })
      ]));
    }

    function setLang(id) {
      Store.data.lang = id;
      Store.save();
      I18n.set(id);
      I18n.apply();
      renderSettings();
      Sound.click();
    }

    function toggleSetting(key) {
      Store.data[key] = !Store.data[key];
      if (key === 'sound' && !Store.data.sound && Store.data.music) {
        // music follows the sound toggle in practice; keep both honest
      }
      Store.save();
      if (key === 'sound') Sound.setSfx(Store.data.sound);
      if (key === 'music') Sound.setMusic(Store.data.music && Store.data.sound);
      Sound.click();
      renderSettings();
      I18n.apply();
    }

    function confirmReset() {
      const body = U.el('div', { class: 'modal' }, [
        U.el('h2', { text: t('settings.reset') }),
        U.el('div', { class: 'lead', text: t('settings.resetConfirm') }),
        U.el('div', { class: 'actions' }, [
          U.el('button', { class: 'btn ghost', text: t('common.cancel'), onclick: closeModal }),
          U.el('button', {
            class: 'btn primary', text: t('common.ok'),
            onclick: () => {
              Store.reset();
              closeModal();
              go('home');
              toast(t('settings.resetDone'));
            }
          })
        ])
      ]);
      openModal(body);
      I18n.apply(body);
    }

    function showPrivacy() {
      const body = U.el('div', { class: 'modal privacy' }, [
        U.el('h2', { text: t('privacy.title') }),
        U.el('div', { class: 'lead', text: t('privacy.updated') }),
        U.el('div', { style: 'font-size:12.5px;line-height:1.65;color:#cfc4f0' }, [
          U.el('p', { text: t('privacy.p1') }),
          U.el('p', { text: t('privacy.p2') }),
          U.el('p', { text: t('privacy.p3') }),
          U.el('p', { text: t('privacy.p4') }),
          U.el('p', { text: t('privacy.p5') })
        ]),
        U.el('div', { class: 'actions' }, [U.el('button', { class: 'btn primary', text: t('common.close'), onclick: closeModal })])
      ]);
      openModal(body);
      I18n.apply(body);
    }

    // ------------------------------------------------------------------ modal/toast
    function openModal(node) {
      closeModal();
      const root = modalRoot();
      const backdrop = U.el('div', { class: 'modal-backdrop' }, [node]);
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop) closeModal();
      });
      root.appendChild(backdrop);
    }

    function closeModal() {
      const root = modalRoot();
      if (root) root.innerHTML = '';
    }

    function modalOpen() { return modalRoot().children.length > 0; }

    function toast(msg) {
      const root = toastRoot();
      if (!root) return;
      const node = U.el('div', { class: 'toast', text: msg });
      root.appendChild(node);
      setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, 1900);
    }

    function handleBack() {
      if (modalOpen()) { closeModal(); return true; }
      if (screen !== 'home') { go('home'); return true; }
      return false;
    }

    return {
      go, playStage, playDaily, showWin, showBoosterShop, syncHud, showFever, comboPop,
      toast, handleBack, closeModal, modalOpen, renderHome, updateGameHeader
    };
  })();

  global.App = App;
})(window);
