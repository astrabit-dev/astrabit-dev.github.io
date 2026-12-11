/* Crown Grid — persistent state (localStorage only, no network). */
(function (global) {
  'use strict';

  const KEY = 'crowngrid.v1';

  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function dayNumber() {
    const d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  function fresh() {
    return {
      v: 1,
      coins: 160,
      theme: 'royal',
      themes: ['royal'],
      progress: {},
      daily: { lastDate: '', streak: 0, solvedDates: [] },
      quests: { date: today(), clear: 0, mark: 0, daily: 0, claimed: [] },
      boosters: { undo: 2, hint: 2, reveal: 1 },
      awards: {},
      attendance: { last: '', day: 0 },
      stats: { clears: 0, threeStars: 0, marks: 0, maxStage: 1, noBooster: 0,
               fever: 0, perfect: 0, stoneClears: 0 },
      settings: { lang: '', sound: true, music: true, vibe: true, autoX: true }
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
        try { this.data = merge(fresh(), JSON.parse(raw)); } catch (e) { this.data = fresh(); }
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
      if (!q || q.date !== d) this.data.quests = { date: d, clear: 0, mark: 0, daily: 0, claimed: [] };
      if (!this.data.quests.claimed) this.data.quests.claimed = [];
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

    booster(kind) { return this.data.boosters[kind] || 0; },

    addBooster(kind, n) {
      this.data.boosters[kind] = Math.max(0, (this.data.boosters[kind] || 0) + n);
      this.save();
      return this.data.boosters[kind];
    },

    useBooster(kind) {
      if ((this.data.boosters[kind] || 0) <= 0) return false;
      this.data.boosters[kind]--;
      this.save();
      return true;
    },

    stage(id) { return this.data.progress[String(id)] || null; },

    recordClear(id, stars, moves, kind) {
      if (kind === 'daily') return null;
      const k = String(id);
      const cur = this.data.progress[k] || { stars: 0, best: null };
      this.data.progress[k] = {
        stars: Math.max(cur.stars, stars),
        best: cur.best === null || moves < cur.best ? moves : cur.best
      };
      this.data.stats.maxStage = Math.max(this.data.stats.maxStage || 1, id);
      this.save();
      return this.data.progress[k];
    },

    clearedCount() { return Object.keys(this.data.progress).length; },

    starsTotal() {
      return Object.values(this.data.progress).reduce((a, p) => a + (p.stars || 0), 0);
    },

    isUnlocked(id) {
      if (id === 1) return true;
      if (this.data.progress[String(id)]) return true;
      return !!this.data.progress[String(id - 1)];
    },

    dailyIndex() { return dayNumber() % 30; },

    dailySolvedToday() { return this.data.daily.lastDate === today(); },

    solveDaily() {
      const d = this.data.daily;
      const t = today();
      if (d.lastDate === t) return { already: true, streak: d.streak };
      const y = new Date(Date.now() - 86400000);
      const p = (n) => String(n).padStart(2, '0');
      const ys = y.getFullYear() + '-' + p(y.getMonth() + 1) + '-' + p(y.getDate());
      d.streak = d.lastDate === ys ? d.streak + 1 : 1;
      d.lastDate = t;
      d.solvedDates = (d.solvedDates || []).concat([t]).slice(-40);
      this.save();
      return { already: false, streak: d.streak };
    },

    questProgress() { return this.rollDay(); },

    noteQuest(kind, n) {
      const q = this.rollDay();
      if (kind === 'clear') q.clear += n || 1;
      if (kind === 'mark') q.mark += n || 1;
      if (kind === 'daily') q.daily = 1;
      this.save();
    },

    claimQuest(id) {
      const q = this.rollDay();
      if (q.claimed.indexOf(id) >= 0) return false;
      q.claimed.push(id);
      this.save();
      return true;
    },

    ownTheme(id) { return this.data.themes.indexOf(id) >= 0; },

    buyTheme(id, price) {
      if (this.ownTheme(id)) return false;
      if (!this.spend(price)) return false;
      this.data.themes.push(id);
      this.data.theme = id;
      this.save();
      return true;
    },

    equipTheme(id) {
      if (!this.ownTheme(id)) return false;
      this.data.theme = id;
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
