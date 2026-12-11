/* Glow Flow — persistent state (localStorage only, no network). */
(function (global) {
  'use strict';

  const KEY = 'glowflow.v1';

  function pad(n) { return String(n).padStart(2, '0'); }
  function today() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function dayNumber() {
    const d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  function fresh() {
    return {
      v: 1,
      coins: 120,
      theme: 'neon',
      themes: ['neon'],
      progress: {},
      daily: { lastDate: '', streak: 0, solvedDates: [] },
      quests: { date: today(), clear: 0, pairs: 0, daily: 0, claimed: [] },
      boosters: { undo: 2, hint: 2, preview: 1 },
      awards: {},
      stats: {
        clears: 0, threeStars: 0, bestCombo: 0, pairs: 0, maxStage: 1,
        fever: 0, noBooster: 0, perfect: 0, themesPlayed: ['neon']
      },
      attendance: { lastDate: '', day: 0, streak: 0 },
      settings: { lang: '', sound: true, music: true, vibe: true },
      tutorial: false
    };
  }

  function merge(base, saved) {
    if (saved === undefined || saved === null) return base;
    if (base === null || typeof base !== 'object' || Array.isArray(base)) return saved;
    const out = {};
    Object.keys(base).forEach(function (k) {
      out[k] = Object.prototype.hasOwnProperty.call(saved, k) ? merge(base[k], saved[k]) : base[k];
    });
    Object.keys(saved).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = saved[k];
    });
    return out;
  }

  const Store = {
    data: fresh(),

    load: function () {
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

    save: function () {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* ignore */ }
      return this;
    },

    rollDay: function () {
      const d = today();
      const q = this.data.quests;
      if (!q || q.date !== d) {
        this.data.quests = { date: d, clear: 0, pairs: 0, daily: 0, claimed: [] };
      }
      if (!this.data.quests.claimed) this.data.quests.claimed = [];
      return this.data.quests;
    },

    addCoins: function (n) {
      this.data.coins = Math.max(0, this.data.coins + n);
      this.save();
      return this.data.coins;
    },
    spend: function (n) {
      if (this.data.coins < n) return false;
      this.data.coins -= n;
      this.save();
      return true;
    },

    booster: function (k) { return this.data.boosters[k] || 0; },
    addBooster: function (k, n) {
      this.data.boosters[k] = Math.max(0, (this.data.boosters[k] || 0) + n);
      this.save();
      return this.data.boosters[k];
    },
    useBooster: function (k) {
      if ((this.data.boosters[k] || 0) <= 0) return false;
      this.data.boosters[k]--;
      this.save();
      return true;
    },

    stage: function (id) { return this.data.progress[String(id)] || null; },

    recordClear: function (id, stars, time) {
      const k = String(id);
      const cur = this.data.progress[k] || { stars: 0, best: null, clears: 0 };
      this.data.progress[k] = {
        stars: Math.max(cur.stars, stars),
        best: cur.best === null || time < cur.best ? time : cur.best,
        clears: (cur.clears || 0) + 1
      };
      this.data.stats.maxStage = Math.max(this.data.stats.maxStage || 1, id);
      this.save();
      return this.data.progress[k];
    },

    clearedCount: function () { return Object.keys(this.data.progress).length; },
    starsTotal: function () {
      const p = this.data.progress;
      return Object.keys(p).reduce(function (a, k) { return a + (p[k].stars || 0); }, 0);
    },
    isUnlocked: function (id) {
      if (id === 1) return true;
      if (this.data.progress[String(id)]) return true;
      return !!this.data.progress[String(id - 1)];
    },

    dailyIndex: function () { return dayNumber() % 30; },
    dailySolvedToday: function () { return this.data.daily.lastDate === today(); },
    solveDaily: function () {
      const d = this.data.daily;
      const t = today();
      if (d.lastDate === t) return { already: true, streak: d.streak };
      const y = new Date(Date.now() - 86400000);
      const ys = y.getFullYear() + '-' + pad(y.getMonth() + 1) + '-' + pad(y.getDate());
      d.streak = d.lastDate === ys ? d.streak + 1 : 1;
      d.lastDate = t;
      d.solvedDates = (d.solvedDates || []).concat([t]).slice(-60);
      this.save();
      return { already: false, streak: d.streak };
    },

    noteQuest: function (kind, n) {
      const q = this.rollDay();
      if (kind === 'clear') q.clear += n || 1;
      if (kind === 'pairs') q.pairs += n || 1;
      if (kind === 'daily') q.daily = 1;
      this.save();
    },
    claimQuest: function (id) {
      const q = this.rollDay();
      if (q.claimed.indexOf(id) >= 0) return false;
      q.claimed.push(id);
      this.save();
      return true;
    },

    ownTheme: function (id) { return this.data.themes.indexOf(id) >= 0; },
    buyTheme: function (id, price) {
      if (this.ownTheme(id)) return false;
      if (!this.spend(price)) return false;
      this.data.themes.push(id);
      this.data.theme = id;
      this.save();
      return true;
    },
    equipTheme: function (id) {
      if (!this.ownTheme(id)) return false;
      this.data.theme = id;
      if (this.data.stats.themesPlayed.indexOf(id) < 0) this.data.stats.themesPlayed.push(id);
      this.save();
      return true;
    },

    unlockAward: function (id) {
      if (this.data.awards[id]) return false;
      this.data.awards[id] = today();
      this.save();
      return true;
    },

    /* attendance: a 7 day cycle; a missed day restarts at day 1 */
    attendanceDay: function () {
      const a = this.data.attendance;
      const t = today();
      if (a.lastDate === t) return a.day || 1;
      const y = new Date(Date.now() - 86400000);
      const ys = y.getFullYear() + '-' + pad(y.getMonth() + 1) + '-' + pad(y.getDate());
      if (!a.lastDate) return 1;
      return a.lastDate === ys ? ((a.day || 0) % 7) + 1 : 1;
    },
    claimAttendance: function () {
      const a = this.data.attendance;
      const t = today();
      if (a.lastDate === t) return null;
      const y = new Date(Date.now() - 86400000);
      const ys = y.getFullYear() + '-' + pad(y.getMonth() + 1) + '-' + pad(y.getDate());
      a.streak = a.lastDate === ys ? (a.streak || 0) + 1 : 1;
      a.day = a.lastDate === ys ? ((a.day || 0) % 7) + 1 : 1;
      a.lastDate = t;
      this.save();
      return a.day;
    },

    setSetting: function (k, v) {
      this.data.settings[k] = v;
      this.save();
    },

    reset: function () {
      const lang = this.data.settings.lang;
      this.data = fresh();
      this.data.settings.lang = lang;
      this.save();
    }
  };

  global.Store = Store;
})(window);
