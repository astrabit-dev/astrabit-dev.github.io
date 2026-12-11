/* Prism Tangle — persistent state (localStorage only, no network). */
(function (global) {
  'use strict';

  const KEY = 'prismtangle.v1';

  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function dayNumber() {
    const d = new Date();
    const utc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.floor(utc / 86400000);
  }

  function fresh() {
    return {
      v: 1,
      coins: 120,
      skin: 'neon',
      skins: ['neon'],
      progress: {},
      daily: { lastDate: '', streak: 0, solvedDates: [] },
      quests: { date: today(), cleared: 0, moves: 0, daily: false },
      boosters: { hint: 2, undo: 2, reset: 2 },
      awards: {},
      streakClaimed: 0,
      stats: { clears: 0, perfect: 0, bestCombo: 0, fever: false, nightClears: 0, noBooster: 0, worlds: 1 },
      settings: { lang: '', sound: true, music: true, vibe: true }
    };
  }

  function merge(base, saved) {
    if (saved === undefined || saved === null) return base;
    if (base === null || typeof base !== 'object' || Array.isArray(base)) return saved;
    const out = {};
    Object.keys(base).forEach((k) => {
      out[k] = Object.prototype.hasOwnProperty.call(saved, k) ? merge(base[k], saved[k]) : base[k];
    });
    Object.keys(saved).forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = saved[k];
    });
    return out;
  }

  const Store = {
    data: fresh(),

    load() {
      let raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
      if (raw) {
        try {
          this.data = merge(fresh(), JSON.parse(raw));
        } catch (e) {
          this.data = fresh();
        }
      } else {
        this.data = fresh();
      }
      this.rollDay();
      return this;
    },

    save() {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
      return this;
    },

    rollDay() {
      const d = today();
      const q = this.data.quests;
      if (!q || q.date !== d) {
        this.data.quests = { date: d, cleared: 0, moves: 0, daily: false };
      }
      return this.data.quests;
    },

    addCoins(n) {
      this.data.coins = Math.max(0, this.data.coins + n);
      this.save();
      return this.data.coins;
    },

    spend(n) {
      if (this.data.coins < n) return false;
      this.data.coins -= n;
      this.save();
      return true;
    },

    addBooster(kind, n) {
      this.data.boosters[kind] = Math.max(0, (this.data.boosters[kind] || 0) + n);
      this.save();
      return this.data.boosters[kind];
    },

    booster(kind) {
      return this.data.boosters[kind] || 0;
    },

    useBooster(kind) {
      if ((this.data.boosters[kind] || 0) <= 0) return false;
      this.data.boosters[kind]--;
      this.save();
      return true;
    },

    stage(id) {
      return this.data.progress[String(id)] || null;
    },

    recordClear(id, stars, moves, kind) {
      if (kind === 'daily') return null;
      const key = String(id);
      const cur = this.data.progress[key] || { stars: 0, best: null };
      const better = !cur.best || moves < cur.best;
      this.data.progress[key] = {
        stars: Math.max(cur.stars, stars),
        best: better ? moves : cur.best
      };
      this.save();
      return this.data.progress[key];
    },

    clearedCount() {
      return Object.keys(this.data.progress).length;
    },

    starsTotal() {
      return Object.values(this.data.progress).reduce((a, p) => a + (p.stars || 0), 0);
    },

    isUnlocked(id) {
      if (id === 1) return true;
      if (this.data.progress[String(id)]) return true;
      if (id % 20 === 1) {
        // first stage of a world: the last stage of the previous world opens it
        return !!this.data.progress[String(id - 1)];
      }
      return !!this.data.progress[String(id - 1)];
    },

    dailyIndex() {
      return dayNumber() % 30;
    },

    dailySolvedToday() {
      return this.data.daily.lastDate === today();
    },

    solveDaily() {
      const d = this.data.daily;
      const t = today();
      if (d.lastDate === t) return { already: true, streak: d.streak };
      const yesterday = new Date(Date.now() - 86400000);
      const p = (n) => String(n).padStart(2, '0');
      const y = `${yesterday.getFullYear()}-${p(yesterday.getMonth() + 1)}-${p(yesterday.getDate())}`;
      d.streak = d.lastDate === y ? d.streak + 1 : 1;
      d.lastDate = t;
      d.solvedDates = (d.solvedDates || []).concat([t]).slice(-40);
      this.save();
      return { already: false, streak: d.streak };
    },

    questProgress() {
      const q = this.data.quests;
      return q;
    },

    noteQuest(kind, n) {
      const q = this.rollDay();
      if (kind === 'clear') q.cleared += n || 1;
      if (kind === 'move') q.moves += n || 1;
      if (kind === 'daily') q.daily = true;
      this.save();
    },

    ownSkin(id) {
      return this.data.skins.includes(id);
    },

    buySkin(id, price) {
      if (this.ownSkin(id)) return false;
      if (!this.spend(price)) return false;
      this.data.skins.push(id);
      this.data.skin = id;
      this.save();
      return true;
    },

    equipSkin(id) {
      if (!this.ownSkin(id)) return false;
      this.data.skin = id;
      this.save();
      return true;
    },

    unlockAward(id) {
      if (this.data.awards[id]) return false;
      this.data.awards[id] = today();
      this.save();
      return true;
    },

    setSetting(k, v) {
      this.data.settings[k] = v;
      this.save();
    },

    reset() {
      const lang = this.data.settings.lang;
      this.data = fresh();
      this.data.settings.lang = lang;
      this.save();
    }
  };

  global.Store = Store;
})(window);
